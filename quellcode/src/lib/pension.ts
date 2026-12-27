// Rechenkern: Renten, Bedarf, Ansparen und Entnehmen im mittleren Verlauf.
// Reine Funktionen ohne Seiteneffekte. Gerechnet wird Jahr für Jahr, Ergebnisse in heutiger Kaufkraft.
import {
  ALLOWANCE,
  EARLIEST_AGE,
  FUND_RATE,
  MIN_INSURED,
  REGULAR_AGE,
  TAX,
  TAX_CHURCH,
  fundPercent,
  type Official,
} from "./official";
import type { Market } from "./market";

/** Rentenart: gesetzlich, Versorgungswerk oder keine von beiden. */
export type Kind = "drv" | "fund" | "none";

/** Zeit mit weniger Einkommen. Alter dieser Person, "to" zählt nicht mehr mit. */
export type Pause = { from: number; to: number; salary: number; rate: number };

export type Person = {
  age: number;
  /** Bruttojahresgehalt. */
  salary: number;
  kind: Kind;
  /** Entgeltpunkte bisher. Mit Versorgungswerk: Punkte aus der Zeit davor. */
  points: number;
  /** Versicherungsjahre bis heute. null = geschätzt ab dem 17. Geburtstag. */
  insured: number | null;
  /** Kinder, deren Erziehungszeit noch nicht in den Entgeltpunkten steckt. */
  children: number;
  /**
   * Versorgungswerk, brutto im Monat: bisher erreicht, Zuwachs je Arbeitsjahr (null = aus dem Gehalt
   * geschätzt), Beginn (Alter) und Abzüge in Prozent.
   */
  fund: { earned: number; perYear: number | null; start: number; deduction: number };
  capital: number;
  /** Sparrate im Monat und ihre jährliche Erhöhung in Prozent. */
  rate: number;
  growth: number;
  pause: Pause | null;
};

/** Erbe nach Steuern in heutiger Kaufkraft. "year" = volle Jahre ab heute. */
export type Gift = { amount: number; year: number };

export type Inputs = {
  /** Eine oder zwei Personen. Person 1 gibt das Alter auf der Zeitachse vor. */
  persons: Person[];
  /** Jahre bis zum Ruhestand und Jahre im Ruhestand. */
  years: number;
  duration: number;
  /** Gewünschtes Monatsgeld für alle zusammen, nach Steuern. */
  wish: number;
  /** Ab einem Jahr (ab heute gezählt) ein anderer Bedarf, z. B. 0.8 = 80 %. */
  change: { year: number; factor: number } | null;
  /** Weitere Einkünfte im Monat ab dem ersten Ruhestandstag, nach Steuern. */
  other: number;
  /** Krankenversicherung, bis die Rente beginnt. null = nicht einrechnen, amount null = geschätzt. */
  health: { amount: number | null } | null;
  gifts: Gift[];
  /** Fondskosten im Jahr in Prozent. */
  ter: number;
  /** Abzüge von der gesetzlichen Rente in Prozent (Kranken-, Pflegeversicherung, Steuern). */
  deduction: number;
  church: boolean;
  market: Market;
  official: Official;
};

/** Abweichung vom Plan: Das Sparen endet nach stopYear vollen Jahren. */
export type Options = { stopYear?: number };

export const taxRate = (i: Inputs) => (i.church ? TAX_CHURCH : TAX);

// --- Sparen ------------------------------------------------------------------

export const inPause = (p: Person, y: number) => !!p.pause && p.age + y >= p.pause.from && p.age + y < p.pause.to;

/** Sparrate einer Person im Jahr y ab heute. */
export const rateInYear = (p: Person, y: number) =>
  inPause(p, y) ? p.pause!.rate : p.rate * Math.pow(1 + p.growth / 100, y);

/** Einzahlung aller Personen je Monat im Jahr y. */
export function payIn(i: Inputs, y: number, o: Options = {}): number {
  if (o.stopYear !== undefined && y >= o.stopYear) return 0;
  return i.persons.reduce((a, p) => a + rateInYear(p, y), 0);
}

export const totalRate = (persons: { rate: number }[]) => persons.reduce((a, p) => a + p.rate, 0);

/** Sparraten so ändern, dass zusammen "total" herauskommt. Die Aufteilung bleibt gleich. */
export function splitRate(persons: { rate: number }[], total: number): number[] {
  const now = totalRate(persons);
  return persons.map((p, n) => (now > 0 ? (p.rate * total) / now : n === 0 ? total : 0));
}

export const giftInYear = (i: Inputs, y: number) => i.gifts.reduce((a, g) => a + (g.year === y ? g.amount : 0), 0);

export const capitalToday = (i: Inputs) => i.persons.reduce((a, p) => a + p.capital, 0);

// --- Gesetzliche Rente ---------------------------------------------------------

/** Entgeltpunkte im Jahr, gedeckelt durch die Beitragsbemessungsgrenze. */
export const pointsPerYear = (salary: number, o: Official) => Math.min(Math.max(0, salary), o.bbg) / o.durchschnittsentgelt;

const salaryInYear = (p: Person, y: number) => (inPause(p, y) ? p.pause!.salary : p.salary);

/**
 * Punkte für Kindererziehung: 1 Punkt je Jahr, 3 Jahre je Kind, zusammen mit dem eigenen Verdienst höchstens
 * bis zur Beitragsbemessungsgrenze (§ 70 Abs. 2 SGB VI). In einer Zeit mit weniger Einkommen zuerst dort.
 * Gehalt mit Versorgungswerk zählt nicht als eigener Verdienst in der gesetzlichen Rente.
 */
export function childPoints(p: Person, o: Official): number {
  const years = 3 * Math.max(0, p.children);
  if (!years) return 0;
  const own = (salary: number) => (p.kind === "drv" ? pointsPerYear(salary, o) : 0);
  const room = (salary: number) => Math.min(1, Math.max(0, o.bbg / o.durchschnittsentgelt - own(salary)));
  const low = p.pause ? Math.min(years, Math.max(0, p.pause.to - p.pause.from)) : 0;
  return low * room(p.pause?.salary ?? 0) + (years - low) * room(p.salary);
}

/** Geschätzte Versicherungsjahre: Ab dem 17. Geburtstag zählen auch Schule und Studium. */
export const insuredGuess = (age: number) => Math.max(0, age - 17);

/** Versicherungsjahre bis zum Ruhestand. Jahre ganz ohne Gehalt zählen nur mit Kindererziehung. */
export function insuredAtRetirement(p: Person, years: number): number {
  let sum = p.insured ?? insuredGuess(p.age);
  for (let y = 0; y < years; y++) if (!(inPause(p, y) && p.pause!.salary <= 0 && !p.children)) sum++;
  return sum;
}

// --- Versorgungswerk -----------------------------------------------------------

/** Zuwachs der Monatsrente aus einem Beitragsjahr, geschätzt aus dem Gehalt. */
export const fundEstimate = (salary: number, age: number, o: Official) =>
  (Math.min(Math.max(0, salary), o.bbg) * FUND_RATE * fundPercent(age)) / 100 / 12;

/** Zuwachs der Monatsrente im Jahr y ab heute. Bei weniger Gehalt sinkt er im gleichen Verhältnis. */
export function fundGain(p: Person, y: number, o: Official): number {
  const salary = salaryInYear(p, y);
  if (p.fund.perYear === null) return fundEstimate(salary, p.age + y, o);
  if (!inPause(p, y)) return p.fund.perYear;
  const usual = Math.min(p.salary, o.bbg);
  return usual > 0 ? (p.fund.perYear * Math.min(salary, o.bbg)) / usual : 0;
}

// --- Renten --------------------------------------------------------------------

export type Pension = {
  /** Index der Person. */
  who: number;
  source: "drv" | "fund";
  startAge: number;
  /** Beginn in Jahren ab heute. */
  startYear: number;
  points: number;
  /** Zu- oder Abschlag für späteren oder früheren Beginn, 1 = keiner. */
  factor: number;
  /** Monatsrente zu Beginn in heutiger Kaufkraft, vor und nach Abzügen. */
  gross: number;
  net: number;
  /** Entwicklung der Kaufkraft je Jahr, 1 = bleibt gleich. */
  trend: number;
};

function statePension(p: Person, who: number, i: Inputs): Pension {
  const o = i.official;
  const early = p.kind === "drv" && insuredAtRetirement(p, i.years) >= MIN_INSURED;
  const startAge = Math.max(p.age + i.years, early ? EARLIEST_AGE : REGULAR_AGE);
  let points = p.points + childPoints(p, o);
  if (p.kind === "drv") for (let y = 0; y < i.years; y++) points += pointsPerYear(salaryInYear(p, y), o);
  // Früher: 0,3 % Abschlag je Monat. Später: 0,5 % Zuschlag, aber nur für die Zeit ab heute. Wer schon
  // über 67 ist, bezieht die Rente vermutlich längst.
  const early12 = Math.max(0, REGULAR_AGE - startAge) * 12;
  const late12 = Math.max(0, startAge - Math.max(REGULAR_AGE, p.age)) * 12;
  const factor = 1 - 0.003 * Math.min(early12, 48) + 0.005 * late12;
  const gross = points * factor * o.rentenwert * (1 - i.market.cut / 100);
  return {
    who,
    source: "drv",
    startAge,
    startYear: startAge - p.age,
    points,
    factor,
    gross,
    net: gross * (1 - i.deduction / 100),
    trend: 1,
  };
}

/** Das Versorgungswerk erhöht um einen festen Satz. Steigen die Preise stärker, sinkt die Kaufkraft. */
function fundPension(p: Person, who: number, i: Inputs): Pension {
  const startAge = Math.max(p.fund.start, p.age + i.years);
  const startYear = startAge - p.age;
  const trend = (1 + i.market.fundGrowth / 100) / (1 + i.market.inflation / 100);
  let gross = p.fund.earned * Math.pow(trend, startYear);
  // Beiträge fließen übers Jahr verteilt, im Mittel zur Jahresmitte.
  for (let y = 0; y < i.years; y++) gross += fundGain(p, y, i.official) * Math.pow(trend, startYear - y - 0.5);
  return {
    who,
    source: "fund",
    startAge,
    startYear,
    points: 0,
    factor: 1,
    gross,
    net: gross * (1 - p.fund.deduction / 100),
    trend,
  };
}

/**
 * Anspruch auf die gesetzliche Rente gibt es ab 5 Beitragsjahren (§ 50 SGB VI). Wer dort nicht mehr einzahlt
 * und keine alten Punkte hat, kommt nur mit mindestens zwei Kindern darauf (je 3 Jahre).
 */
export const hasClaim = (p: Person) => p.kind === "drv" || p.points > 0 || p.children * 3 >= 5;

/** Alle Renten des Haushalts. */
export function pensions(i: Inputs): Pension[] {
  return i.persons.flatMap((p, who) => {
    const list: Pension[] = [];
    if (p.kind === "fund") list.push(fundPension(p, who, i));
    if (hasClaim(p)) list.push(statePension(p, who, i));
    return list;
  });
}

const pensionInYear = (x: Pension, y: number) => (y >= x.startYear ? x.net * Math.pow(x.trend, y - x.startYear) : 0);

// --- Bedarf --------------------------------------------------------------------

export const wishInYear = (i: Inputs, y: number) => i.wish * (i.change && y >= i.change.year ? i.change.factor : 1);

/** Beitrag einer freiwillig versicherten Person im Monat, abhängig von ihren Einnahmen. */
export function healthFee(income: number, i: Inputs): number {
  const o = i.official;
  const rate = i.persons.some((p) => p.children > 0) ? o.kvParent : o.kvChildless;
  return (Math.min(o.kvMax, Math.max(o.kvMin, income)) * rate) / 100;
}

/**
 * Wer zahlt im Jahr y selbst für die Krankenversicherung? Alle im Ruhestand, deren Hauptrente noch nicht
 * begonnen hat. Danach steckt der Beitrag in den Abzügen von der Rente.
 */
export const selfInsured = (i: Inputs, list: Pension[], y: number) =>
  i.persons.filter((p, who) => {
    const main = list.find((x) => x.who === who && x.source === p.kind);
    return !main || y < main.startYear;
  }).length;

// --- Der Plan im mittleren Verlauf ---------------------------------------------

export type PlanYear = {
  /** Alter von Person 1 zu Beginn des Jahres. */
  age: number;
  /** Alles je Monat in heutiger Kaufkraft. */
  wish: number;
  health: number;
  pensions: number[];
  other: number;
  need: number;
};

export type Plan = {
  pensions: Pension[];
  /** Kapital zum Ruhestand nach der Steuer aufs Umschichten, heutige Kaufkraft. */
  capital: number;
  /** Steuer beim Umschichten von Aktien in Sicheres, heutige Kaufkraft. */
  shiftTax: number;
  /** Alle Steuern auf Kursgewinne im Ruhestand, heutige Kaufkraft. */
  laterTax: number;
  years: PlanYear[];
  /** Vermögen zu Beginn jedes Jahres von heute bis zum Schluss, heutige Kaufkraft. */
  path: number[];
  /** Alter von Person 1, wenn das Geld weg ist. null = es reicht. */
  emptyAge: number | null;
};

/** Endwert von zwölf Monatsraten zu 1 €, wenn das Geld im Jahr um den Faktor v wächst. */
export const twelve = (v: number) => {
  const m = Math.pow(v, 1 / 12) - 1;
  return Math.abs(m) < 1e-12 ? 12 : (v - 1) / m;
};

export function plan(i: Inputs, o: Options = {}): Plan {
  const { before, after, shift } = i.market;
  const infl = 1 + i.market.inflation / 100;
  const count = i.persons.length;
  const rate = taxRate(i);
  const list = pensions(i);

  // Ansparen: in Euro des jeweiligen Jahres. "paid" ist der Teil, auf den keine Steuer mehr anfällt:
  // alles Eingezahlte und jedes Jahr so viel Gewinn, wie der Freibetrag abdeckt.
  let cap = capitalToday(i);
  let paid = cap;
  const path = [cap];
  const grow = 1 + (before.ret - i.ter) / 100;
  const sum12 = twelve(grow);
  const freeGain = (ALLOWANCE * count) / before.taxable;
  for (let y = 0; y < i.years; y++) {
    const gift = giftInYear(i, y) * Math.pow(infl, y);
    const pay = payIn(i, y, o);
    cap = (cap + gift) * grow + pay * sum12;
    paid += gift + pay * 12;
    paid += Math.min(freeGain, Math.max(0, cap - paid));
    path.push(cap / Math.pow(infl, y + 1));
  }

  // Zum Ruhestand wird der Aktienanteil gesenkt. Auf die Gewinne im verkauften Teil fällt Steuer an.
  const shiftTaxThen = shift * Math.max(0, cap - paid) * before.taxable * rate;
  paid = paid * (1 - shift) + shift * cap - shiftTaxThen;
  cap -= shiftTaxThen;
  const today = Math.pow(infl, i.years);
  cap /= today;
  paid /= today;
  path[i.years] = cap;
  const capital = cap;

  // Entnehmen: ab hier alles in heutiger Kaufkraft.
  const v = (1 + (after.ret - i.ter) / 100) / infl;
  const half = Math.sqrt(v);
  const h = twelve(v);
  const years: PlanYear[] = [];
  let emptyAge: number | null = null;
  let laterTax = 0;
  for (let k = 0; k < i.duration; k++) {
    const y = i.years + k;
    const age = i.persons[0]!.age + y;
    const wish = wishInYear(i, y);
    const own = list.map((x) => pensionInYear(x, y));
    const income = own.reduce((a, b) => a + b, 0) + i.other;
    const gift = giftInYear(i, y);
    if (gift > 0) {
      cap = Math.max(0, cap) + gift;
      paid = Math.max(0, paid) + gift;
    }

    // Verkauft wird übers Jahr verteilt, der Gewinnanteil gilt zur Jahresmitte.
    const middle = Math.max(0, cap) * half;
    const share = middle > 0 ? Math.max(0, 1 - paid / (middle * Math.sqrt(infl))) : 0;
    const open = i.health ? selfInsured(i, list, y) : 0;
    let health = 0;
    if (open > 0) {
      if (i.health!.amount !== null) health = open * i.health!.amount;
      // Der Beitrag hängt am verkauften Gewinn und der Verkauf am Beitrag: ein paar Runden genügen.
      else
        for (let r = 0; r < 6; r++) {
          const sold = Math.max(0, wish + health - income);
          health = open * healthFee((sold * share * after.taxable + i.other) / count, i);
        }
    }
    const need = Math.max(0, wish + health - income);
    years.push({ age, wish, health, pensions: own, other: i.other, need });

    const free = (ALLOWANCE * count) / Math.pow(infl, y);
    const tax = Math.max(0, need * 12 * share * after.taxable - free) * rate;
    const before12 = cap;
    cap = cap * v - need * h - tax * half;
    paid = middle > 0 ? (paid * Math.max(0, 1 - (need * 12 + tax) / middle)) / infl : 0;
    if (cap < 0) {
      if (emptyAge === null) emptyAge = age + monthsLeft(before12, v, need + tax / 12) / 12;
      cap = 0;
      paid = 0;
    } else laterTax += tax;
    path.push(cap);
  }
  return { pensions: list, capital, shiftTax: shiftTaxThen / today, laterTax, years, path, emptyAge };
}

/** Volle Monate, bis ein Kapital bei monatlicher Entnahme aufgebraucht ist (höchstens 12). */
function monthsLeft(cap: number, v: number, out: number): number {
  const m = Math.pow(v, 1 / 12);
  let c = cap;
  for (let k = 0; k < 12; k++) {
    c = c * m - out;
    if (c < 0) return k;
  }
  return 12;
}

/** Bis zu welchem Alter von Person 1 reicht das Geld im mittleren Verlauf? */
export const lastsUntil = (i: Inputs, p: Plan) => p.emptyAge ?? i.persons[0]!.age + i.years + i.duration;
