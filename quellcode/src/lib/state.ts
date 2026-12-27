// Was der Mensch eingibt (Alter statt "in x Jahren") und wie daraus die Rechengrößen werden.
import { DEFAULT_INPUTS, officialValues, type Inputs, type Person, type Settings } from "./pension";

/** Freiwillige Angaben je Person. null = noch nicht ausgefüllt. */
export type Extra = {
  pauseOn: boolean;
  from: number | null;
  to: number | null;
  salary: number | null;
  rate: number | null;
  childrenOn: boolean;
  children: number | null;
  fundOn: boolean;
  fundEarned: number | null;
  /** Erreichte Rente laut vorheriger Mitteilung. Daraus rechnet die App den Zuwachs aus. */
  fundPrev: number | null;
  /** true: Zuwachs wird von Hand eingetragen (fundPerYear). */
  fundDirect: boolean;
  fundPerYear: number | null;
  fundStart: number;
  fundDeduction: number;
  /** Zuwachs je Jahr in der Zeit mit weniger Einkommen. */
  fundGain: number | null;
};
const EMPTY: Extra = { pauseOn: false, from: null, to: null, salary: null, rate: null, childrenOn: false, children: null, fundOn: false, fundEarned: null, fundPrev: null, fundDirect: false, fundPerYear: null, fundStart: 67, fundDeduction: 27, fundGain: null };

export type State = {
  p1: Person;
  p2: Person;
  partner: boolean;
  /** Freiwilliger Name der zweiten Person, nur zur Anzeige. */
  name2: string;
  retireAge: number;
  endAge: number;
  wish: number;
  /** Bedarf vor dem Einschalten der Partnerin / des Partners. */
  wishSingle: number | null;
  /** Gemeinsamer Bedarf, falls die zweite Person gerade ausgeschaltet ist. */
  wishCouple: number | null;
  /** Zweite Person ist an, aber der gemeinsame Bedarf fehlt noch. */
  wishPending: boolean;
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
  inheritOn: boolean;
  /** Eigener Anteil nach Steuern, heutige Kaufkraft. */
  inheritAmount: number | null;
  inheritAge: number | null;
  /** Dasselbe für die zweite Person, Alter = ihr eigenes. */
  inherit2Amount: number | null;
  inherit2Age: number | null;
  x1: Extra;
  x2: Extra;
};

const d = DEFAULT_INPUTS;
export const DEFAULT_STATE: State = {
  p1: d.p1,
  p2: d.p2,
  partner: false,
  name2: "",
  retireAge: d.p1.age + d.years,
  endAge: d.p1.age + d.years + d.duration,
  wish: d.wish,
  wishSingle: null,
  wishCouple: null,
  wishPending: false,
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
  inheritOn: false,
  inheritAmount: null,
  inheritAge: null,
  inherit2Amount: null,
  inherit2Age: null,
  x1: EMPTY,
  x2: EMPTY,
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

export type InheritEntry = {
  who: 1 | 2;
  amount: number | null;
  age: number | null;
  /** Dieses Erbe fehlt noch ganz oder teilweise. */
  missing: boolean;
  /** Warum es noch nicht mitzählt. null = zählt mit oder ist absichtlich leer. */
  issue: string | null;
  year: number | null;
};

/** Eigenes Erbe und, mit Partner/in, das der zweiten Person. Wer nichts erbt, lässt die Felder leer. */
export function inheritEntries(s: State): InheritEntry[] {
  const raw = [{ who: 1 as const, amount: s.inheritAmount, age: s.inheritAge, now: s.p1.age }];
  const list = s.partner
    ? [...raw, { who: 2 as const, amount: s.inherit2Amount, age: s.inherit2Age, now: s.p2.age }]
    : raw;
  const blank = (x: { amount: number | null; age: number | null }) => x.amount === null && x.age === null;
  const allBlank = list.every(blank);
  // Alter der zweiten Person, wenn die Planung endet
  const end = s.endAge - s.p1.age;
  return list.map(({ who, amount, age, now }) => {
    const base = { who, amount, age, year: null };
    if (blank({ amount, age }))
      return allBlank && who === 1
        ? { ...base, missing: true, issue: "Zählt erst, wenn Betrag und Alter eingetragen sind." }
        : { ...base, missing: false, issue: null };
    if (amount === 0) return { ...base, missing: false, issue: null };
    if (amount === null || age === null)
      return { ...base, missing: true, issue: "Zählt erst, wenn Betrag und Alter eingetragen sind." };
    if (age < now) return { ...base, missing: false, issue: `Das Alter dabei muss mindestens ${now} sein.` };
    if (age - now >= end)
      return { ...base, missing: false, issue: `Das Alter dabei muss unter ${now + end} liegen, bis dahin ist geplant.` };
    return { ...base, missing: false, issue: null, year: Math.round(age - now) };
  });
}

/** Warum die Zeit mit weniger Einkommen noch nicht mitzählt. null = zählt mit. */
export function pauseIssue(x: Extra, age: number, stopAge: number): string | null {
  if (x.from === null || x.to === null || (x.fundOn ? x.fundGain : x.salary) === null || x.rate === null)
    return "Zählt erst, wenn alle vier Felder ausgefüllt sind. 0 ist erlaubt.";
  if (x.to <= x.from) return "„Bis Alter“ muss größer sein als „Von Alter“.";
  if (x.to <= age) return "Diese Zeit liegt in der Vergangenheit. Ihre Punkte stehen schon in der Renteninformation.";
  if (x.from >= stopAge) return "Diese Zeit liegt nach dem Ruhestandsbeginn.";
  return null;
}

/** Zuwachs der Monatsrente je Arbeitsjahr. null = noch nicht bekannt. */
export function fundGrowth(x: Extra): number | null {
  if (x.fundDirect) return x.fundPerYear;
  if (x.fundEarned === null || x.fundPrev === null || x.fundPrev > x.fundEarned) return null;
  return x.fundEarned - x.fundPrev;
}

/** Was beim Versorgungswerk noch fehlt. null = vollständig. */
export function fundIssue(x: Extra): string | null {
  if (x.fundEarned === null || fundGrowth(x) === null) {
    if (!x.fundDirect && x.fundEarned !== null && x.fundPrev !== null)
      return "Die ältere Rente ist höher als die neue. Bitte beide Zahlen prüfen.";
    return "Bitte die ersten beiden Felder ausfüllen. Bis dahin zählt der leere Wert als 0.";
  }
  if (x.fundStart < 60 || x.fundStart > 72) return "Der Beginn muss zwischen 60 und 72 liegen.";
  return null;
}

function withExtra(p: Person, x: Extra, stopAge: number, epKnown: boolean): Person {
  return {
    ...p,
    // Mit Versorgungswerk bringt das Gehalt keine Entgeltpunkte. Es zählen nur eigene Punkte von früher.
    ...(x.fundOn
      ? {
          salary: 0,
          salaryAfter: null,
          ep: epKnown ? p.ep : 0,
          fund: {
            earned: x.fundEarned ?? 0,
            perYear: fundGrowth(x) ?? 0,
            start: Math.min(72, Math.max(60, Math.round(x.fundStart || 67))),
            deduction: x.fundDeduction,
          },
        }
      : { fund: null }),
    pause:
      x.pauseOn && !pauseIssue(x, p.age, stopAge)
        ? { from: x.from!, to: x.to!, salary: x.fundOn ? 0 : x.salary!, rate: x.rate!, fundGain: x.fundGain ?? 0 }
        : null,
    children: x.childrenOn ? whole(x.children ?? 0, 12) : 0,
  };
}

export function toInputs(s: State): Inputs {
  const age = whole(s.p1.age, 120);
  const years = whole(s.retireAge - age, 80);
  const age2 = whole(s.p2.age, 120);
  return {
    partner: s.partner,
    wish: s.wish,
    otherIncome: s.otherIncome,
    ter: s.ter,
    deductions: s.deductions,
    kest: s.kest,
    teilfreistellung: s.teilfreistellung,
    kirchensteuer: s.kirchensteuer,
    taxMode: s.taxMode,
    mcSdAcc: s.mcSdAcc,
    mcSdWd: s.mcSdWd,
    p1: withExtra({ ...s.p1, age }, s.x1, age + years, s.edited.includes("p1.ep")),
    p2: withExtra({ ...s.p2, age: age2 }, s.x2, age2 + years, s.edited.includes("p2.ep")),
    inherit: s.inheritOn
      ? inheritEntries(s).flatMap((x) => (x.year === null ? [] : [{ amount: x.amount!, year: x.year }]))
      : null,
    years,
    duration: whole(s.endAge - (age + years), 80),
    settings: settingsOf(s),
  };
}

/** Zweite Person ein- oder ausschalten. Beide Wunsch-Einkommen bleiben gemerkt. */
export function switchPartner(s: State, on: boolean): Partial<State> {
  if (on)
    return s.wishCouple
      ? { partner: true, wishSingle: s.wish, wish: s.wishCouple, wishPending: false }
      : { partner: true, wishSingle: s.wish, wishPending: true };
  return {
    partner: false,
    wishCouple: s.wishPending ? null : s.wish,
    wish: s.wishSingle ?? s.wish,
    wishSingle: null,
    wishPending: false,
  };
}

export const partnerName = (s: State) => s.name2.trim() || "Partner/in";

/** Meldung, solange die Eingaben keine sinnvolle Rechnung erlauben. */
export function problem(s: State): string | null {
  if (s.p1.age < 15 || s.p1.age > 100) return "Bitte dein Alter eintragen.";
  if (s.partner && (s.p2.age < 15 || s.p2.age > 100)) return `Bitte das Alter von ${partnerName(s)} eintragen.`;
  if (s.partner && s.wishPending) return "Wie viel braucht ihr zusammen im Monat? Bitte unten eintragen.";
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

/** Wer den Zuwachs schon von Hand eingetragen hatte, behält ihn. */
const loadExtra = (x: Partial<Extra> = {}): Extra => ({
  ...EMPTY,
  ...x,
  fundDirect: x.fundDirect ?? (x.fundPerYear != null && x.fundPrev == null),
});

/** Anzahl der Angaben, die noch Platzhalter oder leer sind. */
export function openCount(s: State): number {
  const known = (k: string) => s.edited.includes(k) && !(k === "p1.wish" && s.partner && s.wishPending);
  const person = (keys: string[], x: Extra) => {
    let n = keys.filter((k) => !known(k) && !(x.fundOn && /\.(salary|ep)$/.test(k))).length;
    const empty = (...v: (number | null)[]) => v.filter((q) => q === null).length;
    if (x.fundOn) n += empty(x.fundEarned, x.fundDirect ? x.fundPerYear : x.fundPrev);
    if (x.pauseOn) n += empty(x.from, x.to, x.fundOn ? x.fundGain : x.salary, x.rate);
    if (x.childrenOn) n += empty(x.children);
    return n;
  };
  return (
    person(CORE, s.x1) +
    (s.partner ? person(CORE2, s.x2) : 0) +
    (s.inheritOn
      ? inheritEntries(s).reduce(
          (a, x) => a + (x.missing ? [x.amount, x.age].filter((q) => q === null).length : 0),
          0,
        )
      : 0)
  );
}

export function load(): State {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const s = JSON.parse(raw);
      return {
        ...DEFAULT_STATE,
        ...s,
        p1: { ...d.p1, ...s.p1 },
        p2: { ...d.p2, ...s.p2 },
        x1: loadExtra(s.x1),
        x2: loadExtra(s.x2),
      };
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
