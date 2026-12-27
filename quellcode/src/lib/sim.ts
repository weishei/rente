// 2.000 feste Börsenverläufe. Die Zufallszahlen sind immer dieselben: Gleiche Eingaben liefern immer
// das gleiche Ergebnis, und Vergleiche ("200 € mehr") werden nicht vom Zufall überdeckt.
// Die Startzahl ist aus 240 Kandidaten gewählt: Gegen 300.000 Läufe liegt das Ergebnis typischerweise
// 0,4 Punkte daneben und höchstens etwa 1 Punkt.
import { ALLOWANCE } from "./official";
import {
  capitalToday,
  giftInYear,
  payIn,
  plan,
  splitRate,
  taxRate,
  totalRate,
  twelve,
  type Inputs,
  type Options,
  type Plan,
} from "./pension";
import type { Phase } from "./market";

export const RUNS = 2000;
/** Ab dieser Sicherheit (von 100) gilt der Plan als solide. */
export const TARGET = 85;
const COLS = 128;

let zCache: Float64Array | null = null;
function randoms(): Float64Array {
  if (zCache) return zCache;
  let a = 20261284;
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
      const v = Math.sqrt(-2 * Math.log(Math.max(1e-12, rng()))) * Math.cos(2 * Math.PI * rng());
      z[r * COLS + y] = v;
      z[(r + 1) * COLS + y] = -v;
    }
  return (zCache = z);
}

/**
 * Der Jahresfaktor schwankt lognormal um den mittleren Faktor. Der Median entspricht damit dem mittleren
 * Verlauf, und ein Verlust über 100 % ist ausgeschlossen.
 */
export function sigma(ret: number, sd: number): number {
  const m = 1 + ret / 100;
  const s = Math.max(0, sd) / 100;
  return Math.sqrt(Math.log((1 + Math.sqrt(1 + (4 * s * s) / (m * m))) / 2));
}

/** Je Lauf und Jahr: Wachstumsfaktor, Endwert von 12 Monatsraten zu 1 € und Faktor für ein halbes Jahr. */
type Factors = { v: Float64Array; h: Float64Array; q: Float64Array; cols: number };
const cache = new Map<string, Factors>();

function factors(p: Phase, ter: number, deflate: number, cols: number): Factors {
  const key = [p.ret, p.sd, ter, deflate, cols].join("|");
  const hit = cache.get(key);
  if (hit) return hit;
  const z = randoms();
  const s = sigma(p.ret, p.sd);
  const f: Factors = {
    v: new Float64Array(RUNS * cols),
    h: new Float64Array(RUNS * cols),
    q: new Float64Array(RUNS * cols),
    cols,
  };
  for (let r = 0; r < RUNS; r++)
    for (let y = 0; y < cols; y++) {
      const v = Math.max(1e-9, (1 + p.ret / 100) * Math.exp(s * z[r * COLS + (y % COLS)]!) - ter / 100) / deflate;
      f.v[r * cols + y] = v;
      f.h[r * cols + y] = twelve(v);
      f.q[r * cols + y] = Math.sqrt(v);
    }
  if (cache.size > 7) cache.delete(cache.keys().next().value as string);
  cache.set(key, f);
  return f;
}

/** Vermögen zu Beginn eines Jahres: "mid" im mittleren Verlauf, "low" unterschreiten nur 15 von 100 Fällen. */
export type FanPoint = { age: number; low: number; mid: number };
export type Sim = { success: number; plan: Plan; fan: FanPoint[] };

/** In wie vielen von 100 Verläufen reicht das Geld bis zum Schluss? */
export function simulate(i: Inputs, o: Options = {}, fan = false): Sim {
  const { years, duration } = i;
  const total = years + duration;
  const infl = 1 + i.market.inflation / 100;
  const p = plan(i, o);
  const A = factors(i.market.before, i.ter, 1, total);
  const B = factors(i.market.after, i.ter, infl, total);
  const count = i.persons.length;
  const rate = taxRate(i);
  const { shift } = i.market;
  const taxBefore = i.market.before.taxable;
  const taxAfter = i.market.after.taxable;

  const start = capitalToday(i);
  const pay = Array.from({ length: years }, (_, y) => payIn(i, y, o));
  const giftA = Array.from({ length: years }, (_, y) => giftInYear(i, y) * Math.pow(infl, y));
  const paidIn = pay.map((p, y) => p * 12 + giftA[y]!);
  const freeGain = (ALLOWANCE * count) / taxBefore;
  const giftB = Array.from({ length: duration }, (_, k) => giftInYear(i, years + k));
  const free = Array.from({ length: duration }, (_, k) => (ALLOWANCE * count) / Math.pow(infl, years + k));
  const need = p.years.map((y) => y.need);
  const today = Math.pow(infl, years);
  const root = Math.sqrt(infl);
  const grid = fan ? Array.from({ length: total + 1 }, () => new Float64Array(RUNS)) : null;

  let ok = 0;
  for (let r = 0; r < RUNS; r++) {
    let at = r * total;
    let cap = start;
    let paid = start;
    if (grid) grid[0]![r] = start;
    for (let y = 0; y < years; y++, at++) {
      cap = (cap + giftA[y]!) * A.v[at]! + pay[y]! * A.h[at]!;
      paid += paidIn[y]!;
      const gain = cap - paid;
      if (gain > 0) paid += gain < freeGain ? gain : freeGain;
      if (grid) grid[y + 1]![r] = cap / Math.pow(infl, y + 1);
    }
    const tax0 = cap > paid ? shift * (cap - paid) * taxBefore * rate : 0;
    paid = (paid * (1 - shift) + shift * cap - tax0) / today;
    cap = (cap - tax0) / today;
    if (grid) grid[years]![r] = cap;

    let alive = true;
    for (let k = 0; k < duration; k++, at++) {
      const n = need[k]!;
      const gift = giftB[k]!;
      if (gift > 0) {
        cap += gift;
        paid += gift;
      }
      if (n > 0) {
        const q = B.q[at]!;
        const middle = cap * q;
        const share = 1 - paid / (middle * root);
        let tax = 0;
        if (share > 0) {
          const t = n * 12 * share * taxAfter - free[k]!;
          if (t > 0) tax = t * rate;
        }
        const sold = (n * 12 + tax) / middle;
        cap = cap * B.v[at]! - n * B.h[at]! - tax * q;
        if (!(cap >= 0)) {
          alive = false;
          break;
        }
        paid = sold < 1 ? (paid * (1 - sold)) / infl : 0;
      } else {
        cap *= B.v[at]!;
        paid /= infl;
      }
      if (grid) grid[years + k + 1]![r] = cap;
    }
    if (alive) ok++;
  }

  const age = i.persons[0]!.age;
  const pick = (v: Float64Array, x: number) => v[Math.min(RUNS - 1, Math.floor(x * RUNS))]!;
  const lows = (grid ?? []).map((v) => pick(v.sort(), 1 - TARGET / 100));
  const points = lows.map((_, y) => ({ age: age + y, low: calm(lows, y, years), mid: p.path[y]! }));
  return { success: (ok / RUNS) * 100, plan: p, fan: points };
}

/** Glättet das restliche Zufallszittern fürs Auge. Der Knick zum Ruhestand und das Ende bei 0 bleiben. */
function calm(v: number[], k: number, bend: number): number {
  if (v[k]! <= 0 || k === 0 || k === bend || k === v.length - 1) return v[k]!;
  const from = k < bend ? 0 : bend;
  const to = k < bend ? bend : v.length - 1;
  const reach = Math.min(3, k - from, to - k);
  let sum = 0;
  let weight = 0;
  for (let d = -reach; d <= reach; d++) {
    const w = reach + 1 - Math.abs(d);
    sum += v[k + d]! * w;
    weight += w;
  }
  return sum / weight;
}

export const safe = (success: number) => Math.round(success) >= TARGET;

/** Derselbe Haushalt, der zusammen "extra" € im Monat mehr spart. */
function withExtra(i: Inputs, extra: number): Inputs {
  const rates = splitRate(i.persons, totalRate(i.persons) + extra);
  return { ...i, persons: i.persons.map((p, n) => ({ ...p, rate: rates[n]! })) };
}

/** Zusätzliche Sparrate (auf 10 € gerundet), bis der Plan solide ist. null = so nicht erreichbar. */
export function extraForTarget(i: Inputs): number | null {
  const ok = (steps: number) => safe(simulate(withExtra(i, steps * 10)).success);
  if (ok(0)) return 0;
  if (i.years <= 0) return null;
  let lo = 0;
  let hi = 2000; // höchstens 20.000 € im Monat
  if (!ok(hi)) return null;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (ok(mid)) hi = mid;
    else lo = mid;
  }
  return hi * 10;
}

/** Nach wie vielen vollen Jahren kann das Sparen enden, ohne dass der Plan unter "solide" fällt? */
export function coastYear(i: Inputs): number | null {
  const ok = (stopYear: number) => safe(simulate(i, { stopYear }).success);
  if (!ok(i.years)) return null;
  let lo = -1;
  let hi = i.years;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (ok(mid)) hi = mid;
    else lo = mid;
  }
  return hi;
}

/** So viel müsste heute da sein, damit es ohne jede weitere Einzahlung solide reicht. */
export function capitalForStop(i: Inputs): number {
  const have = capitalToday(i);
  const at = (total: number): Inputs => ({
    ...i,
    persons: i.persons.map((p, n) => ({ ...p, capital: have > 0 ? (p.capital * total) / have : n === 0 ? total : 0 })),
  });
  const ok = (total: number) => safe(simulate(at(total), { stopYear: 0 }).success);
  if (ok(0)) return 0;
  let hi = 100000;
  for (let n = 0; n < 20 && !ok(hi); n++) hi *= 2;
  let lo = hi > 100000 ? hi / 2 : 0;
  while (hi - lo > 1000) {
    const mid = (lo + hi) / 2;
    if (ok(mid)) hi = mid;
    else lo = mid;
  }
  return Math.ceil(hi / 1000) * 1000;
}

export type Lever = { key: "work" | "spend" | "save"; step: number; success: number };

/** Was bringt am meisten? Drei gut vergleichbare Schritte, der beste zuerst. */
export function levers(i: Inputs): Lever[] {
  const cut = Math.max(50, Math.round((i.wish * 0.1) / 50) * 50);
  const out: Lever[] = [];
  if (i.duration >= 5) {
    const years = i.years + 2;
    // Ein geänderter Bedarf kann frühestens ein Jahr nach dem Ruhestand beginnen, wie in den Eingaben.
    const change = i.change && { ...i.change, year: Math.max(i.change.year, years + 1) };
    out.push({ key: "work", step: 2, success: simulate({ ...i, years, duration: i.duration - 2, change }).success });
  }
  if (i.wish > cut) out.push({ key: "spend", step: cut, success: simulate({ ...i, wish: i.wish - cut }).success });
  if (i.years > 0) out.push({ key: "save", step: 200, success: simulate(withExtra(i, 200)).success });
  return out.sort((a, b) => b.success - a.success);
}
