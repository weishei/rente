import { useEffect, useId, useLayoutEffect, useRef, useState, type PointerEvent } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { FanPoint } from "@/lib/sim";
import { eur, eurShort } from "@/lib/format";
import { useSlide } from "./useSlide";

/** Rand links und rechts. Kurve, Zeitachse und Monatsgeld nutzen dieselbe Skala. */
export const PAD = 20;

export function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const read = () => setSize({ w: el.clientWidth, h: el.clientHeight });
    read();
    const o = new ResizeObserver(read);
    o.observe(el);
    return () => o.disconnect();
  }, []);
  return { ref, ...size };
}

type XY = [number, number];

/** Weiche Linie ohne Überschwinger (monotone kubische Interpolation nach Fritsch und Carlson). */
function smooth(p: XY[]): string {
  const n = p.length;
  if (n < 2) return n ? `M${p[0]![0]},${p[0]![1]}` : "";
  const d = p.slice(1).map((q, k) => (q[1] - p[k]![1]) / Math.max(1e-6, q[0] - p[k]![0]));
  const m = p.map((_, k) => (k === 0 ? d[0]! : k === n - 1 ? d[n - 2]! : d[k - 1]! * d[k]! <= 0 ? 0 : (2 * d[k - 1]! * d[k]!) / (d[k - 1]! + d[k]!)));
  let out = `M${p[0]![0].toFixed(1)},${p[0]![1].toFixed(1)}`;
  for (let k = 0; k < n - 1; k++) {
    const [x0, y0] = p[k]!;
    const [x1, y1] = p[k + 1]!;
    const s = (x1 - x0) / 3;
    out += `C${(x0 + s).toFixed(1)},${(y0 + m[k]! * s).toFixed(1)} ${(x1 - s).toFixed(1)},${(y1 - m[k + 1]! * s).toFixed(1)} ${x1.toFixed(1)},${y1.toFixed(1)}`;
  }
  return out;
}

/** Obergrenze in groben Stufen, damit man die Kurve beim Ziehen wachsen und schrumpfen sieht. */
function roomFor(v: number): number {
  let top = 50000;
  while (top < v) top *= Math.SQRT2;
  return top;
}

type Props = {
  fan: FanPoint[];
  success: number;
  retireAge: number;
  /** Nur das Bild, ohne Beschriftung. */
  bare?: boolean;
};

/**
 * Das Vermögen als Bergrücken: hinten der mittlere Verlauf, vorn schwache Börsenjahre (in 15 von 100 Fällen
 * kommt es noch schlechter). Die Sonne steht umso höher, je sicherer der Plan ist.
 */
export function Ridge({ fan, success, retireAge, bare }: Props) {
  const { ref, w, h } = useWidth<HTMLDivElement>();
  const id = useId().replace(/:/g, "");
  const [at, setAt] = useState<number | null>(null);
  const timer = useRef(0);
  useEffect(() => () => clearTimeout(timer.current), []);

  const first = fan[0]!.age;
  const last = fan[fan.length - 1]!.age;
  const pad = bare ? 0 : PAD;
  const x = (age: number) => pad + ((age - first) / Math.max(1, last - first)) * (w - 2 * pad);
  const base = h;
  const summit = Math.max(62, h * 0.38);
  const room = roomFor(Math.max(...fan.map((f) => Math.max(f.mid, f.low))));
  const y = (v: number) => base - (v / room) * (base - summit);
  const line = (k: "mid" | "low") => smooth(fan.map((f) => [x(f.age), y(f[k])] as XY));
  // Die Flächen laufen bis zum Bildrand weiter, die Linien nur so weit wie die Daten.
  const area = (path: string, a: number, b: number) => `M-2,${base}L-2,${y(a).toFixed(1)}L${path.slice(1)}L${w + 2},${y(b).toFixed(1)}L${w + 2},${base}Z`;
  const mid = line("mid");
  const low = line("low");

  const peak = fan.find((f) => f.age === retireAge) ?? fan[0]!;
  const empty = fan.find((f) => f.low <= 0 && f.age > retireAge);
  const emptyMid = fan.find((f) => f.mid <= 0 && f.age > retireAge);
  const peakX = x(peak.age);
  // Die Beschriftung steht auf der Seite, auf der neben dem Gipfel mehr Platz ist, die Sonne gegenüber.
  const legendLeft = peakX > w / 2;
  const sunX = legendLeft ? w - PAD - 44 : PAD + 44;
  const sunY = base - 14 - (Math.min(100, success) / 100) * (base - 14 - 26);

  const move = (e: PointerEvent<HTMLElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const share = (e.clientX - r.left - PAD) / Math.max(1, r.width - 2 * PAD);
    clearTimeout(timer.current);
    setAt(Math.min(last, Math.max(first, Math.round(first + share * (last - first)))));
  };
  const leave = () => {
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setAt(null), 1400);
  };
  const point = at === null ? null : fan.find((f) => f.age === at)!;

  const anchor = peakX > w - 70 ? "end" : peakX < 70 ? "start" : "middle";

  return (
    <div
      ref={ref}
      className="relative h-full min-h-0 w-full touch-pan-y select-none"
      onPointerDown={move}
      onPointerMove={(e) => (e.pointerType === "mouse" || e.buttons ? move(e) : undefined)}
      onPointerUp={leave}
      onPointerCancel={leave}
      onPointerLeave={leave}
    >
      {w > 0 && h > 0 && (
        <svg width={w} height={h} className="block" role="img" aria-label={`Vermögen von ${first} bis ${last}. Zum Ruhestand mit ${retireAge} im Mittel ${eurShort(peak.mid)}, in schwachen Jahren ${eurShort(peak.low)}.${empty ? ` In schwachen Jahren ist das Geld mit ${empty.age} weg.` : ""}`}>
          <defs>
            <radialGradient id={`sky${id}`} gradientUnits="userSpaceOnUse" cx={sunX} cy={sunY} r={Math.max(w * 0.8, 200)}>
              <stop offset="0" style={{ stopColor: "var(--sun)" }} stopOpacity="0.42" />
              <stop offset="0.16" style={{ stopColor: "var(--sun)" }} stopOpacity="0.2" />
              <stop offset="0.5" style={{ stopColor: "var(--sun)" }} stopOpacity="0.07" />
              <stop offset="1" style={{ stopColor: "var(--sun)" }} stopOpacity="0" />
            </radialGradient>
            <linearGradient id={`fade${id}`} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0" stopColor="#fff" stopOpacity="0" />
              <stop offset="0.3" stopColor="#fff" />
            </linearGradient>
            <mask id={`mask${id}`} maskUnits="userSpaceOnUse" x="0" y="0" width={w} height={h}>
              <rect width={w} height={h} fill={`url(#fade${id})`} />
            </mask>
          </defs>
          <rect width={w} height={h} fill={`url(#sky${id})`} mask={`url(#mask${id})`} />
          <circle cx={sunX} cy={sunY} r="13" style={{ fill: "var(--sun)" }} />
          <path d={area(mid, fan[0]!.mid, fan[fan.length - 1]!.mid)} fill="var(--ridge-mid)" />
          <path d={mid} fill="none" stroke="var(--ink)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
          <path d={area(low, fan[0]!.low, fan[fan.length - 1]!.low)} fill="var(--ridge-near)" />
          <path d={low} fill="none" style={{ stroke: "var(--glow)" }} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
          {!bare && <line x1={peakX} x2={peakX} y1={y(peak.mid)} y2={base} stroke="var(--ink)" strokeOpacity="0.35" />}
          {bare ? null : point ? (
            <>
              <line x1={x(point.age)} x2={x(point.age)} y1={summit - 6} y2={base} stroke="var(--ink)" strokeOpacity="0.7" />
              <circle cx={x(point.age)} cy={y(point.mid)} r="4.5" fill="var(--ink)" stroke="var(--bg)" strokeWidth="2" />
              <circle cx={x(point.age)} cy={y(point.low)} r="4.5" style={{ fill: "var(--glow)" }} stroke="var(--bg)" strokeWidth="2" />
            </>
          ) : (
            <>
              <circle cx={peakX} cy={y(peak.mid)} r="4.5" fill="var(--ink)" stroke="var(--bg)" strokeWidth="2" />
              <text x={anchor === "end" ? peakX + 8 : anchor === "start" ? peakX - 8 : peakX} y={y(peak.mid) - 13} textAnchor={anchor} fill="var(--ink)" fontSize="15" fontWeight="600">
                {eurShort(peak.mid)}
              </text>
              {emptyMid && <circle cx={x(emptyMid.age)} cy={base} r="4" fill="var(--ink)" stroke="var(--bg)" strokeWidth="2" />}
              {empty && <circle cx={x(empty.age)} cy={base} r="4" style={{ fill: "var(--glow)" }} stroke="var(--bg)" strokeWidth="2" />}
            </>
          )}
        </svg>
      )}
      {/* Auf breiten Bildschirmen laufen Himmel und Berge weich aus. */}
      <div className="pointer-events-none absolute inset-y-0 left-0 hidden w-12 bg-gradient-to-r from-bg to-transparent min-[900px]:block" />
      <div className="pointer-events-none absolute inset-y-0 right-0 hidden w-6 bg-gradient-to-l from-bg to-transparent min-[900px]:block" />
      {!bare && <div className={`pointer-events-none absolute top-1.5 text-[13px] leading-[1.35] ${legendLeft ? "left-5" : "right-5"}`}>
        <Key color="var(--ink)" name={point ? `mit ${point.age} im Mittel` : "mittlerer Verlauf"} value={point && eur(Math.round(point.mid / 1000) * 1000)} />
        <Key color="var(--glow)" name={point || !empty ? "schwache Jahre" : `schwache Jahre: leer mit ${empty.age}`} value={point && eur(Math.round(point.low / 1000) * 1000)} />
      </div>}
    </div>
  );
}

function Key({ color, name, value }: { color: string; name: string; value: string | null }) {
  return (
    <p className="flex items-center gap-1.5 whitespace-nowrap">
      <span className="h-[2px] w-3.5 rounded-full" style={{ background: color }} />
      {value && <strong className="font-semibold tabular-nums">{value}</strong>}
      <span className="text-soft">{name}</span>
    </p>
  );
}

/** Zeitachse unter der Kurve. Der Griff ist zugleich der Regler für den Ruhestand. */
export function RetireHandle({ first, last, value, min, max, onChange }: { first: number; last: number; value: number; min: number; max: number; onChange: (v: number) => void }) {
  const span = Math.max(1, last - first);
  const pos = (value - first) / span;
  const set = (v: number) => onChange(Math.min(max, Math.max(min, v)));
  const { dragging, handlers } = useSlide({
    pos,
    inset: PAD,
    onPos: (p) => set(Math.round(first + p * span)),
    onStep: (dir) => set(value + dir),
  });
  // Griff ganz im Bild halten und Zahlen am Rand ausblenden, wo er sie verdecken würde.
  const { ref, w } = useWidth<HTMLDivElement>();
  const HALF = 73;
  const track = Math.max(1, w - 2 * PAD);
  const at = Math.min(track - HALF + PAD - 4, Math.max(HALF - PAD + 4, pos * track));
  return (
    <div ref={ref} className="slide !h-[46px]" data-drag={dragging || undefined} {...handlers}>
      <div className="absolute inset-x-0 top-0 h-px bg-line" />
      <div className="absolute inset-y-0" style={{ left: PAD, right: PAD }}>
        <span className="absolute left-0 top-[13px] text-[13px] tabular-nums text-soft" style={{ opacity: at - HALF < 58 ? 0 : 1 }}>
          heute {first}
        </span>
        <span className="absolute right-0 top-[13px] text-[13px] tabular-nums text-soft" style={{ opacity: at + HALF > track - 24 ? 0 : 1 }}>
          {last}
        </span>
        <div className="absolute top-0 h-[7px] w-px bg-ink" style={{ left: `${pos * 100}%` }} />
        <div
          className="slide-handle absolute top-[7px] flex h-[34px] items-center gap-0.5 whitespace-nowrap rounded-full bg-ink pl-1.5 pr-1.5 text-[15px] text-bg"
          style={{ left: at }}
        >
          <ChevronLeft className="h-4 w-4 opacity-60" />
          <span>
            Ruhestand <strong className="font-bold tabular-nums">{value}</strong>
          </span>
          <ChevronRight className="h-4 w-4 opacity-60" />
        </div>
      </div>
      <input
        type="range"
        aria-label="Ruhestand mit"
        aria-valuetext={`${value} Jahren`}
        min={min}
        max={max}
        value={value}
        onChange={(e) => set(Number(e.target.value))}
      />
    </div>
  );
}
