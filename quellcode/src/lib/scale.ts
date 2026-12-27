// Skalen der Schieberegler: Position 0..1 <-> Wert. Kleine Beträge bekommen mehr Platz als große.
export type Scale = {
  min: number;
  max: number;
  pos: (v: number) => number;
  value: (p: number) => number;
  /** Schrittweite an dieser Stelle. */
  step: (v: number) => number;
};

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const snap = (v: number, step: number) => Number((Math.round(v / step) * step).toFixed(4));

export function linear(min: number, max: number, step = 1): Scale {
  const span = Math.max(1e-9, max - min);
  return {
    min,
    max,
    pos: (v) => clamp((v - min) / span, 0, 1),
    value: (p) => clamp(snap(min + p * span, step), min, max),
    step: () => step,
  };
}

/** steps: [bis Betrag, Schritt], aufsteigend. bend > 1 spreizt den unteren Bereich. */
export function money(max: number, bend: number, steps: [number, number][]): Scale {
  const step = (v: number) => steps.find(([to]) => v < to)?.[1] ?? steps[steps.length - 1]![1];
  return {
    min: 0,
    max,
    pos: (v) => Math.pow(clamp(v / max, 0, 1), 1 / bend),
    value: (p) => {
      const raw = max * Math.pow(p, bend);
      return clamp(snap(raw, step(raw)), 0, max);
    },
    step,
  };
}

/** Ein Schritt nach oben oder unten, immer auf runde Werte. */
export function nudge(s: Scale, v: number, dir: 1 | -1): number {
  const step = s.step(dir > 0 ? v : Math.max(0, v - 1e-6));
  const next = dir > 0 ? Math.floor(v / step + 1e-9) * step + step : Math.ceil(v / step - 1e-9) * step - step;
  return clamp(Number(next.toFixed(4)), s.min, Math.max(s.max, v));
}

export const SCALES = {
  salary: money(300000, 1.3, [[Infinity, 1000]]),
  capital: money(3000000, 2.7, [[20000, 500], [100000, 1000], [500000, 5000], [Infinity, 25000]]),
  gift: money(2000000, 2.3, [[100000, 5000], [500000, 10000], [Infinity, 25000]]),
  rate: money(6000, 1.8, [[500, 10], [2000, 50], [Infinity, 100]]),
  wish: linear(500, 15000, 100),
  earned: money(5000, 1.5, [[Infinity, 10]]),
  gain: money(400, 1.2, [[Infinity, 5]]),
  health: money(1500, 1, [[Infinity, 10]]),
  other: money(6000, 1.8, [[500, 10], [Infinity, 50]]),
  points: linear(0, 70, 0.5),
};
