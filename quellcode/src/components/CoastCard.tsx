import { useMemo } from "react";
import { SCENARIOS, activePersons, rateInYear, type Inputs } from "@/lib/pension";
import { capitalNeededToday, simulate, type Coast } from "@/lib/sim";
import { coastVerdict, level, pct } from "@/lib/verdict";
import { eur } from "@/lib/format";
import { InfoTip } from "./Info";
import { Card, toneText } from "./ui";

const REAL = SCENARIOS[1]!;

/** Ab wann wächst das Geld auch ohne neue Einzahlungen weit genug? */
export function CoastCard({ inputs, coast, success }: { inputs: Inputs; coast: Coast; success: number }) {
  const x = useMemo(
    () => ({
      needed: capitalNeededToday(inputs, REAL),
      stopped: simulate(inputs, REAL, { stopYear: 0 }).success,
    }),
    [inputs],
  );
  const we = inputs.partner;
  const persons = activePersons(inputs);
  const have = persons.reduce((a, p) => a + p.capital, 0);
  const rate = persons.reduce((a, p) => a + rateInYear(p, 0), 0);
  // Mittlere Rendite nach Fondskosten und Inflation, vor Steuern.
  const growth = (have * ((1 + (REAL.ret - inputs.ter) / 100) / (1 + REAL.infl / 100) - 1)) / 12;
  const v = coastVerdict(coast, inputs);
  const share = coast.stopYear === 0 ? 100 : Math.min(99, Math.floor((have / Math.max(1, x.needed)) * 100));
  const middle = coast.stopYear !== null && coast.stopYear > 0 && coast.stopYear < inputs.years;
  const round = (n: number, to: number) => eur(Math.round(n / to) * to);
  return (
    <Card>
      <h2 className="flex items-center text-lg font-extrabold">
        Ab wann nicht mehr sparen?
        <InfoTip
          title="Ab wann nicht mehr sparen?"
          text={`Irgendwann ist genug angelegt. Dann wächst das Geld bis zum Ruhestand auch ohne neue Einzahlungen weit genug. Als „genug“ gilt: Der Plan bleibt solide, reicht also in mindestens 85 von 100 Fällen. Gearbeitet wird bis zum Ruhestand weiter, sonst fehlt Rente.${inputs.inherit?.length ? " Das eingetragene Erbe ist eingerechnet." : ""}`}
        />
      </h2>
      <p className={`mt-1 font-display text-2xl font-extrabold tracking-tight ${toneText[v.tone]}`}>{v.title}</p>
      <p className="text-pretty text-base">{v.text}</p>

      {middle && (
        <div className="mt-4" aria-hidden="true">
          <div className="flex h-3 gap-0.5 overflow-hidden rounded-full">
            <div className="bg-primary" style={{ width: `${(coast.stopYear! / inputs.years) * 100}%` }} />
            <div className="flex-1 bg-good/40" />
          </div>
          <div className="mt-1.5 flex justify-between text-sm">
            <span>
              Sparen bis <strong>{coast.stopAge}</strong>
            </span>
            <span className="text-right">
              Ruhestand mit <strong>{inputs.p1.age + inputs.years}</strong>
            </span>
          </div>
        </div>
      )}

      {x.needed > 0 && (
        <div className="mt-4 border-t border-border pt-3">
          <p className="flex justify-between gap-3 text-base">
            <span>Heute da</span>
            <strong className="tabular-nums">{eur(have)}</strong>
          </p>
          <p className="flex justify-between gap-3 text-base">
            <span>Nötig, um sofort aufzuhören</span>
            <strong className="tabular-nums">{round(x.needed, 1000)}</strong>
          </p>
          <div className="mt-2 h-3 overflow-hidden rounded-full bg-secondary" role="img" aria-label={`${share} Prozent des nötigen Betrags sind da`}>
            <div className="h-full rounded-full bg-primary transition-[width] duration-200" style={{ width: `${share}%` }} />
          </div>
          <p className="mt-1.5 text-sm text-muted-foreground">
            {coast.stopYear === 0 ? "Geschafft." : `${share} % geschafft.`}
          </p>
        </div>
      )}

      {rate > 0 && (
        <div className="mt-3 border-t border-border pt-3 text-base">
          <p>In so vielen von 100 Fällen reicht es</p>
          <p className="flex justify-between gap-3">
            <span>{we ? "Ihr spart" : "Du sparst"} weiter wie geplant</span>
            <strong className={`tabular-nums ${toneText[level(success).tone]}`}>{pct(success)}</strong>
          </p>
          <p className="flex justify-between gap-3">
            <span>{we ? "Ihr hört" : "Du hörst"} heute damit auf</span>
            <strong className={`tabular-nums ${toneText[level(x.stopped).tone]}`}>{pct(x.stopped)}</strong>
          </p>
        </div>
      )}

      {have > 0 && growth > 0 && (
        <p className="mt-3 rounded-xl bg-secondary px-3 py-2 text-base">
          {we ? "Euer" : "Dein"} Geld bringt im Schnitt etwa <strong>{round(growth, 10)} im Monat</strong>, nach Inflation und vor
          Steuern. {we ? "Ihr legt" : "Du legst"} {rate > 0 ? <strong>{eur(rate)}</strong> : "nichts"} dazu.
        </p>
      )}
    </Card>
  );
}
