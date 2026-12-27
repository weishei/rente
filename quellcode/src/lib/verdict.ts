// Übersetzt Rechenergebnisse in Sprache. Eine Stelle für Urteil, Karten und Leiste.
import { activePersons, type Inputs, type Result, type Scenario } from "./pension";
import { TARGET, yearlyNeeds, type Coast } from "./sim";
import { eur } from "./format";

export type Tone = "bad" | "mid" | "good";
export const pct = (success: number) => Math.round(success);

export function level(success: number): { word: string; tone: Tone } {
  const s = pct(success);
  if (s < 60) return { word: "Riskant", tone: "bad" };
  if (s < TARGET) return { word: "Knapp", tone: "mid" };
  if (s <= 95) return { word: "Solide", tone: "good" };
  return { word: "Sehr sicher", tone: "good" };
}

export function verdict(r: Result, success: number, inputs: Inputs): { title: string; text: string; tone: Tone } {
  const { tone } = level(success);
  const mine = inputs.partner ? "Euer Geld" : "Dein Geld";
  const end = inputs.p1.age + inputs.years + inputs.duration;
  const enough = r.coverage >= 100 - 1e-9;
  if (r.needed <= 0)
    return {
      title: "Ja, es reicht",
      text: "Rente und weitere Einkünfte decken das Wunsch-Einkommen von Anfang an.",
      tone: "good",
    };
  if (tone === "good")
    return { title: "Ja, es reicht", text: `${mine} hält auch bei vielen schwachen Börsenjahren bis ${end}.`, tone };
  if (tone === "mid")
    return { title: "Es wird knapp", text: `Im Schnitt reicht es bis ${end}. In schwachen Börsenjahren wird es eng.`, tone };
  if (enough)
    return { title: "Reicht nur im Schnitt", text: `Läuft die Börse gleichmäßig, reicht es bis ${end}. Schwankt sie, oft nicht.`, tone };
  return {
    title: "Reicht noch nicht",
    text: `Im Schnitt ist ${inputs.partner ? "euer" : "dein"} Geld mit ${Math.floor(r.moneyLastsAge)} aufgebraucht. Geplant ist bis ${end}.`,
    tone,
  };
}

/** Urteil mit Erbe. "Ohne Erbe" steht immer zuerst, grün wird es nur, wenn es auch ohne reicht. */
export function verdictBoth(
  without: { r: Result; success: number },
  withIt: { r: Result; success: number },
  inputs: Inputs,
): { title: string; text: string; tone: Tone } {
  const a = level(without.success).tone;
  const b = level(withIt.success).tone;
  const end = inputs.p1.age + inputs.years + inputs.duration;
  if (without.r.needed <= 0) return verdict(without.r, without.success, inputs);
  if (a === "good")
    return { title: "Ja, es reicht, auch ohne Erbe", text: "Das Erbe wäre ein zusätzliches Polster.", tone: "good" };
  const until = (r: Result) => (r.depletedAge === null ? end : Math.floor(r.moneyLastsAge));
  const compare =
    until(without.r) === until(withIt.r)
      ? `Im Schnitt reicht das Geld nur bis ${until(without.r)}, mit oder ohne Erbe.`
      : `Im Schnitt reicht das Geld ohne Erbe bis ${until(without.r)}, mit Erbe bis ${until(withIt.r)}.`;
  const same = without.r.depletedAge === null && withIt.r.depletedAge === null;
  if (b === "good")
    return a === "mid"
      ? { title: "Ohne Erbe knapp, mit Erbe solide", text: "Ohne Erbe machen schwache Börsenjahre es eng.", tone: "mid" }
      : { title: "Reicht nur mit Erbe", text: same ? "Ohne Erbe reicht es nur, wenn die Börse gleichmäßig läuft." : compare, tone: "mid" };
  if (a === "mid")
    return { title: "Es wird knapp, auch mit Erbe", text: "Im Schnitt reicht es, aber schwache Börsenjahre machen es eng.", tone: "mid" };
  if (b === "mid")
    return { title: "Auch mit Erbe nur knapp", text: same ? "Ohne Erbe reicht es nur, wenn die Börse gleichmäßig läuft." : compare, tone: "bad" };
  return { title: "Reicht auch mit Erbe nicht", text: same ? "Im Schnitt reicht es, aber zu viele Börsenverläufe gehen schief." : compare, tone: "bad" };
}

/** Kurzform für die Spalten "ohne Erbe" und "mit Erbe". */
export function coastShort(c: Coast): string {
  if (c.stopYear === null) return "noch nicht";
  if (c.stopYear === 0) return "sofort";
  return `ab ${c.stopAge}`;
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
  if (persons.some((p) => p.age + inputs.years < s.regelaltersgrenze))
    out.push(
      `Rente vor ${s.regelaltersgrenze} gibt es frühestens ab ${s.fruehesterRentenbeginn} und nur mit 35 Versicherungsjahren. Der Rechner nimmt an, dass sie erfüllt sind.`,
    );
  if (persons.some((p) => p.salary > s.bbg))
    out.push(`Gehalt über ${eur(s.bbg)} bringt keine zusätzlichen Entgeltpunkte.`);
  return out;
}
