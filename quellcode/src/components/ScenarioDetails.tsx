import { useMemo } from "react";
import { computeScenario, type Inputs, type Scenario } from "@/lib/pension";
import { capitalNeededToday, coastAge, simulate } from "@/lib/sim";
import { coastText, level, pct, phases } from "@/lib/verdict";
import { eur, nf } from "@/lib/format";
import { Row } from "./ui";

export function ScenarioDetails({ inputs, sc }: { inputs: Inputs; sc: Scenario }) {
  const x = useMemo(() => {
    const success = simulate(inputs, sc).success;
    return {
      r: computeScenario(inputs, sc),
      success,
      coast: coastAge(inputs, sc),
      today: capitalNeededToday(inputs, sc),
      ph: phases(inputs, sc),
    };
  }, [inputs, sc]);
  const l = level(x.success);
  return (
    <>
      <p className="pb-2 text-sm text-muted-foreground">
        {nf(sc.ret)} % Rendite, {nf(sc.infl)} % Inflation, {nf(sc.wRet)} % Rendite im Ruhestand,{" "}
        {nf(sc.abschlag)} % Abschlag auf die Rente
      </p>
      <Row label="Sicherheit" value={`${pct(x.success)} von 100, ${l.word.toLowerCase()}`} tone={l.tone} info="In so vielen von 100 simulierten Börsenverläufen reicht das Geld bis zum geplanten Alter. Ab 85 gilt die Planung hier als solide." />
      <Row label="Geld reicht im Schnitt bis" value={x.r.depletedAge === null ? `über ${nf(x.r.moneyLastsAge)}` : nf(Math.floor(x.r.moneyLastsAge))} info="Dein Alter, bis zu dem das Geld bei gleichmäßiger Rendite reicht." />
      <Row label="Kapital zum Ruhestand" value={eur(x.r.acc.real)} info="Dein Erspartes zu Beginn des Ruhestands, nach Steuern und in heutiger Kaufkraft, bei gleichmäßiger Rendite." />
      <Row label="Nötiges Kapital" value={eur(x.r.needed)} info="So viel braucht es zu Beginn des Ruhestands, damit das Geld bei gleichmäßiger Rendite genau bis zum geplanten Alter reicht. Für eine solide Planung braucht es mehr." />
      <Row label="Deckungsgrad" value={`${nf(x.r.coverage)} %`} info="Kapital zum Ruhestand geteilt durch nötiges Kapital. 100 % heißt: Es reicht bei gleichmäßiger Rendite. Weil die Börse schwankt, ist das allein noch keine sichere Planung." />
      <Row label="Rente netto" value={`${eur(x.r.pensionNet)} / Monat`} info="Geschätzte Rente aller Personen, gesetzlich und aus dem Versorgungswerk, nach Krankenversicherung, Pflegeversicherung und Steuern, in heutiger Kaufkraft." />
      {x.ph.map((p) => (
        <Row
          key={p.from}
          label={x.ph.length > 1 ? `Lücke von ${p.from} bis ${p.to}` : "Rentenlücke"}
          value={`${eur(p.gap)} / Monat`}
          info="Wunsch-Einkommen minus Rente und weitere Einkünfte. Diesen Betrag muss dein Erspartes jeden Monat liefern."
        />
      ))}
      <Row label="So lange sparen" value={coastText(x.coast, inputs)} info="Bis zu diesem Alter von dir ist noch etwas zurückzulegen. Danach kann das Sparen enden, und die Planung bleibt trotzdem solide (mindestens 85 von 100). Entnommen wird erst ab dem Ruhestand." />
      <Row label="Heute nötiges Kapital" value={eur(x.today)} info="So viel müsste heute schon da sein, damit es ganz ohne weitere Einzahlungen solide reicht." />
      {x.coast.otherSalary && (
        <p className="pt-1 text-sm text-muted-foreground">Gerechnet mit dem eingetragenen Gehalt nach dem Sparen.</p>
      )}
    </>
  );
}
