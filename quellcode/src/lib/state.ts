// Was der Mensch eingibt (Alter statt "in x Jahren") und wie daraus die Rechengrößen werden.
import { DEFAULT_INPUTS, officialValues, type Inputs, type Person, type Settings } from "./pension";

export type State = {
  p1: Person;
  p2: Person;
  partner: boolean;
  retireAge: number;
  endAge: number;
  wish: number;
  /** Bedarf vor dem Einschalten der Partnerin / des Partners. */
  wishSingle: number | null;
  otherIncome: number;
  ter: number;
  deductions: number;
  kest: boolean;
  teilfreistellung: boolean;
  kirchensteuer: boolean;
  taxMode: "A" | "B";
  mcSdAcc: number;
  mcSdWd: number;
  /** Nur von Hand geänderte Werte. Alles andere folgt automatisch den amtlichen Werten. */
  overrides: Partial<Settings>;
  /** Felder, die schon angefasst wurden, z. B. "p1.age". Der Rest sind Beispielzahlen. */
  edited: string[];
};

const d = DEFAULT_INPUTS;
export const DEFAULT_STATE: State = {
  p1: d.p1,
  p2: d.p2,
  partner: false,
  retireAge: d.p1.age + d.years,
  endAge: d.p1.age + d.years + d.duration,
  wish: d.wish,
  wishSingle: null,
  otherIncome: d.otherIncome,
  ter: d.ter,
  deductions: d.deductions,
  kest: d.kest,
  teilfreistellung: d.teilfreistellung,
  kirchensteuer: d.kirchensteuer,
  taxMode: d.taxMode,
  mcSdAcc: d.mcSdAcc,
  mcSdWd: d.mcSdWd,
  overrides: {},
  edited: [],
};

export function settingsOf(s: State): Settings {
  const o = officialValues();
  return {
    rentenwert: o.rentenwert,
    durchschnittsentgelt: o.durchschnittsentgelt,
    bbg: o.bbg,
    regelaltersgrenze: 67,
    fruehesterRentenbeginn: 63,
    sparerpauschbetrag: 1000,
    ...s.overrides,
  };
}

const whole = (v: number, max: number) => Math.min(max, Math.max(0, Math.round(v || 0)));

export function toInputs(s: State): Inputs {
  const age = whole(s.p1.age, 120);
  const years = whole(s.retireAge - age, 80);
  const { retireAge: _r, endAge, wishSingle: _w, overrides: _o, edited: _e, ...rest } = s;
  return {
    ...rest,
    p1: { ...s.p1, age },
    p2: { ...s.p2, age: whole(s.p2.age, 120) },
    years,
    duration: whole(endAge - (age + years), 80),
    settings: settingsOf(s),
  };
}

/** Meldung, solange die Eingaben keine sinnvolle Rechnung erlauben. */
export function problem(s: State): string | null {
  if (s.p1.age < 15 || s.p1.age > 100) return "Bitte dein Alter eintragen.";
  if (s.partner && (s.p2.age < 15 || s.p2.age > 100)) return "Bitte das Alter von Person 2 eintragen.";
  if (!s.wish) return "Bitte dein Wunsch-Einkommen im Ruhestand eintragen.";
  if (s.retireAge < 30 || s.retireAge > 80) return "Bitte ein Ruhestandsalter zwischen 30 und 80 eintragen.";
  if (s.endAge <= Math.max(s.retireAge, s.p1.age) || s.endAge > 115)
    return "„Geld soll reichen bis“ muss nach dem Ruhestandsbeginn liegen, höchstens bei 115.";
  if (settingsOf(s).durchschnittsentgelt <= 0) return "Das Durchschnittsentgelt darf nicht leer sein.";
  return null;
}

const KEY = "altersvorsorge-rechner-v2";
const OLD_KEY = "altersvorsorge-rechner-v1";

export const CORE = ["age", "salary", "ep", "capital", "rate", "retire", "wish"].map((k) => `p1.${k}`);
export const CORE2 = ["age", "salary", "ep", "capital", "rate"].map((k) => `p2.${k}`);

/** Eingaben aus der Vorgängerversion übernehmen. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function migrate(old: any): State {
  const p1 = { ...d.p1, ...old.p1 };
  const p2 = { ...d.p2, ...old.p2 };
  const years = old.years ?? d.years;
  const duration = old.duration ?? d.duration;
  const st = old.settings ?? {};
  const was = { rentenwert: 42.52, durchschnittsentgelt: 51944, regelaltersgrenze: 67, fruehesterRentenbeginn: 63, sparerpauschbetrag: 1000 };
  const overrides: Partial<Settings> = {};
  for (const k of Object.keys(was) as (keyof typeof was)[])
    if (st[k] !== undefined && Math.abs(st[k] - was[k]) > 1e-9) overrides[k] = st[k];
  if (st.maxEp !== undefined && Math.abs(st.maxEp - 1.95) > 1e-9)
    overrides.bbg = Math.round(st.maxEp * (st.durchschnittsentgelt ?? was.durchschnittsentgelt));
  const edited: string[] = [];
  for (const k of ["age", "salary", "ep", "capital", "rate"] as const) {
    if (p1[k] !== d.p1[k]) edited.push(`p1.${k}`);
    if (p2[k] !== d.p2[k]) edited.push(`p2.${k}`);
  }
  if (years !== d.years) edited.push("p1.retire");
  if (old.wish !== undefined && old.wish !== d.wish) edited.push("p1.wish");
  const s = { ...DEFAULT_STATE };
  for (const k of ["partner", "wish", "otherIncome", "ter", "deductions", "kest", "teilfreistellung", "kirchensteuer", "taxMode", "mcSdAcc", "mcSdWd"] as const)
    if (old[k] !== undefined) (s as Record<string, unknown>)[k] = old[k];
  return { ...s, p1, p2, overrides, edited, retireAge: p1.age + years, endAge: p1.age + years + duration };
}

export function load(): State {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const s = JSON.parse(raw);
      return { ...DEFAULT_STATE, ...s, p1: { ...d.p1, ...s.p1 }, p2: { ...d.p2, ...s.p2 } };
    }
    const old = localStorage.getItem(OLD_KEY);
    if (old) return migrate(JSON.parse(old));
  } catch {
    /* Speicher nicht verfügbar */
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

export function loadDark(): boolean {
  try {
    return (localStorage.getItem(`${KEY}-theme`) ?? localStorage.getItem(`${OLD_KEY}-theme`)) === "dark";
  } catch {
    return false;
  }
}
export function saveDark(dark: boolean) {
  try {
    localStorage.setItem(`${KEY}-theme`, dark ? "dark" : "light");
  } catch {
    /* Speicher nicht verfügbar */
  }
}
