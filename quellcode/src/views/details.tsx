// Inhalte der Blätter: Einzelheiten zu jedem Teil des Startbilds.
import type { ReactNode } from "react";
import type { Fast, Slow } from "@/lib/evaluate";
import { outlook } from "@/lib/market";
import { payIn } from "@/lib/pension";
import { TARGET, type Lever } from "@/lib/sim";
import type { State } from "@/lib/state";
import { coastWords, leverText, level, pct, pensionNotes, type Tone } from "@/lib/verdict";
import { eur, nf } from "@/lib/format";

export const toneText: Record<Tone, string> = { good: "text-good", mid: "text-mid", bad: "text-bad" };

export function Line({ label, value, strong, tone }: { label: ReactNode; value: ReactNode; strong?: boolean; tone?: Tone }) {
  return (
    <p className={`flex items-baseline justify-between gap-4 py-1 ${strong ? "font-semibold" : ""}`}>
      <span className={strong ? "" : "text-soft"}>{label}</span>
      <span className={`shrink-0 text-right tabular-nums ${tone ? toneText[tone] : ""} ${strong ? "" : "font-medium"}`}>{value}</span>
    </p>
  );
}

export function Action({ children, onClick, quiet }: { children: ReactNode; onClick: () => void; quiet?: boolean }) {
  return (
    <button type="button" onClick={onClick} className={`min-h-12 w-full rounded-2xl px-4 text-[16px] font-semibold ${quiet ? "border border-line" : "bg-ink text-bg"}`}>
      {children}
    </button>
  );
}

const ZONES = [
  { from: 0, width: 60, word: "riskant", range: "unter 60", text: "Eher Glückssache. Hier lohnt es sich, etwas zu ändern.", tone: "bad" },
  { from: 60, width: 25, word: "knapp", range: "60 bis 84", text: "Klappt oft, aber schwache Jahre können es kippen.", tone: "mid" },
  { from: 85, width: 15, word: "solide", range: "ab 85", text: "Hält auch viele schlechte Börsenjahre aus.", tone: "good" },
] as const;

export function Safety({ f, onHow }: { f: Fast; onHow: () => void }) {
  const n = pct(f.sim.success);
  const end = f.sim.fan[f.sim.fan.length - 1]!.age;
  return (
    <>
      <div className="pb-1 pt-7" aria-hidden="true">
        <div className="relative flex h-2 gap-0.5">
          {ZONES.map((z) => (
            <span key={z.word} className="rounded-full" style={{ width: `${z.width}%`, background: `var(--${z.tone})`, opacity: z.tone === f.tone ? 1 : 0.35 }} />
          ))}
          <span className="absolute -top-7 grid justify-items-center text-[15px] font-semibold leading-none" style={{ left: `${Math.min(97, Math.max(3, n))}%`, translate: "-50% 0" }}>
            {n}
            <span className="mt-1 h-4 w-[3px] rounded-full bg-ink" />
          </span>
        </div>
      </div>
      <p>
        Die Börse schwankt. Die App spielt deshalb 2.000 mögliche Verläufe durch und zählt, wie oft das Geld bis {end} reicht:{" "}
        {n === 100 ? "in allen Fällen." : `in ${n} von 100 Fällen. In ${100 - n} reicht es nicht.`}
      </p>
      {f.without !== null && <p>Ohne Erbe wären es {pct(f.without)} von 100.</p>}
      <p>
        Im Bild steht die Sonne umso höher, je sicherer der Plan ist. „Schwache Jahre“ zeigt einen schlechten Verlauf: Nur in {100 - TARGET} von 100 Fällen
        kommt es noch schlechter.
      </p>
      <div className="divide-y divide-line">
        {ZONES.map((z) => (
          <div key={z.word} className="py-2.5">
            <p className="flex justify-between font-semibold">
              <span className={toneText[z.tone]}>{z.word}</span>
              <span className="font-normal text-soft">{z.range}</span>
            </p>
            <p className="text-[15px] text-soft">{z.text}</p>
          </div>
        ))}
      </div>
      <Action quiet onClick={onHow}>
        So rechnet die App
      </Action>
    </>
  );
}

export function MonthlyTable({ f, names }: { f: Fast; names: string[] }) {
  const { inputs: i, sim } = f;
  const notes = pensionNotes(sim.plan, i, names);
  return (
    <>
      <p className="text-soft">Je Monat, in heutiger Kaufkraft und nach Abzügen.</p>
      {f.phases.map((p) => {
        const rest = p.wish + p.health - p.pensions.reduce((a, b) => a + b, 0) - p.other;
        return (
          <section key={p.from} className="border-t border-line pt-3">
            <h3 className="font-display text-[17px] font-semibold">
              Von {p.from} bis {p.to}
            </h3>
            <Line label={i.persons.length > 1 ? "Ihr braucht" : "Du brauchst"} value={eur(p.wish)} />
            {p.health > 0 && <Line label="Krankenversicherung" value={`+ ${eur(p.health)}`} />}
            {sim.plan.pensions.map((x, k) =>
              p.pensions[k]! > 0 ? (
                <Line
                  key={k}
                  label={`${x.source === "fund" ? "Versorgungswerk" : "Gesetzliche Rente"}${names.length > 1 ? `, ${names[x.who]}` : ""}`}
                  value={`− ${eur(p.pensions[k]!)}`}
                />
              ) : null,
            )}
            {p.other > 0 && <Line label="Weitere Einkünfte" value={`− ${eur(p.other)}`} />}
            <Line strong label={rest >= 0 ? "Aus dem Ersparten" : "Bleibt übrig"} value={eur(Math.abs(rest))} />
          </section>
        );
      })}
      {notes.length > 0 && (
        <div className="space-y-2 border-t border-line pt-3 text-[15px] text-soft">
          {notes.map((n) => (
            <p key={n}>{n}</p>
          ))}
        </div>
      )}
    </>
  );
}

export function Coast({ q, success }: { q: Slow; success: number }) {
  const { inputs: i } = q;
  const we = i.persons.length > 1;
  const words = coastWords(q.coast, i);
  const share = q.coast === 0 ? 100 : Math.min(99, Math.floor((q.have / Math.max(1, q.needed)) * 100));
  const { before, inflation } = i.market;
  // Mittlere Rendite nach Fondskosten und Inflation, vor Steuern.
  const monthly = (q.have * ((1 + (before.ret - i.ter) / 100) / (1 + inflation / 100) - 1)) / 12;
  const rate = payIn(i, 0);
  const middle = q.coast !== null && q.coast > 0 && q.coast < i.years;
  const now = i.persons[0]!.age;
  return (
    <>
      <p>
        <strong className={`font-display text-[24px] font-semibold ${toneText[words.tone]}`}>{words.short.charAt(0).toUpperCase() + words.short.slice(1)}</strong>
        <br />
        {words.text}
      </p>
      {middle && (
        <div aria-hidden="true">
          <div className="flex h-2 gap-0.5">
            <span className="rounded-full bg-ink" style={{ width: `${(q.coast! / i.years) * 100}%` }} />
            <span className="flex-1 rounded-full bg-good opacity-60" />
          </div>
          <div className="mt-1.5 flex justify-between text-[14px] text-soft">
            <span>sparen bis {now + q.coast!}</span>
            <span>Ruhestand {now + i.years}</span>
          </div>
        </div>
      )}
      {q.needed > 0 && (
        <div className="border-t border-line pt-3">
          <Line label="Heute da" value={eur(q.have)} />
          <Line label="Nötig, um sofort aufzuhören" value={eur(q.needed)} />
          <div className="mt-2 h-2 rounded-full bg-well" role="img" aria-label={`${share} Prozent des nötigen Betrags sind da`}>
            <span className="block h-full rounded-full bg-ink" style={{ width: `${share}%` }} />
          </div>
          <p className="mt-1.5 text-[14px] text-soft">{q.coast === 0 ? "Geschafft." : `${share} % geschafft.`}</p>
        </div>
      )}
      {rate > 0 && (
        <div className="border-t border-line pt-3">
          <p className="pb-1">In so vielen von 100 Fällen reicht es:</p>
          <Line label={we ? "Ihr spart weiter wie geplant" : "Du sparst weiter wie geplant"} value={pct(success)} tone={level(success).tone} />
          <Line label={we ? "Ihr hört heute damit auf" : "Du hörst heute damit auf"} value={pct(q.stopped)} tone={level(q.stopped).tone} />
        </div>
      )}
      {q.have > 0 && monthly > 0 && (
        <p className="border-t border-line pt-3">
          {we ? "Euer" : "Dein"} Geld bringt im Schnitt etwa <strong>{eur(Math.round(monthly / 10) * 10)} im Monat</strong>, nach Inflation und vor Steuern.{" "}
          {we ? "Ihr legt" : "Du legst"} {rate > 0 ? eur(rate) : "nichts"} dazu.
        </p>
      )}
      <p className="text-[15px] text-soft">
        „Genug“ heißt hier: Der Plan bleibt solide, reicht also in mindestens {TARGET} von 100 Fällen. Gearbeitet wird bis zum Ruhestand weiter, sonst
        fehlt Rente.{i.gifts.length > 0 && " Das Erbe ist eingerechnet."}
      </p>
    </>
  );
}

export function Levers({ q, success, onTry }: { q: Slow; success: number; onTry: (l: Lever) => void }) {
  return (
    <>
      <p className="text-soft">Heute reicht es in {pct(success)} von 100 Fällen. So viele wären es dann:</p>
      <div className="divide-y divide-line">
        {q.levers.map((l) => (
          <div key={l.key} className="flex min-h-16 items-center gap-3 py-2">
            <span className="flex-1 leading-snug">{leverText(l)}</span>
            <strong className={`text-[22px] font-semibold tabular-nums ${toneText[level(l.success).tone]}`}>{pct(l.success)}</strong>
            <button type="button" onClick={() => onTry(l)} className="min-h-11 rounded-xl border border-line px-3 text-[15px] font-semibold">
              Testen
            </button>
          </div>
        ))}
      </div>
      {q.extra !== 0 && q.inputs.years > 0 && (
        <p>
          {q.extra === null ? (
            "Nur mit mehr Sparen wird der Plan nicht solide."
          ) : (
            <>
              Solide wird der Plan auch mit <strong>{eur(q.extra)} mehr</strong> Sparen im Monat.
            </>
          )}
        </p>
      )}
    </>
  );
}

export function How({ s, f }: { s: State; f: Fast }) {
  const o = outlook(s.mood);
  const { official: a, market: m } = f.inputs;
  const p = f.sim.plan;
  const part = "border-t border-line pt-3 space-y-1.5";
  const head = "font-display text-[17px] font-semibold";
  return (
    <>
      <p>Alle Beträge sind in heutiger Kaufkraft. Es ist eine Schätzung, keine Anlage-, Steuer- oder Rentenberatung.</p>
      <section className={part}>
        <h3 className={head}>Börse und Preise</h3>
        <Line label="Aktien, Rendite im Jahr" value={`${nf(o.stocks, 1)} %`} />
        <Line label="Sicheres, Rendite im Jahr" value={`${nf(o.safe, 1)} %`} />
        <Line label="Preise steigen im Jahr um" value={`${nf(o.inflation, 1)} %`} />
        <p className="text-[15px] text-soft">
          Das sind Annahmen. In den USA brachten Aktien seit 1900 nach Inflation 6,6 % im Jahr, Anleihen 1,6 % (UBS Global Investment Returns Yearbook
          2026). Die App rechnet vorsichtiger. Aktien schwanken im Modell um 15 % im Jahr, Sicheres um 5 %. Die Zahl „von 100“ ist damit auf etwa einen
          Punkt genau, solange die Annahmen stimmen.
        </p>
      </section>
      <section className={part}>
        <h3 className={head}>Dein Ergebnis im Mittel</h3>
        <Line label={`Vermögen mit ${s.retireAge}`} value={eur(Math.round(p.capital / 1000) * 1000)} />
        {p.shiftTax > 500 && <Line label="Steuer beim Umschichten in Sicheres" value={eur(Math.round(p.shiftTax / 1000) * 1000)} />}
        <Line label="Steuern auf Gewinne im Ruhestand" value={eur(Math.round(p.laterTax / 1000) * 1000)} />
      </section>
      <section className={part}>
        <h3 className={head}>Renten</h3>
        <p className="text-[15px] text-soft">
          Gesetzliche Rente: {nf(a.rentenwert, 2)} € je Entgeltpunkt, {nf(m.cut, 0)} % Abschlag, weil das Rentenniveau sinken kann. Ab 63 mit 35
          Versicherungsjahren und 0,3 % Abzug je Monat, sonst ab 67. Versorgungswerk: Regeln der bayerischen Anwälte und Steuerberater, Erhöhung um{" "}
          {nf(m.fundGrowth, 1)} % im Jahr. Bayern hat 2025, 2026 und 2027 jeweils um 1,5 % erhöht. Andere Versorgungswerke rechnen anders.
        </p>
      </section>
      <section className={part}>
        <h3 className={head}>Krankenversicherung</h3>
        <p className="text-[15px] text-soft">
          Bis die Rente beginnt, zahlt im Ruhestand jeder selbst. Geschätzt wird der Beitrag gesetzlich Versicherter ohne Job: {nf(a.kvParent, 1)} % mit und{" "}
          {nf(a.kvChildless, 1)} % ohne Kinder auf verkaufte Gewinne und weitere Einkünfte, mindestens auf {eur(a.kvMin, 2)} und höchstens auf {eur(a.kvMax, 2)} im
          Monat ({a.year}).{a.year === 2027 && " Der Pflegebeitrag 2027 ist von Bundestag und Bundesrat beschlossen, war am 27.12.2026 aber noch nicht verkündet."} Privat
          Versicherte tragen ihren eigenen Beitrag ein.
        </p>
      </section>
      <section className={part}>
        <h3 className={head}>Steuern</h3>
        <p className="text-[15px] text-soft">
          Gewinne werden beim Verkauf versteuert, mit 1.000 € Freibetrag je Person und Jahr. Bei Aktienfonds sind 30 % steuerfrei. Auf die Renten kommen
          pauschale Abzüge.
        </p>
      </section>
      <section className={part}>
        <h3 className={head}>Was die App nicht kennt</h3>
        <p className="text-[15px] text-soft">
          Gewinne, die heute schon im Depot stecken. Pflegekosten im Alter. Beamtenpensionen. Betriebsrenten, die erst später beginnen: Weitere Einkünfte
          zählen ab dem ersten Ruhestandstag. Zu zweit hören beide im selben Jahr auf.
        </p>
      </section>
    </>
  );
}
