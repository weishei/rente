// Annahmen über Börse, Preise und Renten. Ein Regler führt von vorsichtig über realistisch bis zuversichtlich.
// Zum Vergleich: Aktien brachten in den USA seit 1900 nach Inflation 6,6 % im Jahr, Anleihen 1,6 %
// (UBS Global Investment Returns Yearbook 2026). Die App rechnet mit 4 % und 0,5 % bewusst vorsichtiger.

type Point = {
  /** Rendite im Jahr, nominal in Prozent. */
  stocks: number;
  safe: number;
  inflation: number;
  /** Abschlag auf die gesetzliche Rente in Prozent, weil das Rentenniveau sinken kann. */
  cut: number;
  /** Jährliche Erhöhung im Versorgungswerk. Bayern: 2025, 2026 und 2027 jeweils 1,5 %. */
  fundGrowth: number;
};
const CAREFUL: Point = { stocks: 4, safe: 1.5, inflation: 3, cut: 20, fundGrowth: 1 };
const NORMAL: Point = { stocks: 6, safe: 2.5, inflation: 2, cut: 10, fundGrowth: 1.5 };
const HOPEFUL: Point = { stocks: 8, safe: 3, inflation: 2, cut: 0, fundGrowth: 2 };

/** Übliche Schwankung im Jahr in Prozent. */
const SD_STOCKS = 15;
const SD_SAFE = 5;

/** mood: -100 vorsichtig, 0 realistisch, 100 zuversichtlich. Dazwischen wird gleichmäßig gemischt. */
export function outlook(mood: number): Point {
  const t = Math.min(100, Math.max(-100, mood)) / 100;
  const to = t < 0 ? CAREFUL : HOPEFUL;
  const w = Math.abs(t);
  const mix = (k: keyof Point) => NORMAL[k] + (to[k] - NORMAL[k]) * w;
  return {
    stocks: mix("stocks"),
    safe: mix("safe"),
    inflation: mix("inflation"),
    cut: mix("cut"),
    fundGrowth: mix("fundGrowth"),
  };
}

export const moodWord = (mood: number) =>
  mood <= -75 ? "vorsichtig" : mood < -15 ? "eher vorsichtig" : mood <= 15 ? "realistisch" : mood < 75 ? "eher zuversichtlich" : "zuversichtlich";

export type Phase = {
  /** Mittlere Rendite und Schwankung im Jahr in Prozent, vor Fondskosten. */
  ret: number;
  sd: number;
  /** Steuerpflichtiger Teil der Gewinne: Bei Aktienfonds sind 30 % steuerfrei (§ 20 InvStG). */
  taxable: number;
};

export type Market = {
  before: Phase;
  after: Phase;
  inflation: number;
  cut: number;
  fundGrowth: number;
  /** Anteil, der zum Ruhestand von Aktien in Sicheres umgeschichtet wird. Darauf fällt sofort Steuer an. */
  shift: number;
};

function phase(share: number, o: Point): Phase {
  const e = Math.min(100, Math.max(0, share)) / 100;
  const ret = e * o.stocks + (1 - e) * o.safe;
  return {
    ret,
    sd: Math.hypot(e * SD_STOCKS, (1 - e) * SD_SAFE),
    taxable: ret > 0 ? 1 - (0.3 * e * o.stocks) / ret : 1,
  };
}

/** Aktienanteile bis zum Ruhestand und im Ruhestand in Prozent. */
export function market(mood: number, stocksBefore: number, stocksAfter: number): Market {
  const o = outlook(mood);
  return {
    before: phase(stocksBefore, o),
    after: phase(stocksAfter, o),
    inflation: o.inflation,
    cut: o.cut,
    fundGrowth: o.fundGrowth,
    shift: stocksBefore > stocksAfter ? (stocksBefore - stocksAfter) / stocksBefore : 0,
  };
}
