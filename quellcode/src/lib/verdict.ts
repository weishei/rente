// Übersetzt Rechenergebnisse in Sprache.
import { MIN_INSURED, REGULAR_AGE } from "./official";
import { capitalToday, insuredAtRetirement, lastsUntil, selfInsured, type Inputs, type Plan } from "./pension";
import { TARGET, type Lever, type Sim } from "./sim";
import { eur, nf } from "./format";

export type Tone = "bad" | "mid" | "good";
export const pct = (success: number) => Math.round(success);

export function level(success: number): { word: string; tone: Tone } {
  const s = pct(success);
  if (s < 60) return { word: "riskant", tone: "bad" };
  if (s < TARGET) return { word: "knapp", tone: "mid" };
  if (s <= 95) return { word: "solide", tone: "good" };
  return { word: "sehr sicher", tone: "good" };
}

/**
 * Das Urteil. Die Überschrift sagt immer, bis zu welchem Alter das Geld reicht. Ist ein Erbe eingerechnet,
 * steht das dabei; "without" ist die Sicherheit ohne Erbe.
 */
export function verdict(sim: Sim, i: Inputs, without: number | null): { title: string; text: string; tone: Tone } {
  const { tone } = level(sim.success);
  const end = i.persons[0]!.age + i.years + i.duration;
  const reaches = without === null ? "Reicht" : "Reicht mit Erbe";
  if (sim.plan.years.every((y) => y.need <= 0))
    return { title: `Reicht bis ${end}`, text: "Rente und weitere Einkünfte decken alles.", tone: "good" };
  if (tone === "good") {
    const alone = without !== null && level(without).tone === "good";
    return {
      title: alone ? `Reicht bis ${end}, auch ohne Erbe` : `${reaches} bis ${end}`,
      text: "Auch in schwachen Börsenjahren.",
      tone,
    };
  }
  if (tone === "mid") return { title: `${reaches} meistens bis ${end}`, text: "Bei schwacher Börse wird es eng.", tone };
  if (sim.plan.emptyAge === null)
    return { title: `${reaches} im Schnitt bis ${end}`, text: "Bei schwacher Börse ist es früher weg.", tone };
  const until = Math.floor(lastsUntil(i, sim.plan));
  const missing = end - until;
  if (missing <= 0) return { title: `${reaches} fast bis ${end}`, text: "Im Schnitt fehlt nur noch ganz wenig.", tone };
  return {
    title: `${reaches} nur bis ${until}`,
    text: `Ziel ist ${end}. Im Schnitt ${missing === 1 ? "fehlt 1 Jahr" : `fehlen ${missing} Jahre`}.`,
    tone,
  };
}

/** Ab wann muss niemand mehr etwas zurücklegen? */
export function coastWords(year: number | null, i: Inputs): { short: string; text: string; tone: Tone } {
  const we = i.persons.length > 1;
  const now = i.persons[0]!.age;
  const end = now + i.years;
  if (year === 0)
    return { short: "ab sofort", text: `${we ? "Ihr müsst" : "Du musst"} nichts mehr zurücklegen. Der Plan bleibt trotzdem solide.`, tone: "good" };
  if (year !== null && year < i.years)
    return {
      short: `ab ${now + year}`,
      text: `Bis dahin ${we ? "spart ihr" : "sparst du"} weiter. Danach wächst das Geld allein, und der Plan bleibt solide.`,
      tone: "good",
    };
  if (year !== null)
    return { short: `erst mit ${end}`, text: `Der Plan ist nur solide, wenn ${we ? "ihr" : "du"} bis zum Ruhestand ${we ? "spart" : "sparst"}.`, tone: "mid" };
  return {
    short: "noch nicht in Sicht",
    text: capitalToday(i) > 0 || i.years > 0 ? `Auch mit Sparen bis ${end} ist der Plan noch nicht solide.` : "Dafür fehlt noch Erspartes.",
    tone: "mid",
  };
}

export const leverText = (l: Lever) =>
  l.key === "work" ? `${l.step} Jahre später aufhören` : l.key === "spend" ? `${eur(l.step)} weniger brauchen` : `${eur(l.step)} mehr sparen`;

export type Phase = { from: number; to: number; wish: number; health: number; pensions: number[]; other: number; need: number };

/** Abschnitte im Ruhestand, in denen sich nichts Wesentliches ändert. Beträge zu Beginn des Abschnitts. */
export function phases(p: Plan, i: Inputs): Phase[] {
  const out: Phase[] = [];
  let last = "";
  p.years.forEach((y, k) => {
    const year = i.years + k;
    const key = [y.wish, i.health ? selfInsured(i, p.pensions, year) : 0, ...p.pensions.map((x) => year >= x.startYear)].join("|");
    if (key === last) out[out.length - 1]!.to = y.age + 1;
    else out.push({ from: y.age, to: y.age + 1, wish: y.wish, health: y.health, pensions: y.pensions, other: y.other, need: y.need });
    last = key;
  });
  return out;
}

/** Wann beginnt die Rente, und warum? Ein Satz je Person mit gesetzlicher Rente. */
export function pensionNotes(p: Plan, i: Inputs, names: string[]): string[] {
  return i.persons.flatMap((x, who) => {
    if (x.kind !== "drv" || x.age + i.years >= REGULAR_AGE) return [];
    const drv = p.pensions.find((q) => q.who === who && q.source === "drv");
    if (!drv) return [];
    const n = Math.floor(insuredAtRetirement(x, i.years));
    const about = x.insured === null ? "geschätzt " : "";
    const you = who === 0 ? "Du kommst" : `${names[who]} kommt`;
    if (n < MIN_INSURED)
      return [`${you} auf ${about}${n} Versicherungsjahre. Für die Rente ab 63 braucht es ${MIN_INSURED}, deshalb beginnt sie mit ${drv.startAge}, dafür ohne Abschlag.`];
    return [`${you} auf ${about}${n} Versicherungsjahre. Die Rente beginnt mit ${drv.startAge}${drv.factor < 1 ? ` und ${nf((1 - drv.factor) * 100, 1)} % Abschlag` : ""}.`];
  });
}
