// Was der Mensch eingibt, und wie daraus die Rechengrößen werden.
import { market } from "./market";
import { official, type Official } from "./official";
import { fundEstimate, pointsPerYear, splitRate, totalRate, type Inputs, type Kind, type Person } from "./pension";

export type PersonState = {
  age: number;
  salary: number;
  kind: Kind;
  /** Entgeltpunkte bisher. null = geschätzt. */
  points: number | null;
  /** Versicherungsjahre. null = geschätzt. */
  insured: number | null;
  /** Versorgungswerk: Monatsrente laut letzter Mitteilung. null = geschätzt. */
  earned: number | null;
  /** Versorgungswerk: Zuwachs je Arbeitsjahr. null = aus dem Gehalt geschätzt. */
  perYear: number | null;
  fundStart: number;
  fundCut: number;
  /** Entgeltpunkte aus der Zeit vor dem Versorgungswerk. */
  oldPoints: number;
  capital: number;
  rate: number;
  growth: number;
  pauseOn: boolean;
  from: number;
  to: number;
  pauseSalary: number;
  pauseRate: number;
  kidsOn: boolean;
  kids: number;
  giftOn: boolean;
  gift: number;
  giftAge: number;
};

export type State = {
  partner: boolean;
  /** Name der zweiten Person, nur zur Anzeige. */
  name: string;
  p1: PersonState;
  p2: PersonState;
  retireAge: number;
  endAge: number;
  /** Bedarf im Monat. Der jeweils andere Wert (allein / zu zweit) bleibt gemerkt. */
  wish: number;
  wishOther: number | null;
  other: number;
  changeOn: boolean;
  changeAge: number;
  /** Bedarf danach in Prozent von heute. */
  changeTo: number;
  healthOn: boolean;
  /** Beitrag je Person im Monat. null = geschätzt. */
  health: number | null;
  mood: number;
  /** Aktienanteil in Prozent bis zum Ruhestand und im Ruhestand. */
  stocks: number;
  stocksLater: number;
  ter: number;
  cut: number;
  church: boolean;
  /** Nur von Hand geänderte amtliche Werte. */
  overrides: Partial<Pick<Official, "rentenwert" | "durchschnittsentgelt" | "bbg">>;
  /** Angaben, die der Mensch selbst gemacht oder bestätigt hat. */
  known: string[];
  /** Der geführte Start ist erledigt oder übersprungen. */
  ready: boolean;
  /** Eingaben stammen aus der Vorgängerversion, der Hinweis dazu steht noch aus. */
  news: boolean;
};

const person = (age: number, salary: number, capital: number, rate: number): PersonState => ({
  age,
  salary,
  kind: "drv",
  points: null,
  insured: null,
  earned: null,
  perYear: null,
  fundStart: 67,
  fundCut: 27,
  oldPoints: 0,
  capital,
  rate,
  growth: 1,
  pauseOn: false,
  from: age + 1,
  to: age + 3,
  pauseSalary: Math.round(salary / 2000) * 1000,
  pauseRate: Math.round(rate / 100) * 50,
  kidsOn: false,
  kids: 1,
  giftOn: false,
  gift: 100000,
  giftAge: Math.max(age + 1, 60),
});

export const DEFAULT_STATE: State = {
  partner: false,
  name: "",
  p1: person(35, 65000, 20000, 400),
  p2: person(33, 45000, 10000, 200),
  retireAge: 67,
  endAge: 92,
  wish: 3000,
  wishOther: null,
  other: 0,
  changeOn: false,
  changeAge: 75,
  changeTo: 80,
  healthOn: true,
  health: null,
  mood: 0,
  stocks: 80,
  stocksLater: 40,
  ter: 0.2,
  cut: 18,
  church: false,
  overrides: {},
  known: [],
  ready: false,
  news: false,
};

export const officialOf = (s: State): Official => ({ ...official(), ...s.overrides });
export const partnerName = (s: State) => s.name.trim() || "Partner/in";

// --- Schätzungen, solange jemand seine Unterlagen nicht zur Hand hat -------------

/** Entgeltpunkte aus Alter und Gehalt. Früher war das Gehalt meist niedriger, deshalb nur 75 %. */
export function guessPoints(p: PersonState, o: Official): number {
  const start = p.salary > 1.3 * o.durchschnittsentgelt ? 25 : 20;
  return Math.round(Math.max(0, p.age - start) * 0.75 * pointsPerYear(p.salary, o) * 10) / 10;
}

/** Bisher erreichte Rente im Versorgungswerk, wenn mit 28 begonnen wurde. */
export function guessEarned(p: PersonState, o: Official): number {
  let sum = 0;
  for (let a = 28; a < p.age; a++) sum += fundEstimate(p.salary * 0.85, a, o);
  return Math.round(sum / 10) * 10;
}

/** Angaben, die das Ergebnis spürbar bewegen, aber noch geschätzt oder Beispiel sind. */
export type Open = { key: string; label: string; tab: Tab };
export type Tab = "p1" | "p2" | "plan" | "assume";
export function openItems(s: State): Open[] {
  const out: Open[] = [];
  const add = (key: string, label: string, tab: Tab) => {
    if (!s.known.includes(key)) out.push({ key, label, tab });
  };
  for (const k of s.partner ? (["p1", "p2"] as const) : (["p1"] as const)) {
    const p = s[k];
    add(`${k}.age`, "Alter", k);
    add(`${k}.salary`, "Gehalt", k);
    if (p.kind === "drv" && p.points === null) out.push({ key: `${k}.points`, label: "Entgeltpunkte", tab: k });
    if (p.kind === "fund" && p.earned === null) out.push({ key: `${k}.earned`, label: "Rente laut Mitteilung", tab: k });
    add(`${k}.capital`, "Erspartes", k);
    add(`${k}.rate`, "Sparrate", k);
  }
  add("retireAge", "Ruhestand", "plan");
  add("wish", "Bedarf", "plan");
  add("stocks", "Aktienanteil bis zum Ruhestand", "assume");
  add("stocksLater", "Aktienanteil im Ruhestand", "assume");
  return out;
}

// --- Ändern: Danach passt immer alles zusammen, es gibt keine ungültigen Zustände ----

const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(lo, hi), Math.max(lo, v));

function fixPerson(p: PersonState, years: number, end: number): PersonState {
  const age = clamp(Math.round(p.age), 16, 90);
  const from = clamp(Math.round(p.from), age, age + Math.max(0, years - 1));
  return {
    ...p,
    age,
    from,
    to: clamp(Math.round(p.to), from + 1, Math.max(from + 1, age + years)),
    giftAge: clamp(Math.round(p.giftAge), age, age + end - 1),
  };
}

export function fix(s: State): State {
  const age = clamp(Math.round(s.p1.age), 16, 90);
  const retireAge = clamp(Math.round(s.retireAge), age, 90);
  const endAge = clamp(Math.round(s.endAge), Math.max(retireAge + 3, 75), 110);
  const years = retireAge - age;
  const end = endAge - age;
  return {
    ...s,
    p1: fixPerson(s.p1, years, end),
    p2: fixPerson(s.p2, years, end),
    retireAge,
    endAge,
    wish: Math.max(100, s.wish),
    changeAge: clamp(Math.round(s.changeAge), retireAge + 1, endAge - 1),
  };
}

/** Haushalte zu zweit brauchen nach der OECD-Skala rund das 1,5-Fache. Als Startwert, bis es jemand besser weiß. */
export function switchPartner(s: State, on: boolean): State {
  if (on === s.partner) return s;
  const guess = on ? Math.round((s.wish * 1.5) / 100) * 100 : Math.round(s.wish / 1.5 / 100) * 100;
  return fix({
    ...s,
    partner: on,
    wish: s.wishOther ?? guess,
    wishOther: s.wish,
    known: s.wishOther === null ? s.known.filter((k) => k !== "wish") : s.known,
  });
}

/** Sparrate des Haushalts ändern, Aufteilung wie bisher, auf ganze Euro. */
export function withTotalRate(s: State, total: number): State {
  if (!s.partner) return { ...s, p1: { ...s.p1, rate: total } };
  const first = Math.round(splitRate([s.p1, s.p2], total)[0]!);
  return { ...s, p1: { ...s.p1, rate: first }, p2: { ...s.p2, rate: total - first } };
}
export const householdRate = (s: State) => totalRate(s.partner ? [s.p1, s.p2] : [s.p1]);

// --- Eingaben -> Rechengrößen --------------------------------------------------

function toPerson(p: PersonState, o: Official): Person {
  return {
    age: p.age,
    salary: p.salary,
    kind: p.kind,
    points: p.kind === "drv" ? (p.points ?? guessPoints(p, o)) : p.oldPoints,
    insured: p.insured,
    children: p.kidsOn ? p.kids : 0,
    fund: { earned: p.earned ?? guessEarned(p, o), perYear: p.perYear, start: p.fundStart, deduction: p.fundCut },
    capital: p.capital,
    rate: p.rate,
    growth: p.growth,
    pause: p.pauseOn ? { from: p.from, to: p.to, salary: p.pauseSalary, rate: p.pauseRate } : null,
  };
}

export function toInputs(raw: State): Inputs {
  const s = fix(raw);
  const o = officialOf(s);
  const people = s.partner ? [s.p1, s.p2] : [s.p1];
  return {
    persons: people.map((p) => toPerson(p, o)),
    years: s.retireAge - s.p1.age,
    duration: s.endAge - s.retireAge,
    wish: s.wish,
    change: s.changeOn ? { year: s.changeAge - s.p1.age, factor: s.changeTo / 100 } : null,
    other: s.other,
    health: s.healthOn ? { amount: s.health } : null,
    gifts: people.filter((p) => p.giftOn && p.gift > 0).map((p) => ({ amount: p.gift, year: p.giftAge - p.age })),
    ter: s.ter,
    deduction: s.cut,
    church: s.church,
    market: market(s.mood, s.stocks, s.stocksLater),
    official: o,
  };
}

// --- Speichern -----------------------------------------------------------------

const KEY = "altersvorsorge-rechner-v3";
const OLD_KEY = "altersvorsorge-rechner-v2";
const THEME = `${KEY}-ansicht`;

/** Frühere Auswahl zur Schwankung -> Aktienanteil. */
const SHARE: Record<number, number> = { 15: 100, 11: 70, 8: 50, 6: 20, 1: 0 };
const toShare = (sd: unknown) => SHARE[Number(sd)] ?? clamp(Math.round((Number(sd) || 15) / 1.5) * 10, 0, 100);

/** Eingaben aus der Vorgängerversion übernehmen. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function migrate(old: any): State {
  const edited: string[] = old.edited ?? [];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const one = (k: "p1" | "p2", x: any = {}, giftOn: boolean, gift: number | null, giftAge: number | null): PersonState => {
    const p = { ...DEFAULT_STATE[k], ...(old[k] ?? {}) };
    const fund = k === "p2" && !!x.fundOn;
    const ep = edited.includes(`${k}.ep`) ? Number(p.ep) || 0 : null;
    // Ganz früher wurde der Zuwachs aus zwei Mitteilungen berechnet.
    const diff = x.fundPrev != null && x.fundEarned != null && !x.fundDirect && x.fundEarned >= x.fundPrev ? x.fundEarned - x.fundPrev : null;
    const base = person(p.age, p.salary, p.capital, p.rate);
    const pause = !!x.pauseOn && [x.from, x.to, x.salary, x.rate].every((v) => v != null);
    const giftFull = giftOn && gift != null && giftAge != null;
    return {
      ...base,
      kind: fund ? "fund" : "drv",
      points: fund ? null : ep,
      oldPoints: fund ? (ep ?? 0) : 0,
      insured: p.insuredYears ?? null,
      earned: x.fundEarned ?? null,
      perYear: x.fundPerYear ?? diff,
      fundStart: x.fundStart ?? 67,
      fundCut: x.fundDeduction ?? 27,
      growth: p.growth ?? 1,
      ...(pause ? { pauseOn: true, from: x.from, to: x.to, pauseSalary: x.salary, pauseRate: x.rate } : {}),
      ...(x.childrenOn && x.children ? { kidsOn: true, kids: x.children } : {}),
      ...(gift != null ? { gift } : {}),
      ...(giftAge != null ? { giftAge } : {}),
      giftOn: giftFull,
    };
  };
  // Früher galt ein Schalter für beide Erben.
  const both = old.inherit2On === undefined && old.inheritOn;
  const wish = old.wishPending ? Math.round(((old.wishSingle ?? old.wish) * 1.5) / 100) * 100 : old.wish;
  const pick = <T,>(v: T | undefined | null, d: T) => (v === undefined || v === null ? d : v);
  const known = edited.filter((k) => !k.endsWith(".ep")).map((k) => (k === "p1.retire" ? "retireAge" : k === "p1.wish" ? "wish" : k));
  return fix({
    ...DEFAULT_STATE,
    partner: !!old.partner,
    name: old.name2 ?? "",
    p1: one("p1", old.x1, !!old.inheritOn, old.inheritAmount, old.inheritAge),
    p2: one("p2", old.x2, both || !!old.inherit2On, old.inherit2Amount, old.inherit2Age),
    retireAge: pick(old.retireAge, DEFAULT_STATE.retireAge),
    endAge: pick(old.endAge, DEFAULT_STATE.endAge),
    wish: pick(wish, DEFAULT_STATE.wish),
    wishOther: old.partner ? pick(old.wishSingle, null) : pick(old.wishCouple, null),
    other: pick(old.otherIncome, 0),
    stocks: toShare(pick(old.mcSdAcc, 15)),
    stocksLater: toShare(pick(old.mcSdWd, 6)),
    ter: pick(old.ter, 0.2),
    cut: pick(old.deductions, 18),
    church: !!old.kirchensteuer,
    overrides: Object.fromEntries(
      Object.entries(old.overrides ?? {}).filter(([k]) => ["rentenwert", "durchschnittsentgelt", "bbg"].includes(k)),
    ),
    known: old.wishPending ? known.filter((k) => k !== "wish") : known,
    ready: known.length > 0 || !!old.partner,
    news: known.length > 0 || !!old.partner,
  });
}

export function load(): State {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const s = JSON.parse(raw);
      return fix({
        ...DEFAULT_STATE,
        ...s,
        p1: { ...DEFAULT_STATE.p1, ...s.p1 },
        p2: { ...DEFAULT_STATE.p2, ...s.p2 },
      });
    }
    const old = localStorage.getItem(OLD_KEY);
    if (old) return migrate(JSON.parse(old));
  } catch {
    /* Speicher nicht verfügbar oder unlesbar */
  }
  return DEFAULT_STATE;
}

export function save(s: State) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* Speicher nicht verfügbar */
  }
}

/** Dunkel ist der Normalfall, hell nur auf Wunsch. */
export function loadLight(): boolean {
  try {
    return localStorage.getItem(THEME) === "hell";
  } catch {
    return false;
  }
}
export function saveLight(light: boolean) {
  try {
    localStorage.setItem(THEME, light ? "hell" : "dunkel");
  } catch {
    /* Speicher nicht verfügbar */
  }
}
