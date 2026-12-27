// Übersetzt Rechenergebnisse in Sprache. Eine Stelle für Urteil, Karten und Leiste.
import { MIN_INSURED, SCENARIOS, activePersons, insuredAtRetirement, pensionFor, type Inputs, type Result, type Scenario } from "./pension";
import { TARGET, yearlyNeeds, type Coast } from "./sim";
import { eur, nf } from "./format";

export type Tone = "bad" | "mid" | "good";
export const pct = (success: number) => Math.round(success);

export function level(success: number): { word: string; tone: Tone } {
  const s = pct(success);
  if (s < 60) return { word: "Riskant", tone: "bad" };
  if (s < TARGET) return { word: "Knapp", tone: "mid" };
  if (s <= 95) return { word: "Solide", tone: "good" };
  return { word: "Sehr sicher", tone: "good" };
}

/**
 * Das Urteil. Ist ein Erbe eingerechnet, zählt es voll mit; "withoutGift" ist dann die
 * Sicherheit ohne Erbe und bestimmt nur, ob "auch ohne Erbe" dabeisteht.
 * Die Überschrift sagt immer, bis zu welchem Alter das Geld reicht.
 */
export function verdict(
  r: Result,
  success: number,
  inputs: Inputs,
  withoutGift: number | null = null,
): { title: string; text: string; tone: Tone } {
  const { tone } = level(success);
  const gift = withoutGift !== null;
  const end = inputs.p1.age + inputs.years + inputs.duration;
  const reaches = gift ? "Reicht mit Erbe" : "Reicht";
  if (yearlyNeeds(inputs, r.scenario).every((x) => x <= 0))
    return {
      title: `Reicht bis ${end}`,
      text: "Rente und weitere Einkünfte decken das Wunsch-Einkommen von Anfang an.",
      tone: "good",
    };
  if (tone === "good") {
    const alone = gift && level(withoutGift).tone === "good";
    return {
      title: alone ? `Reicht bis ${end}, auch ohne Erbe` : `${reaches} bis ${end}`,
      text: "Auch in vielen schwachen Börsenjahren.",
      tone,
    };
  }
  if (tone === "mid")
    return {
      title: `${reaches} meistens bis ${end}`,
      text: "In schwachen Börsenjahren wird es eng.",
      tone,
    };
  if (r.coverage >= 100 - 1e-9)
    return {
      title: `${reaches} im Schnitt bis ${end}`,
      text: "Mit schwachen Börsenjahren ist das Geld aber oft früher weg.",
      tone,
    };
  const until = Math.floor(r.moneyLastsAge);
  const missing = end - until;
  return {
    title: missing > 0 ? `${reaches} bis ${until}` : `${reaches} fast bis ${end}`,
    text:
      missing > 0
        ? `Ziel ist ${end}. Im Schnitt ${missing === 1 ? "fehlt 1 Jahr" : `fehlen ${missing} Jahre`}.`
        : "Im Schnitt fehlt nur noch ganz wenig.",
    tone,
  };
}

/** Reicht das Geld auch ohne weiteres Sparen? Überschrift und Erklärung dazu. */
export function coastVerdict(c: Coast, inputs: Inputs): { title: string; text: string; tone: Tone } {
  const we = inputs.partner;
  const end = inputs.p1.age + inputs.years;
  if (c.stopYear === 0)
    return {
      title: "Ab sofort",
      text: `${we ? "Ihr müsst" : "Du musst"} nichts mehr zurücklegen. Der Plan bleibt trotzdem solide.`,
      tone: "good",
    };
  if (c.stopYear !== null && c.stopYear < inputs.years)
    return {
      title: `Ab ${c.stopAge}`,
      text: `Bis dahin ${we ? "spart ihr" : "sparst du"} weiter. Danach wächst das Geld allein, und der Plan bleibt solide.`,
      tone: "good",
    };
  if (c.stopYear !== null)
    return { title: `Erst mit ${end}`, text: `Solide ist der Plan nur, wenn ${we ? "ihr" : "du"} bis zum Ruhestand ${we ? "spart" : "sparst"}.`, tone: "mid" };
  return {
    title: "Noch nicht in Sicht",
    text: `Auch wenn ${we ? "ihr" : "du"} bis ${end} weiter ${we ? "spart" : "sparst"}, ist der Plan noch nicht solide.`,
    tone: "mid",
  };
}

/** "So lange sparen": bis zu welchem Alter noch Beiträge nötig sind. */
export function coastText(c: Coast, inputs: Inputs): string {
  if (c.stopYear === 0) return "Nicht mehr nötig";
  if (c.stopYear === null || c.stopYear >= inputs.years) return "Bis zum Ruhestand";
  return `Bis ${c.stopAge}`;
}

export type Phase = { from: number; to: number; gap: number };
/** Zeiträume mit gleichem Bedarf aus dem Ersparten, eigenes Alter. */
export function phases(inputs: Inputs, sc: Scenario): Phase[] {
  const start = inputs.p1.age + inputs.years;
  const out: Phase[] = [];
  yearlyNeeds(inputs, sc).forEach((gap, y) => {
    const last = out[out.length - 1];
    if (last && Math.abs(last.gap - gap) < 0.5) last.to = start + y + 1;
    else out.push({ from: start + y, to: start + y + 1, gap });
  });
  return out;
}

export function hints(inputs: Inputs, name2: string): string[] {
  const s = inputs.settings;
  const out: string[] = [];
  const persons = activePersons(inputs);
  persons.forEach((p, i) => {
    if (p.fund) {
      if (p.ep > 0 || p.children)
        out.push(
          `${i === 0 ? "Deine Punkte" : `Die Punkte von ${name2}`} aus der gesetzlichen Rente zählen nur mit mindestens 5 Beitragsjahren dort. Der Rechner nimmt an, dass sie zusammenkommen.`,
        );
      return;
    }
    if (p.age + inputs.years >= s.regelaltersgrenze) return;
    const n = Math.floor(insuredAtRetirement(p, inputs.years));
    const about = p.insuredYears == null ? "geschätzt " : "";
    const who = i === 0 ? "Du kommst" : `${name2} kommt`;
    const start = pensionFor(p, inputs, SCENARIOS[1]!);
    if (n < MIN_INSURED)
      out.push(
        `${who} auf ${about}${n} Versicherungsjahre. Für eine frühere Rente braucht es ${MIN_INSURED}. Deshalb beginnt sie hier erst mit ${start.startAge}, dafür ohne Abschlag.`,
      );
    else
      out.push(
        `${who} auf ${about}${n} Versicherungsjahre. Die Rente beginnt hier mit ${start.startAge}${start.zugangsfaktor < 1 ? ` und ${nf((1 - start.zugangsfaktor) * 100, 1)} % Abschlag` : ""}.`,
      );
  });
  if (persons.some((p) => p.salary > s.bbg))
    out.push(`Gehalt über ${eur(s.bbg)} bringt keine zusätzlichen Entgeltpunkte.`);
  return out;
}
