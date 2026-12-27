import { useEffect, useRef, useState, type PointerEvent } from "react";

/**
 * Ziehen auf einer Leiste. Senkrechtes Wischen scrollt weiter die Seite: Erst eine waagerechte Bewegung
 * greift den Wert. Er folgt dem Finger von dort, wo er steht, und springt nie zur Fingerposition.
 * Kurzes Antippen links oder rechts vom Griff geht einen Schritt.
 */
export function useSlide({ pos, onPos, onStep, inset = 0 }: { pos: number; onPos: (p: number) => void; onStep: (dir: 1 | -1) => void; /** Abstand der Leiste zum Rand links und rechts. */ inset?: number }) {
  const start = useRef<{ x: number; y: number; pos: number; width: number; left: number; id: number; active: boolean } | null>(null);
  const [dragging, setDragging] = useState(false);
  // Höchstens eine Änderung je Bild, damit auch schnelle Bildschirme flüssig bleiben.
  const latest = useRef(onPos);
  latest.current = onPos;
  const next = useRef<number | null>(null);
  const frame = useRef(0);
  const flush = () => {
    cancelAnimationFrame(frame.current);
    frame.current = 0;
    if (next.current !== null) latest.current(next.current);
    next.current = null;
  };
  useEffect(() => () => cancelAnimationFrame(frame.current), []);
  const push = (p: number) => {
    next.current = p;
    if (!frame.current) frame.current = requestAnimationFrame(flush);
  };
  const end = () => {
    flush();
    start.current = null;
    setDragging(false);
  };
  return {
    dragging,
    handlers: {
      onPointerDown(e: PointerEvent<HTMLElement>) {
        if (e.button !== 0) return;
        const r = e.currentTarget.getBoundingClientRect();
        start.current = { x: e.clientX, y: e.clientY, pos, width: Math.max(1, r.width - 2 * inset), left: r.left + inset, id: e.pointerId, active: false };
      },
      onPointerMove(e: PointerEvent<HTMLElement>) {
        const s = start.current;
        if (!s || s.id !== e.pointerId) return;
        const dx = e.clientX - s.x;
        if (!s.active) {
          if (Math.abs(dx) < 4 || Math.abs(dx) < Math.abs(e.clientY - s.y)) return;
          s.active = true;
          s.x = e.clientX;
          s.pos = pos;
          e.currentTarget.setPointerCapture(e.pointerId);
          setDragging(true);
          return;
        }
        push(Math.min(1, Math.max(0, s.pos + dx / s.width)));
      },
      onPointerUp(e: PointerEvent<HTMLElement>) {
        const s = start.current;
        if (s && !s.active && Math.hypot(e.clientX - s.x, e.clientY - s.y) < 6) onStep((e.clientX - s.left) / s.width > pos ? 1 : -1);
        end();
      },
      onPointerCancel: end,
    },
  };
}
