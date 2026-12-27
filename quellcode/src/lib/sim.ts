// Monte-Carlo-Simulation: 2.000 feste Börsenverläufe.
// Feste Zufallszahlen, damit gleiche Eingaben immer das gleiche Ergebnis liefern
// und Vergleiche ("200 € mehr") nicht vom Zufall überdeckt werden.
import { activePersons, pensions, rateInYear, taxRate, type Inputs, type Scenario } from "./pension";
import { withCapital, withSalarySwitch } from "./coast";

export const RUNS = 2000;
/** Ab dieser Sicherheit (Prozent) gilt die Planung als solide. */
export const TARGET = 85;
const COLS = 160;

let zCache: Float64Array | null = null;
function randoms(): Float64Array {
  if (zCache) return zCache;
  let a = 20261227;
  const rng = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const z = new Float64Array(RUNS * COLS);
  // Paarweise gespiegelt (z und -z): gleicher Aufwand, ruhigeres Ergebnis.
  for (let r = 0; r < RUNS; r += 2)
    for (let y = 0; y < COLS; y++) {
      const v =
        Math.sqrt(-2 * Math.log(Math.max(1e-12, rng()))) * Math.cos(2 * Math.PI * rng());
      z[r * COLS + y] = v;
      z[(r + 1) * COLS + y] = -v;
    }
  return (zCache = z);
}

/**
 * Jahresfaktor schwankt lognormal um den Faktor des Szenarios. Der mittlere Verlauf (Median)
 * entspricht damit der Rendite der Karten, und ein Verlust über 100 % ist ausgeschlossen.
 */
export function sigma(ret: number, sd: number): number {
  const m = 1 + ret / 100;
  const s = Math.max(0, sd) / 100;
  return Math.sqrt(Math.log((1 + Math.sqrt(1 + (4 * s * s) / (m * m))) / 2));
}

/** Renditen (Prozent) eines Laufs, z. B. für die Gegenprobe mit accumulate/withdraw. */
export function runReturns(inputs: Inputs, sc: Scenario, r: number) {
  const z = randoms();
  const draw = (ret: number, sd: number, from: number, n: number) =>
    Array.from(
      { length: n },
      (_, y) => ((1 + ret / 100) * Math.exp(sigma(ret, sd) * z[r * COLS + ((from + y) % COLS)]!) - 1) * 100,
    );
  return {
    acc: draw(sc.ret, inputs.mcSdAcc, 0, inputs.years),
    wd: draw(sc.wRet, inputs.mcSdWd, inputs.years, inputs.duration),
  };
}

type Paths = { f: Float64Array; a: Float64Array; g: Float64Array; h: Float64Array };
const pathCache = new Map<string, Paths>();

/** Je Lauf und Jahr: Wachstumsfaktor und Endwert von 12 Monatsraten zu 1 €. */
function paths(inputs: Inputs, sc: Scenario): Paths {
  const { years, duration, ter, mcSdAcc, mcSdWd } = inputs;
  const key = [sc.key, years, duration, ter, mcSdAcc, mcSdWd].join("|");
  const hit = pathCache.get(key);
  if (hit) return hit;
  const z = randoms();
  const mk = (n: number) => new Float64Array(RUNS * n);
  const p: Paths = { f: mk(years), a: mk(years), g: mk(duration), h: mk(duration) };
  const fill = (F: Float64Array, A: Float64Array, n: number, from: number, factor: (z: number) => number) => {
    for (let r = 0; r < RUNS; r++)
      for (let y = 0; y < n; y++) {
        const v = Math.max(1e-9, factor(z[r * COLS + ((from + y) % COLS)]!));
        const m = Math.pow(v, 1 / 12) - 1;
        F[r * n + y] = v;
        A[r * n + y] = Math.abs(m) < 1e-12 ? 12 : (v - 1) / m;
      }
  };
  const s1 = sigma(sc.ret, mcSdAcc);
  const s2 = sigma(sc.wRet, mcSdWd);
  const infl = 1 + sc.infl / 100;
  fill(p.f, p.a, years, 0, (x) => (1 + sc.ret / 100) * Math.exp(s1 * x) - ter / 100);
  fill(p.g, p.h, duration, years, (x) => ((1 + sc.wRet / 100) * Math.exp(s2 * x)) / infl);
  if (pathCache.size > 12) pathCache.delete(pathCache.keys().next().value as string);
  pathCache.set(key, p);
  return p;
}

/** Monatlicher Bedarf aus dem Kapital je Ruhestandsjahr (heutige Kaufkraft). */
export function yearlyNeeds(inputs: Inputs, sc: Scenario): number[] {
  const list = pensions(inputs, sc);
  return Array.from({ length: inputs.duration }, (_, y) => {
    let income = inputs.otherIncome;
    for (const x of list) if (x.person.age + inputs.years + y >= x.startAge - 1e-9) income += x.netto;
    return Math.max(0, inputs.wish - income);
  });
}

export type FanPoint = { age: number; p10: number; p50: number; p90: number };
type Opts = { extraRate?: number; stopYear?: number; fan?: boolean };

/** Anteil der Verläufe (Prozent), in denen das Geld bis zum Schluss reicht. Alter/Jahre ganzzahlig. */
export function simulate(inputs: Inputs, sc: Scenario, opts: Opts = {}): { success: number; fan: FanPoint[] } {
  const { years, duration } = inputs;
  const p = paths(inputs, sc);
  const persons = activePersons(inputs);
  const start = persons.reduce((a, x) => a + x.capital, 0);
  const paid0 = persons.reduce((a, x) => a + Math.max(0, x.capital - x.gain), 0);
  const stop = opts.stopYear ?? years;
  const pay = Array.from({ length: years }, (_, y) =>
    y >= stop
      ? 0
      : persons.reduce((a, x, i) => a + rateInYear(x, y, i === 0 ? (opts.extraRate ?? 0) : 0), 0),
  );
  const infl = 1 + sc.infl / 100;
  // Erbe: vor dem Ruhestand nominal, danach in heutiger Kaufkraft wie der Rest der Entnahmephase.
  const gift = inputs.inherit && inputs.inherit.amount > 0 ? inputs.inherit : null;
  const giftAcc = gift && gift.year < years ? gift.amount * Math.pow(infl, gift.year) : 0;
  const giftWd = gift && gift.year >= years ? gift.year - years : -1;
  const paid = paid0 + pay.reduce((a, b) => a + b * 12, 0) + giftAcc;
  const deflator = Math.pow(infl, years);
  const free = inputs.teilfreistellung ? 0.7 : 1;
  const rate = taxRate(inputs.kirchensteuer);
  const pausch = inputs.settings.sparerpauschbetrag * persons.length;
  const allowance = pausch * Math.max(1, years);
  const taxA = inputs.kest && inputs.taxMode === "A";
  const taxB = inputs.kest && inputs.taxMode === "B";
  const needs = yearlyNeeds(inputs, sc);
  const grid = opts.fan ? Array.from({ length: years + duration + 1 }, () => new Float64Array(RUNS)) : null;

  let ok = 0;
  for (let r = 0; r < RUNS; r++) {
    let cap = start;
    if (grid) grid[0]![r] = start;
    for (let y = 0; y < years; y++) {
      const i = r * years + y;
      if (giftAcc && y === gift!.year) cap += giftAcc;
      cap = cap * p.f[i]! + pay[y]! * p.a[i]!;
      if (grid) grid[y + 1]![r] = cap / Math.pow(infl, y + 1);
    }
    if (taxA) cap -= Math.max(0, (cap - paid) * free - allowance) * rate;
    cap /= deflator;
    if (grid) grid[years]![r] = cap;

    let alive = true;
    let paidLeft = taxB ? Math.min(cap, paid / deflator) : 0;
    for (let y = 0; y < duration; y++) {
      const i = r * duration + y;
      const need = needs[y]!;
      if (y === giftWd) {
        cap += gift!.amount;
        if (taxB) paidLeft += gift!.amount;
      }
      if (!taxB) {
        cap = cap * p.g[i]! - need * p.h[i]!;
        if (cap < 0) alive = false;
      } else {
        const g = Math.pow(p.g[i]!, 1 / 12);
        let left = pausch;
        for (let m = 0; m < 12 && alive; m++) {
          cap = cap * g - need;
          if (need > 0 && cap > 0) {
            const total = cap + need;
            const share = Math.max(0, (total - paidLeft) / total);
            let taxable = need * share * free;
            const used = Math.min(left, taxable);
            left -= used;
            taxable -= used;
            cap -= taxable * rate;
            paidLeft = Math.max(0, paidLeft - need * (1 - share));
          }
          if (cap < 0) alive = false;
        }
      }
      if (grid) grid[years + y + 1]![r] = alive ? cap : 0;
      if (!alive && !grid) break;
    }
    if (alive) ok++;
  }

  const fan = (grid ?? []).map((v, y) => {
    v.sort();
    const q = (x: number) => v[Math.min(RUNS - 1, Math.floor(x * RUNS))]!;
    return { age: inputs.p1.age + y, p10: q(0.1), p50: q(0.5), p90: q(0.9) };
  });
  return { success: (ok / RUNS) * 100, fan };
}

const safe = (success: number) => Math.round(success) >= TARGET;

/** Zusätzliche Sparrate (auf 10 € aufgerundet) bis zur soliden Planung. null = so nicht erreichbar. */
export function extraRateForTarget(inputs: Inputs, sc: Scenario): number | null {
  const ok = (x: number) => safe(simulate(inputs, sc, { extraRate: x }).success);
  if (ok(0)) return 0;
  if (inputs.years <= 0) return null;
  let lo = 0;
  let hi = 2000; // in 10-€-Schritten, also höchstens 20.000 €
  if (!ok(hi * 10)) return null;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (ok(mid * 10)) hi = mid;
    else lo = mid;
  }
  return hi * 10;
}

export type Coast = {
  /** Volle Jahre ab heute, nach denen nichts mehr gespart werden muss. null = nicht erreichbar. */
  stopYear: number | null;
  stopAge: number | null;
  otherSalary: boolean;
};

/** Ab wann kann die Sparrate auf 0 sinken, ohne dass die Planung unter "solide" fällt? */
export function coastAge(inputs: Inputs, sc: Scenario): Coast {
  const persons = activePersons(inputs);
  const otherSalary = persons.some((x) => x.salaryAfter != null);
  const ok = (k: number) =>
    safe(simulate(withSalarySwitch(inputs, k), sc, { stopYear: k }).success);
  let stopYear: number | null = null;
  // Verdient jemand danach mehr, ist "später aufhören" nicht immer besser: dann jedes Jahr prüfen.
  if (persons.some((x) => x.salaryAfter != null && x.salaryAfter > x.salary)) {
    for (let k = 0; k <= inputs.years && stopYear === null; k++) if (ok(k)) stopYear = k;
  } else if (ok(inputs.years)) {
    let lo = -1;
    let hi = inputs.years;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (ok(mid)) hi = mid;
      else lo = mid;
    }
    stopYear = hi;
  }
  return { stopYear, stopAge: stopYear === null ? null : inputs.p1.age + stopYear, otherSalary };
}

/** So viel müsste heute da sein, damit es ohne jede weitere Einzahlung solide reicht. */
export function capitalNeededToday(inputs: Inputs, sc: Scenario): number {
  const base = withSalarySwitch(inputs, 0);
  const ok = (total: number) => safe(simulate(withCapital(base, total), sc, { stopYear: 0 }).success);
  if (ok(0)) return 0;
  let hi = 100000;
  for (let i = 0; i < 20 && !ok(hi); i++) hi *= 2;
  let lo = 0;
  while (hi - lo > 100) {
    const mid = (lo + hi) / 2;
    if (ok(mid)) hi = mid;
    else lo = mid;
  }
  return Math.ceil(hi / 100) * 100;
}

export type Lever = { key: string; label: string; success: number };

export function levers(inputs: Inputs, sc: Scenario): Lever[] {
  const cut = Math.max(50, Math.round((inputs.wish * 0.1) / 50) * 50);
  const list: { key: string; label: string; inputs: Inputs }[] = [];
  if (inputs.duration > 2)
    list.push({
      key: "work",
      label: "2 Jahre länger arbeiten",
      inputs: { ...inputs, years: inputs.years + 2, duration: inputs.duration - 2 },
    });
  if (inputs.years > 0)
    list.push({
      key: "save",
      label: "200 € mehr sparen",
      inputs: { ...inputs, p1: { ...inputs.p1, rate: inputs.p1.rate + 200 } },
    });
  if (inputs.wish > cut)
    list.push({
      key: "spend",
      label: `${cut.toLocaleString("de-DE")} € weniger ausgeben`,
      inputs: { ...inputs, wish: inputs.wish - cut },
    });
  return list
    .map((l) => ({ key: l.key, label: l.label, success: simulate(l.inputs, sc).success }))
    .sort((a, b) => b.success - a.success);
}
