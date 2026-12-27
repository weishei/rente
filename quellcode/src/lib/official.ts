// Amtliche Werte je Kalenderjahr. Zum Jahreswechsel schaltet die App von selbst um.
// Rente: BMAS und Deutsche Rentenversicherung, geprüft am 27.12.2026. Durchschnittsentgelte sind
// vorläufig, der Rentenwert ändert sich zum 1. Juli.
// Krankenversicherung: Beitrag freiwillig Versicherter ohne Job (§ 240 SGB V): 14,0 % ermäßigter Satz,
// 2,9 % durchschnittlicher Zusatzbeitrag (BMG, 30.10.2026) und Pflegeversicherung.
// Pflege 2027 nach dem Pflegeneuordnungsgesetz: von Bundestag (11.12.2026) und Bundesrat (18.12.2026)
// gebilligt, am 27.12.2026 aber noch nicht verkündet.

export type Official = {
  year: number;
  /** Monatsrente je Entgeltpunkt. */
  rentenwert: number;
  durchschnittsentgelt: number;
  /** Beitragsbemessungsgrenze der Rentenversicherung im Jahr. */
  bbg: number;
  /** Mindest- und Höchstbemessung der Krankenversicherung im Monat. */
  kvMin: number;
  kvMax: number;
  /** Beitragssatz Kranken- und Pflegeversicherung in Prozent. */
  kvParent: number;
  kvChildless: number;
};

const Y2026: Official = {
  year: 2026,
  rentenwert: 42.52,
  durchschnittsentgelt: 51944,
  bbg: 101400,
  kvMin: 1318.33,
  kvMax: 5812.5,
  kvParent: 14.0 + 2.9 + 3.6,
  kvChildless: 14.0 + 2.9 + 4.2,
};
const Y2027: Official = {
  year: 2027,
  rentenwert: 42.52,
  durchschnittsentgelt: 53452,
  bbg: 106200,
  kvMin: 1376.67,
  kvMax: 6375,
  kvParent: 14.0 + 2.9 + 3.6,
  kvChildless: 14.0 + 2.9 + 4.5,
};

export const official = (today = new Date()): Official =>
  today.getTime() >= new Date(2027, 0, 1).getTime() ? Y2027 : Y2026;

/** Sind die hinterlegten Werte überholt? */
export function outdated(today = new Date()): string | null {
  if (today.getTime() >= new Date(2028, 0, 1).getTime())
    return "Die amtlichen Werte stammen aus 2027. Bitte unter „Annahmen“ aktualisieren.";
  if (today.getTime() >= new Date(2027, 6, 1).getTime())
    return "Der Rentenwert ändert sich zum 1. Juli 2027. Bitte unter „Annahmen“ aktualisieren.";
  return null;
}

/** Rente ohne Abschlag für alle ab Jahrgang 1964 und frühester Beginn mit 35 Versicherungsjahren. */
export const REGULAR_AGE = 67;
export const EARLIEST_AGE = 63;
export const MIN_INSURED = 35;
/** Freibetrag für Kapitalerträge je Person und Jahr. */
export const ALLOWANCE = 1000;
/** Abgeltungsteuer mit Solidaritätszuschlag, dahinter zusätzlich mit 8 % Kirchensteuer. */
export const TAX = 0.26375;
export const TAX_CHURCH = 0.2782;

// So viel Prozent eines Beitrags werden im Versorgungswerk zu jährlicher Rente, je nach Alter bei der Einzahlung.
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
export const FUND_RATE = 0.186;
export function fundPercent(age: number): number {
  const a = Math.min(67, Math.max(20, Math.floor(age)));
  // Unter 27 fehlen einzelne Alter: Dann gilt der nächsthöhere bekannte, also vorsichtigere Wert.
  for (let k = a; k <= 67; k++) if (FUND_PERCENT[k] !== undefined) return FUND_PERCENT[k]!;
  return FUND_PERCENT[67]!;
}
