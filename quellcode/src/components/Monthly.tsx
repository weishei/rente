import { ChevronRight } from "lucide-react";
import type { Phase } from "@/lib/verdict";
import { nf } from "@/lib/format";
import { PAD, useWidth } from "./Ridge";

const PARTS = [
  { key: "need", name: "Erspartes", color: "var(--part-savings)", text: "var(--bg)" },
  { key: "other", name: "Weiteres", color: "var(--part-other)", text: "var(--bg)" },
  { key: "pension", name: "Rente", color: "var(--part-pension)", text: "#fff" },
] as const;

export const parts = (p: Phase) => {
  const total = p.wish + p.health;
  const pension = p.pensions.reduce((a, b) => a + b, 0);
  // Mehr Rente als Bedarf: Der Balken bleibt so hoch wie der Bedarf.
  const shown = Math.min(total, pension);
  return { total, pension: shown, other: Math.min(total - shown, p.other), need: Math.min(p.need, total) };
};

/** Woher das Geld im Ruhestand jeden Monat kommt, auf derselben Zeitachse wie die Kurve. */
export function Monthly({ phases, first, last, onOpen }: { phases: Phase[]; first: number; last: number; onOpen: () => void }) {
  const { ref, w } = useWidth<HTMLButtonElement>();
  const HEIGHT = 50;
  const x = (age: number) => PAD + ((age - first) / Math.max(1, last - first)) * (w - 2 * PAD);
  const max = Math.max(1, ...phases.map((p) => parts(p).total));
  const used = PARTS.filter((q) => phases.some((p) => parts(p)[q.key] > 0.5));
  // Altersangaben nur, wo sie nebeneinander passen. Der Ruhestand selbst steht schon im Griff darüber.
  let free = -99;
  const marks = [...phases.slice(1).map((p) => p.from), last].filter((age, k, all) => {
    const at = x(age);
    if (at - free < 26 || (k < all.length - 1 && x(last) - at < 26)) return false;
    free = at;
    return true;
  });
  return (
    <button ref={ref} type="button" onClick={onOpen} className="block w-full text-left" aria-label="Monatsgeld im Ruhestand, Einzelheiten anzeigen">
      <span className="flex items-center justify-between gap-3 px-5">
        <span className="flex items-center whitespace-nowrap text-[15px] font-semibold">
          Monatsgeld
          <ChevronRight className="h-4 w-4 text-soft" />
        </span>
        <span className="flex gap-3 text-[13px] text-soft">
          {used.map((q) => (
            <span key={q.key} className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-[3px]" style={{ background: q.color }} />
              {q.name}
            </span>
          ))}
        </span>
      </span>
      <span className="relative mt-1.5 block" style={{ height: HEIGHT }}>
        {w > 0 &&
          phases.map((p, k) => {
            const a = parts(p);
            const left = x(p.from) + (k ? 1 : 0);
            const width = Math.max(1, x(p.to) - left - (k < phases.length - 1 ? 1 : 0));
            let top = HEIGHT - (a.total / max) * HEIGHT;
            const shown = PARTS.filter((q) => a[q.key] > 0.5);
            return shown.map((q, n) => {
              const full = (a[q.key] / max) * HEIGHT;
              const height = Math.max(1, full - (n < shown.length - 1 ? 2 : 0));
              const at = top;
              top += full;
              return (
                <span
                  key={`${p.from}${q.key}`}
                  className="absolute grid place-items-center overflow-hidden text-[13px] font-semibold tabular-nums"
                  style={{ left, width, top: at, height, background: q.color, color: q.text, borderRadius: 3 }}
                >
                  {width >= 46 && height >= 16 ? nf(Math.round(a[q.key] / 10) * 10) : ""}
                </span>
              );
            });
          })}
      </span>
      <span className="relative block h-[18px] text-[13px] tabular-nums text-soft">
        {w > 0 &&
          marks.map((age) => (
            <span key={age} className="absolute top-0.5" style={{ left: Math.min(x(age), w - PAD - 8), translate: "-50% 0" }}>
              {age}
            </span>
          ))}
      </span>
    </button>
  );
}
