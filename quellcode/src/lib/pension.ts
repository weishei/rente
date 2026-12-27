// Rechenkern für den Altersvorsorge-Rechner. Reine Funktionen, keine Seiteneffekte.

export type Person = {
  age: number;
  salary: number;
  ep: number;
  capital: number;
  gain: number;
  rate: number;
  growth: number;
  /** Bruttojahresgehalt, sobald nicht mehr gespart wird. null = Gehalt bleibt gleich. */
  salaryAfter?: number | null;
  /** Zeit mit weniger Einkommen, Alter dieser Person, "to" zählt nicht mehr mit. */
  pause?: { from: number; to: number; salary: number; rate: number; fundSalary?: number } | null;
  /**
   * Versorgungswerk statt gesetzlicher Rente. Beträge brutto im Monat, heutige Kaufkraft:
   * bisher erreicht, Zuwachs je weiterem Arbeitsjahr (null = aus dem Gehalt geschätzt),
   * Beginn (Alter), eigener Abzug in Prozent, Bruttojahresgehalt.
   */
  fund?: { earned: number; perYear: number | null; start: number; deduction: number; salary: number } | null;
  /** Kinder, deren Erziehungszeit noch nicht in den Entgeltpunkten steckt. */
  children?: number;
  /** Versicherungsjahre bis heute. null/fehlt = geschätzt ab dem 17. Geburtstag. */
  insuredYears?: number | null;
  /** Künftige Punkte fest vorgeben (nur intern für "Sparen beenden"). */
  futurePoints?: number;
};

/** Erbe nach Steuern in heutiger Kaufkraft, "year" = volle Jahre ab heute. */
export type Inheritance = { amount: number; year: number };

export type Settings = {
  rentenwert: number;
  durchschnittsentgelt: number;
  /** Beitragsbemessungsgrenze Rente pro Jahr. */
  bbg: number;
  regelaltersgrenze: number;
  fruehesterRentenbeginn: number;
  sparerpauschbetrag: number;
};

export type Inputs = {
  p1: Person;
  p2: Person;
  partner: boolean;
  years: number;
  duration: number;
  wish: number;
  otherIncome: number;
  ter: number;
  deductions: number;
  kest: boolean;
  teilfreistellung: boolean;
  kirchensteuer: boolean;
  taxMode: "A" | "B";
  mcSdAcc: number;
  mcSdWd: number;
  settings: Settings;
  /** Ein Eintrag je Erbe. Leer oder null = kein Erbe. */
  inherit?: Inheritance[] | null;
};

export type Scenario = {
  key: "vorsichtig" | "realistisch" | "zuversichtlich";
  name: string;
  ret: number;
  infl: number;
  wRet: number;
  abschlag: number;
};

export const SCENARIOS: Scenario[] = [
  { key: "vorsichtig", name: "Vorsichtig", ret: 4, infl: 3, wRet: 2, abschlag: 20 },
  { key: "realistisch", name: "Realistisch", ret: 6, infl: 2, wRet: 3, abschlag: 10 },
  { key: "zuversichtlich", name: "Zuversichtlich", ret: 8, infl: 2, wRet: 4, abschlag: 0 },
];

// Amtliche Werte je Kalenderjahr. Quellen: BMAS/DRV, geprüft am 27.12.2026.
// Durchschnittsentgelte sind vorläufige Werte. Der Rentenwert ändert sich zum 1. Juli.
export function officialValues(today = new Date()) {
  const y2027 = today.getTime() >= new Date(2027, 0, 1).getTime();
  return y2027
    ? { year: 2027, durchschnittsentgelt: 53452, bbg: 106200, rentenwert: 42.52 }
    : { year: 2026, durchschnittsentgelt: 51944, bbg: 101400, rentenwert: 42.52 };
}

/** Sind die hinterlegten amtlichen Werte überholt? */
export function outdated(today = new Date()): string | null {
  if (today.getTime() >= new Date(2028, 0, 1).getTime())
    return "Die amtlichen Werte im Rechner stammen aus 2027. Bitte unter „Amtliche Werte“ aktualisieren.";
  if (today.getTime() >= new Date(2027, 6, 1).getTime())
    return "Der Rentenwert ändert sich zum 1. Juli 2027. Bitte unter „Amtliche Werte“ aktualisieren.";
  return null;
}

export const DEFAULT_SETTINGS: Settings = {
  rentenwert: officialValues().rentenwert,
  durchschnittsentgelt: officialValues().durchschnittsentgelt,
  bbg: officialValues().bbg,
  regelaltersgrenze: 67,
  fruehesterRentenbeginn: 63,
  sparerpauschbetrag: 1000,
};

export const DEFAULT_INPUTS: Inputs = {
  p1: { age: 35, salary: 65000, ep: 12, capital: 20000, gain: 0, rate: 400, growth: 1 },
  p2: { age: 33, salary: 45000, ep: 9, capital: 10000, gain: 0, rate: 200, growth: 1 },
  partner: false,
  years: 32,
  duration: 25,
  wish: 3000,
  otherIncome: 0,
  ter: 0.2,
  deductions: 18,
  kest: true,
  teilfreistellung: true,
  kirchensteuer: false,
  taxMode: "A",
  mcSdAcc: 15,
  mcSdWd: 6,
  settings: DEFAULT_SETTINGS,
};

export const taxRate = (kirche: boolean) => (kirche ? 0.2782 : 0.26375);

export const activePersons = (i: Inputs): Person[] => (i.partner ? [i.p1, i.p2] : [i.p1]);

/** Summe aller Erben im Jahr y ab heute (heutige Kaufkraft). */
export const giftInYear = (i: Inputs, y: number) =>
  (i.inherit ?? []).reduce((a, g) => a + (g.year === y ? g.amount : 0), 0);

export const inPause = (p: Person, y: number) =>
  !!p.pause && p.age + y >= p.pause.from && p.age + y < p.pause.to;

/** Monatliche Sparrate im Jahr y. Mehr sparen (extra) wirkt nur außerhalb der Zeit mit weniger Einkommen. */
export const rateInYear = (p: Person, y: number, extra = 0) =>
  inPause(p, y) ? p.pause!.rate : (p.rate + extra) * Math.pow(1 + p.growth / 100, y);

// --- 1) Ansparphase -------------------------------------------------------

export type Accumulation = {
  capital: number; // nominal, vor Steuer
  contributions: number;
  taxPaid: number;
  netCapital: number; // nominal, nach Steuer (Variante A)
  real: number; // heutige Kaufkraft
  realContributions: number;
  realGain: number;
  path: { month: number; value: number }[]; // real
};

export function accumulate(
  inputs: Inputs,
  sc: Scenario,
  opts: { extraRate?: number; annualReturns?: number[]; stopYear?: number } = {},
): Accumulation {
  const persons = activePersons(inputs);
  const months = Math.max(0, Math.round(inputs.years * 12));
  const fixedMonthly = Math.pow(1 + (sc.ret - inputs.ter) / 100, 1 / 12) - 1;

  let cap = persons.reduce((a, p) => a + p.capital, 0);
  let contrib = persons.reduce((a, p) => a + Math.max(0, p.capital - p.gain), 0);
  let sum = 0;
  const path: { month: number; value: number }[] = [];

  for (let m = 0; m < months; m++) {
    const yearIndex = Math.floor(m / 12);
    if (m % 12 === 0) {
      const stopped = opts.stopYear !== undefined && yearIndex >= opts.stopYear;
      sum = stopped
        ? 0
        : persons.reduce((a, p, i) => a + rateInYear(p, yearIndex, i === 0 ? (opts.extraRate ?? 0) : 0), 0);
      const gift = giftInYear(inputs, yearIndex);
      if (gift > 0) {
        const nominal = gift * Math.pow(1 + sc.infl / 100, yearIndex);
        cap += nominal;
        contrib += nominal;
      }
    }
    const mr = opts.annualReturns
      ? Math.pow(1 + ((opts.annualReturns[yearIndex] ?? 0) - inputs.ter) / 100, 1 / 12) - 1
      : fixedMonthly;
    cap = cap * (1 + mr) + sum;
    contrib += sum;
    path.push({ month: m + 1, value: cap / Math.pow(1 + sc.infl / 100, (m + 1) / 12) });
  }

  // 2) Steuer am Ende der Ansparphase (Variante A)
  let taxPaid = 0;
  if (inputs.kest && inputs.taxMode === "A") {
    const gain = cap - contrib;
    const allowance =
      inputs.settings.sparerpauschbetrag * Math.max(1, inputs.years) * persons.length;
    // Erst die Teilfreistellung (§ 20 InvStG), dann der Pauschbetrag (§ 20 Abs. 9 EStG).
    const base = Math.max(0, gain * (inputs.teilfreistellung ? 0.7 : 1) - allowance);
    taxPaid = base * taxRate(inputs.kirchensteuer);
  }
  const netCapital = cap - taxPaid;
  const deflator = Math.pow(1 + sc.infl / 100, inputs.years);
  const real = netCapital / deflator;
  const realContributions = Math.min(real, contrib / deflator);

  if (path.length) path[path.length - 1] = { month: months, value: real };

  return {
    capital: cap,
    contributions: contrib,
    taxPaid,
    netCapital,
    real,
    realContributions,
    realGain: Math.max(0, real - realContributions),
    path,
  };
}

// --- 4) Gesetzliche Rente -------------------------------------------------

export type Pension = {
  startAge: number;
  entgeltpunkte: number;
  zugangsfaktor: number;
  brutto: number;
  netto: number;
};

/** Entgeltpunkte pro Jahr, gedeckelt durch die Beitragsbemessungsgrenze. */
export const pointsPerYear = (salary: number, s: Settings) =>
  Math.min(salary, s.bbg) / s.durchschnittsentgelt;

/** Gehalt im Jahr y; ab Jahr "switchYear" gilt das Gehalt nach dem Sparen, falls eingetragen. */
const salaryInYear = (p: Person, y: number, switchYear: number) =>
  inPause(p, y) ? p.pause!.salary : y >= switchYear && p.salaryAfter != null ? p.salaryAfter : p.salary;

export function futurePoints(p: Person, years: number, s: Settings, switchYear = Infinity): number {
  let sum = 0;
  for (let y = 0; y < years; y++) sum += pointsPerYear(salaryInYear(p, y, switchYear), s);
  return sum;
}

/**
 * Punkte für Kindererziehung: 1 Punkt je Jahr, 3 Jahre je Kind, zusammen mit dem eigenen
 * Verdienst höchstens bis zur Beitragsbemessungsgrenze (§ 70 Abs. 2 SGB VI).
 * Gibt es eine Zeit mit weniger Einkommen, liegen die Erziehungsjahre zuerst darin.
 */
export function childPoints(p: Person, s: Settings): number {
  const years = 3 * Math.max(0, p.children ?? 0);
  if (!years) return 0;
  const room = (salary: number) =>
    Math.min(1, Math.max(0, s.bbg / s.durchschnittsentgelt - pointsPerYear(salary, s)));
  const low = p.pause ? Math.min(years, Math.max(0, p.pause.to - p.pause.from)) : 0;
  return low * room(p.pause?.salary ?? 0) + (years - low) * room(p.salary);
}

/** Für die Rente vor der Regelaltersgrenze nötig (§ 36, § 50 Abs. 4 SGB VI). */
export const MIN_INSURED = 35;
export const insuredToday = (p: Person) => p.insuredYears ?? Math.max(0, p.age - 17);

/**
 * Versicherungsjahre bis zum Ruhestand. Jahre ganz ohne Gehalt zählen nur mit,
 * wenn Kindererziehung angegeben ist.
 */
export function insuredAtRetirement(p: Person, years: number): number {
  let sum = insuredToday(p);
  for (let y = 0; y < years; y++)
    if (!(inPause(p, y) && p.pause!.salary <= 0 && !p.children)) sum++;
  return sum;
}

export function pensionFor(p: Person, inputs: Inputs, sc: Scenario): Pension {
  const s = inputs.settings;
  const rentenalter = p.age + inputs.years;
  const earliest =
    !p.fund && insuredAtRetirement(p, inputs.years) >= MIN_INSURED ? s.fruehesterRentenbeginn : s.regelaltersgrenze;
  const startAge = Math.max(rentenalter, earliest);
  const ep = p.ep + childPoints(p, s) + (p.fund ? 0 : (p.futurePoints ?? futurePoints(p, inputs.years, s)));
  const diffMonths = (startAge - s.regelaltersgrenze) * 12;
  let zf = 1;
  if (diffMonths < 0) zf = 1 - 0.003 * Math.min(Math.abs(diffMonths), 48);
  else if (diffMonths > 0) zf = 1 + 0.005 * diffMonths;
  const brutto = ep * zf * s.rentenwert * (1 - sc.abschlag / 100);
  const netto = brutto * (1 - inputs.deductions / 100);
  return { startAge, entgeltpunkte: ep, zugangsfaktor: zf, brutto, netto };
}

// So viel Prozent eines Beitrags werden zu jährlicher Rente, je nach Alter bei der Einzahlung.
// Quelle: Satzung der Bayerischen Rechtsanwalts- und Steuerberaterversorgung, § 32, Tabelle 1,
// Jahrgänge ab 1969, Rentenbemessungsfaktor 1,0000 (Stand 1.1.2026).
const FUND_PERCENT: Record<number, number> = {
  20: 13.5, 25: 12.0, 27: 11.5, 28: 11.2, 29: 11.0,
  30: 10.7, 31: 10.4, 32: 10.2, 33: 10.0, 34: 9.7, 35: 9.5, 36: 9.3, 37: 9.1, 38: 8.8, 39: 8.6,
  40: 8.4, 41: 8.2, 42: 8.1, 43: 7.9, 44: 7.7, 45: 7.5, 46: 7.3, 47: 7.2, 48: 7.0, 49: 6.8,
  50: 6.7, 51: 6.5, 52: 6.4, 53: 6.3, 54: 6.1, 55: 6.0, 56: 5.9, 57: 5.7, 58: 5.6, 59: 5.5,
  60: 5.4, 61: 5.3, 62: 5.3, 63: 5.2, 64: 5.1, 65: 5.0, 66: 4.9, 67: 4.8,
};
/** Beitragssatz wie in der gesetzlichen Rente, Arbeitgeberanteil inklusive. */
const FUND_RATE = 0.186;
export function fundPercent(age: number): number {
  const a = Math.min(67, Math.max(20, Math.floor(age)));
  // Unter 27 fehlen einzelne Alter: dann gilt der nächsthöhere bekannte, also vorsichtigere Wert.
  for (let k = a; k <= 67; k++) if (FUND_PERCENT[k] !== undefined) return FUND_PERCENT[k]!;
  return FUND_PERCENT[67]!;
}

/** Zuwachs der Monatsrente aus einem Jahr Beitrag, geschätzt aus dem Gehalt. */
export const fundEstimate = (salary: number, age: number, s: Settings) =>
  (Math.min(Math.max(0, salary), s.bbg) * FUND_RATE * fundPercent(age)) / 100 / 12;

/** Zuwachs der Monatsrente im Jahr y ab heute. Bei weniger Gehalt sinkt er im gleichen Verhältnis. */
export function fundGainInYear(p: Person, y: number, s: Settings): number {
  const f = p.fund!;
  const salary = inPause(p, y) ? (p.pause!.fundSalary ?? 0) : f.salary;
  if (f.perYear === null) return fundEstimate(salary, p.age + y, s);
  if (!inPause(p, y)) return f.perYear;
  const usual = Math.min(f.salary, s.bbg);
  return usual > 0 ? (f.perYear * Math.min(salary, s.bbg)) / usual : 0;
}

/** Rente aus dem Versorgungswerk. Der Abschlag des Szenarios gilt auch hier. */
export function fundPension(p: Person, inputs: Inputs, sc: Scenario): Pension {
  const f = p.fund!;
  let brutto = f.earned;
  for (let y = 0; y < inputs.years; y++) brutto += fundGainInYear(p, y, inputs.settings);
  brutto *= 1 - sc.abschlag / 100;
  return {
    startAge: Math.max(f.start, p.age + inputs.years),
    entgeltpunkte: 0,
    zugangsfaktor: 1,
    brutto,
    netto: brutto * (1 - f.deduction / 100),
  };
}

export function pensions(inputs: Inputs, sc: Scenario) {
  return activePersons(inputs).flatMap((p) => {
    const own = { person: p, ...pensionFor(p, inputs, sc) };
    return p.fund ? [own, { person: p, ...fundPension(p, inputs, sc) }] : [own];
  });
}

// --- 5) Entnahmephase -----------------------------------------------------

export type Withdrawal = {
  end: number;
  depletedMonth: number | null;
  depletedAge: number | null;
  path: { month: number; value: number }[];
};

export function withdraw(
  start: number,
  inputs: Inputs,
  sc: Scenario,
  opts: { annualReturns?: number[]; collectPath?: boolean } = {},
): Withdrawal {
  const months = Math.max(0, Math.round(inputs.duration * 12));
  const fixedReal = Math.pow((1 + sc.wRet / 100) / (1 + sc.infl / 100), 1 / 12) - 1;
  const list = pensions(inputs, sc);
  const persons = activePersons(inputs);
  const startAges = list.map((x) => x.startAge);
  const path: { month: number; value: number }[] = [];

  let cap = start;
  let depletedMonth: number | null = null;

  // Variante B: anteilige Besteuerung der Entnahmen
  const useB = inputs.kest && inputs.taxMode === "B";
  let contribLeft = 0;
  if (useB) contribLeft = Math.max(0, start * contributionShareCache);
  let allowanceLeft = inputs.settings.sparerpauschbetrag * persons.length;

  for (let m = 0; m < months; m++) {
    if (useB && m > 0 && m % 12 === 0)
      allowanceLeft = inputs.settings.sparerpauschbetrag * persons.length;
    const mr = opts.annualReturns
      ? Math.pow((1 + (opts.annualReturns[Math.floor(m / 12)] ?? 0) / 100) / (1 + sc.infl / 100), 1 / 12) -
        1
      : fixedReal;
    const gift = m % 12 === 0 ? giftInYear(inputs, inputs.years + m / 12) : 0;
    if (gift > 0) {
      // Aufgebraucht bleibt aufgebraucht, aber Schulden werden nicht verrechnet.
      cap = Math.max(0, cap) + gift;
      if (useB) contribLeft += gift;
    }
    let income = inputs.otherIncome;
    list.forEach((x, idx) => {
      const ageNow = x.person.age + inputs.years + m / 12;
      if (ageNow >= (startAges[idx] ?? 0) - 1e-9) income += x.netto;
    });
    const need = Math.max(0, inputs.wish - income);
    cap = cap * (1 + mr) - need;

    if (useB && need > 0 && cap > 0) {
      const total = cap + need;
      const gainShare = total > 0 ? Math.max(0, (total - contribLeft) / total) : 0;
      let taxable = need * gainShare * (inputs.teilfreistellung ? 0.7 : 1);
      const used = Math.min(allowanceLeft, taxable);
      allowanceLeft -= used;
      taxable -= used;
      const tax = taxable * taxRate(inputs.kirchensteuer);
      cap -= tax;
      contribLeft = Math.max(0, contribLeft - need * (1 - gainShare));
    }

    if (cap < 0 && depletedMonth === null) depletedMonth = m + 1;
    if (opts.collectPath !== false) path.push({ month: m + 1, value: Math.max(cap, 0) });
  }

  const depletedAge =
    depletedMonth === null ? null : inputs.p1.age + inputs.years + depletedMonth / 12;

  return { end: cap, depletedMonth, depletedAge, path };
}

// Anteil der Einzahlungen am Startkapital der Entnahmephase (für Variante B).
let contributionShareCache = 0;
export function setContributionShare(share: number) {
  contributionShareCache = Math.min(1, Math.max(0, share));
}

// --- 6)/7) Bisektionen ----------------------------------------------------

export function requiredCapital(inputs: Inputs, sc: Scenario): number {
  if (withdraw(0, inputs, sc, { collectPath: false }).depletedMonth === null) return 0;
  let lo = 0;
  let hi = 100000;
  for (let i = 0; i < 60 && withdraw(hi, inputs, sc, { collectPath: false }).depletedMonth !== null; i++) hi *= 2;
  for (let i = 0; i < 80; i++) {
    const mid = (lo + hi) / 2;
    if (withdraw(mid, inputs, sc, { collectPath: false }).depletedMonth !== null) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

export const MAX_EXTRA_RATE = 20000;

export function requiredExtraRate(inputs: Inputs, sc: Scenario, needed: number): number | null {
  if (accumulate(inputs, sc).real >= needed) return 0;
  if (inputs.years <= 0) return null;
  if (accumulate(inputs, sc, { extraRate: MAX_EXTRA_RATE }).real < needed) return null;
  let lo = 0;
  let hi = MAX_EXTRA_RATE;
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2;
    if (accumulate(inputs, sc, { extraRate: mid }).real < needed) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

// --- Gesamtergebnis je Szenario ------------------------------------------

export type Result = {
  scenario: Scenario;
  acc: Accumulation;
  pensionNet: number;
  gap: number;
  needed: number;
  coverage: number;
  extraRate: number | null;
  surplus: number;
  wd: Withdrawal;
  depletedAge: number | null;
  moneyLastsAge: number;
  pensionList: ReturnType<typeof pensions>;
};

export function computeScenario(inputs: Inputs, sc: Scenario): Result {
  const acc = accumulate(inputs, sc);
  setContributionShare(acc.real > 0 ? Math.min(1, acc.realContributions / acc.real) : 0);
  const list = pensions(inputs, sc);
  const pensionNet = list.reduce((a, x) => a + x.netto, 0);
  const gap = Math.max(0, inputs.wish - inputs.otherIncome - pensionNet);
  const needed = requiredCapital(inputs, sc);
  const coverage = needed <= 0 ? 100 : (acc.real / needed) * 100;
  const wd = withdraw(acc.real, inputs, sc);
  const extraRate = coverage >= 100 ? 0 : requiredExtraRate(inputs, sc, needed);
  return {
    scenario: sc,
    acc,
    pensionNet,
    gap,
    needed,
    coverage,
    extraRate,
    surplus: acc.real - needed,
    wd,
    depletedAge: wd.depletedAge,
    moneyLastsAge:
      wd.depletedAge ?? inputs.p1.age + inputs.years + Math.round(inputs.duration * 12) / 12,
    pensionList: list,
  };
}

export function computeAll(inputs: Inputs): Result[] {
  return SCENARIOS.map((sc) => computeScenario(inputs, sc));
}
