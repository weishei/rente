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
 */
export function verdict(
  r: Result,
  success: number,
  inputs: Inputs,
  withoutGift: number | null = null,
): { title: string; text: string; tone: Tone } {
  const { tone } = level(success);
  const gift = withoutGift !== null;
  const mine = inputs.partner ? "Euer Geld" : "Dein Geld";
  const end = inputs.p1.age + inputs.years + inputs.duration;
  if (yearlyNeeds(inputs, r.scenario).every((x) => x <= 0))
    return {
      title: "Ja, es reicht",
      text: "Rente und weitere Einkünfte decken das Wunsch-Einkommen von Anfang an.",
      tone: "good",
    };
  if (tone === "good")
    return {
      title: !gift ? "Ja, es reicht" : level(withoutGift).tone === "good" ? "Ja, es reicht, auch ohne Erbe" : "Ja, es reicht mit Erbe",
      text: `${mine} hält auch bei vielen schwachen Börsenjahren bis ${end}.`,
      tone,
    };
  if (tone === "mid")
    return {
      title: gift ? "Auch mit Erbe knapp" : "Es wird knapp",
      text: `Im Schnitt reicht es bis ${end}. In schwachen Börsenjahren wird es eng.`,
      tone,
    };
  if (r.coverage >= 100 - 1e-9)
    return {
      title: gift ? "Auch mit Erbe nur im Schnitt" : "Reicht nur im Schnitt",
      text: `Läuft die Börse gleichmäßig, reicht es bis ${end}. Schwankt sie, oft nicht.`,
      tone,
    };
  return {
    title: gift ? "Reicht auch mit Erbe nicht" : "Reicht noch nicht",
    text: `Im Schnitt ist ${inputs.partner ? "euer" : "dein"} Geld mit ${Math.floor(r.moneyLastsAge)} aufgebraucht. Geplant ist bis ${end}.`,
    tone,
  };
}

export function coastText(c: Coast, inputs: Inputs, success: number): string {
  if (c.stopYear === null) return "Noch nicht möglich";
  if (c.stopYear === 0) return inputs.years === 0 ? "Schon im Ruhestand" : "Ab sofort möglich";
  if (c.stopYear >= inputs.years) return "Erst mit dem Ruhestand";
  void success;
  return `Ab ${c.stopAge} möglich`;
}

export type Phase = { from: number; to: number; gap: number };
/** Zeiträume mit gleichem Bedarf aus dem Ersparten, Alter von Person 1. */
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

export function hints(inputs: Inputs): string[] {
  const s = inputs.settings;
  const out: string[] = [];
  const persons = activePersons(inputs);
  persons.forEach((p, i) => {
    if (p.age + inputs.years >= s.regelaltersgrenze) return;
    const n = Math.floor(insuredAtRetirement(p, inputs.years));
    const about = p.insuredYears == null ? "geschätzt " : "";
    const who = i === 0 ? "Du kommst" : "Person 2 kommt";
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
