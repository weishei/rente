export const nf = (v: number, dec = 0) =>
  (Number.isFinite(v) ? v : 0).toLocaleString("de-DE", {
    minimumFractionDigits: dec,
    maximumFractionDigits: dec,
  });

export const eur = (v: number, dec = 0) => `${nf(v, dec)} €`;

/** "1.234,56" -> 1234.56 */
export function parseDe(s: string): number {
  // Ein Punkt mit ein oder zwei Ziffern dahinter ist ein Dezimaltrennzeichen ("42.52").
  const asDecimalDot = !s.includes(",") && /^-?\d+\.\d{1,2}$/.test(s.trim());
  const cleaned = asDecimalDot
    ? s.trim()
    : s.replace(/\./g, "").replace(",", ".").replace(/[^0-9.\-]/g, "");
  const n = Number.parseFloat(cleaned);
  return Number.isFinite(n) ? n : 0;
}

/** Formatiert eine Roheingabe deutsch, behält eine angefangene Dezimalstelle. */
export function formatDeInput(raw: string, maxDec = 2): string {
  let s = raw.replace(/[^0-9,]/g, "");
  const firstComma = s.indexOf(",");
  if (firstComma >= 0) {
    s = s.slice(0, firstComma + 1) + s.slice(firstComma + 1).replace(/,/g, "");
  }
  const parts = s.split(",");
  let int = parts[0] ?? "";
  const dec = parts[1];
  int = int.replace(/^0+(?=\d)/, "");
  const intFmt = int === "" ? "" : Number(int).toLocaleString("de-DE");
  if (dec === undefined) return intFmt;
  return `${intFmt === "" ? "0" : intFmt},${dec.slice(0, maxDec)}`;
}

/** Anzahl relevanter Zeichen (Ziffern/Komma) links vom Cursor. */
export function countSignificant(s: string, pos: number) {
  return (s.slice(0, pos).match(/[0-9,]/g) || []).length;
}

/** Cursorposition nach dem Formatieren so setzen, dass gleich viele Ziffern links stehen. */
export function cursorAfterFormat(formatted: string, significant: number) {
  let count = 0;
  for (let i = 0; i < formatted.length; i++) {
    if (/[0-9,]/.test(formatted[i] ?? "")) count++;
    if (count === significant) return i + 1;
  }
  return formatted.length;
}

/** 1.284.000 -> "1,28 Mio. €", kleinere Beträge auf Tausender gerundet. */
export function eurShort(v: number): string {
  if (Math.abs(v) >= 995000) return `${nf(v / 1e6, 2)} Mio. €`;
  return eur(Math.round(v / 1000) * 1000);
}
