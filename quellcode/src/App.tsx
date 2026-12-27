import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { Minus, Moon, Plus, RotateCcw, Sun } from "lucide-react";
import { SCENARIOS, computeAll, childPoints, officialValues, outdated, type Inputs, type Person, type Settings } from "@/lib/pension";
import { coastAge, extraRateForTarget, levers, simulate } from "@/lib/sim";
import { coastShort, coastText, hints, level, pct, phases, verdict, verdictBoth } from "@/lib/verdict";
import { CORE, CORE2, DEFAULT_STATE, inheritIssue, load, loadDark, pauseIssue, problem, save, saveDark, settingsOf, toInputs, type Extra, type State } from "@/lib/state";
import { eur, nf } from "@/lib/format";
import { InfoProvider, InfoTip } from "@/components/Info";
import { NumberField } from "@/components/NumberField";
import { Card, Fold, SliderField, Toggle, toneBox, toneText } from "@/components/ui";
import { ScenarioDetails } from "@/components/ScenarioDetails";
import { SafetyExplained, SafetyPanel } from "@/components/SafetyPanel";
import { CapitalChart } from "@/components/CapitalChart";

const REAL = SCENARIOS[1]!;

/** Zahlen für die Details, wahlweise ohne oder mit Erbe. */
function detail(inputs: Inputs) {
  const results = computeAll(inputs);
  return {
    inputs,
    results,
    r: results[1]!,
    success: simulate(inputs, REAL).success,
    coast: coastAge(inputs, REAL),
    others: [SCENARIOS[0]!, SCENARIOS[2]!].map((sc) => ({ sc, success: simulate(inputs, sc).success })),
  };
}

function evaluate(full: Inputs) {
  const inputs: Inputs = { ...full, inherit: null };
  const base = detail(inputs);
  const gift = full.inherit ? detail(full) : null;
  return {
    ...base,
    base,
    gift,
    v: gift ? verdictBoth(base, gift, inputs) : verdict(base.r, base.success, inputs),
    l: level(base.success),
    levers: levers(inputs, REAL),
    extra: extraRateForTarget(inputs, REAL),
    ph: phases(inputs, REAL),
  };
}

const info = {
  age: "Dein heutiges Alter in Jahren.",
  salary: "Bruttojahresgehalt heute, inklusive Bonus und Urlaubsgeld. Daraus ergeben sich die künftigen Entgeltpunkte für die Rente. Der Rechner nimmt an, dass das Gehalt mit dem Durchschnitt aller Löhne mitwächst.",
  ep: "Die Punkte, die du bisher für die gesetzliche Rente gesammelt hast. Sie stehen im jährlichen Brief „Renteninformation“ der Deutschen Rentenversicherung. Ein Punkt entspricht einem Jahr mit Durchschnittsverdienst.",
  capital: "Alles, was du für später angelegt hast: Depot, ETFs, Fonds, Tagesgeld. Nicht das selbst bewohnte Zuhause und nicht den Notgroschen.",
  rate: "Was du heute jeden Monat für später zurücklegst, zum Beispiel per Sparplan.",
  retire: "In diesem Alter hörst du auf zu arbeiten. Mit Partnerin oder Partner hören beide im selben Jahr auf.",
  wish: "So viel Geld soll im Ruhestand jeden Monat da sein, nach Steuern und in heutiger Kaufkraft. Mit Partnerin oder Partner: für beide zusammen.",
  gain: "Der Teil deines Kapitals, der Kursgewinn ist. Er wird später versteuert. Steht in deinem Depot.",
  growth: "Um wie viel Prozent du deine Sparrate jedes Jahr erhöhst.",
  salaryAfter: "Nur wichtig für „Sparen beenden“: das Bruttojahresgehalt ab dem Zeitpunkt, ab dem nichts mehr gespart wird, zum Beispiel bei Teilzeit. Leer heißt: Das Gehalt bleibt gleich.",
};

function PersonCore({ s, k, patch, done }: { s: State; k: "p1" | "p2"; patch: (p: Partial<Person>) => void; done: (f: string) => void }) {
  const p = s[k];
  const f = (name: string) => ({ onDone: () => done(`${k}.${name}`), example: !s.edited.includes(`${k}.${name}`) });
  return (
    <>
      <NumberField label="Alter" suffix="Jahre" value={p.age} onChange={(v) => patch({ age: v })} info={k === "p1" ? info.age : undefined} {...f("age")} />
      <NumberField label="Bruttojahresgehalt" suffix="€" value={p.salary} onChange={(v) => patch({ salary: v })} info={info.salary} {...f("salary")} />
      <NumberField label="Entgeltpunkte bisher" dec={2} value={p.ep} onChange={(v) => patch({ ep: v })} info={info.ep} {...f("ep")} />
      <NumberField label="Vorhandenes Kapital" suffix="€" value={p.capital} onChange={(v) => patch({ capital: v })} info={info.capital} {...f("capital")} />
      <NumberField label="Sparrate im Monat" suffix="€" value={p.rate} onChange={(v) => patch({ rate: v })} info={info.rate} {...f("rate")} />
    </>
  );
}

function PersonMore({ p, patch }: { p: Person; patch: (p: Partial<Person>) => void }) {
  return (
    <>
      <NumberField label="Kursgewinn im Kapital" suffix="€" value={p.gain} onChange={(v) => patch({ gain: v })} info={info.gain} />
      <NumberField label="Sparrate steigt pro Jahr um" suffix="%" dec={1} value={p.growth} onChange={(v) => patch({ growth: v })} info={info.growth} />
      <NumberField label="Gehalt nach dem Sparen" suffix="€" placeholder="bleibt gleich" value={p.salaryAfter ?? null} onChange={(v) => patch({ salaryAfter: v })} onClear={() => patch({ salaryAfter: null })} info={info.salaryAfter} />
    </>
  );
}

function PartnerCard({ s, set, patch, done }: { s: State; set: (p: Partial<State>) => void; patch: (p: Partial<Person>) => void; done: (f: string) => void }) {
  const [asking, setAsking] = useState(false);
  const [together, setTogether] = useState<number | null>(null);
  const [error, setError] = useState(false);
  return (
    <Card>
      <Toggle
        label="Mit Partnerin oder Partner"
        info="Ihr rechnet mit einem gemeinsamen Topf und hört im selben Jahr auf zu arbeiten. Die Rente beginnt je Person im eigenen Alter."
        checked={s.partner || asking}
        onChange={(on) => {
          setError(false);
          if (on) {
            setTogether(null);
            setAsking(true);
          } else {
            setAsking(false);
            if (s.partner) set({ partner: false, wish: s.wishSingle ?? s.wish, wishSingle: null });
          }
        }}
      />
      {asking && !s.partner && (
        <form
          className="mt-3 grid gap-3 rounded-xl bg-secondary p-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (!together) return setError(true);
            set({ partner: true, wishSingle: s.wish, wish: together, edited: [...new Set([...s.edited, "p1.wish"])] });
            setAsking(false);
          }}
        >
          <p className="text-base font-semibold">Wie viel braucht ihr zusammen im Monat?</p>
          <NumberField
            label="Wunsch-Einkommen für beide"
            suffix="€"
            placeholder={`bisher ${nf(s.wish)} für dich`}
            value={together}
            onChange={(v) => {
              setTogether(v);
              setError(false);
            }}
            onClear={() => setTogether(null)}
          />
          <p aria-live="polite" className={`text-sm text-bad ${error ? "" : "hidden"}`}>
            {error ? "Bitte einen Betrag eintragen." : ""}
          </p>
          <button type="submit" className="h-12 rounded-xl bg-primary text-base font-semibold text-primary-foreground">
            Übernehmen
          </button>
        </form>
      )}
      {s.partner && (
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <h3 className="text-base font-bold sm:col-span-2">Person 2</h3>
          <PersonCore s={s} k="p2" patch={patch} done={done} />
        </div>
      )}
    </Card>
  );
}

/** Freiwillige Angaben einer Person: Zeit mit weniger Einkommen und Kindererziehung. */
function ExtraFields({ x, p, stopAge, set, points }: { x: Extra; p: Person; stopAge: number; set: (v: Partial<Extra>) => void; points: number }) {
  const issue = pauseIssue(x, p.age, stopAge);
  return (
    <div className="grid gap-2 sm:col-span-2">
      <Toggle
        label="Zeit mit weniger Einkommen"
        info="Zum Beispiel Teilzeit, Elternzeit oder eine Auszeit. In diesen Jahren rechnet der Rechner mit dem Gehalt und der Sparrate, die du hier einträgst. Das senkt die Rente und das Ersparte. Danach geht es mit deinen normalen Werten weiter."
        checked={x.pauseOn}
        onChange={(v) => set({ pauseOn: v })}
      />
      {x.pauseOn && (
        <div className="grid gap-3 rounded-xl bg-secondary p-3">
          <div className="grid grid-cols-2 gap-3">
            <NumberField label="Von Alter" value={x.from} onChange={(v) => set({ from: v })} onClear={() => set({ from: null })} />
            <NumberField label="Bis Alter" value={x.to} onChange={(v) => set({ to: v })} onClear={() => set({ to: null })} />
          </div>
          <NumberField label="Bruttojahresgehalt in dieser Zeit" suffix="€" value={x.salary} onChange={(v) => set({ salary: v })} onClear={() => set({ salary: null })} />
          <NumberField label="Sparrate in dieser Zeit" suffix="€ / Monat" value={x.rate} onChange={(v) => set({ rate: v })} onClear={() => set({ rate: null })} />
          {issue && <p className="text-sm font-semibold text-mid">{issue}</p>}
        </div>
      )}
      <Toggle
        label="Punkte für Kindererziehung"
        info="Für jedes Kind ab Jahrgang 1992 gibt es bis zu 3 Entgeltpunkte, aber immer nur für einen Elternteil gleichzeitig. Wer schon gut verdient, bekommt weniger, weil es eine Obergrenze gibt. Bitte nur Kinder zählen, deren Erziehungszeit noch nicht in deiner Renteninformation steht."
        checked={x.childrenOn}
        onChange={(v) => set({ childrenOn: v })}
      />
      {x.childrenOn && (
        <div className="grid gap-2 rounded-xl bg-secondary p-3">
          <NumberField label="Kinder, die noch nicht angerechnet sind" value={x.children} onChange={(v) => set({ children: Math.min(12, v) })} onClear={() => set({ children: null })} />
          <p className="text-sm">
            {x.children ? (
              <>
                Bringt etwa <strong>{nf(points, 1)} Punkte</strong> zusätzlich.
              </>
            ) : (
              <span className="font-semibold text-mid">Zählt erst, wenn eine Zahl eingetragen ist.</span>
            )}
          </p>
        </div>
      )}
    </div>
  );
}

function InheritCard({ s, set }: { s: State; set: (p: Partial<State>) => void }) {
  const issue = inheritIssue(s);
  return (
    <Card>
      <Toggle
        label="Erbe einrechnen"
        info="Zeigt das Urteil zusätzlich mit Erbe. Trag nur deinen Anteil ein, nach Steuern und in heutiger Kaufkraft, und schätze lieber vorsichtig. Eine Immobilie zählt nur, wenn du sie verkaufen würdest. Der Rechner nimmt an, dass du das Geld komplett anlegst."
        checked={s.inheritOn}
        onChange={(v) => set({ inheritOn: v })}
      />
      {s.inheritOn && (
        <div className="mt-3 grid gap-3">
          <NumberField label="Betrag, dein Anteil" suffix="€" value={s.inheritAmount} onChange={(v) => set({ inheritAmount: v })} onClear={() => set({ inheritAmount: null })} />
          <NumberField label="Dein Alter dabei" suffix="Jahre" value={s.inheritAge} onChange={(v) => set({ inheritAge: v })} onClear={() => set({ inheritAge: null })} />
          {issue && <p className="text-sm font-semibold text-mid">{issue}</p>}
        </div>
      )}
    </Card>
  );
}

export default function App() {
  const [s, setS] = useState<State>(load);
  const [dark, setDark] = useState(loadDark);
  const [askReset, setAskReset] = useState(false);
  const [before, setBefore] = useState<number | null>(null);
  const [showBar, setShowBar] = useState(false);
  const [withGift, setWithGift] = useState(false);
  const top = useRef<HTMLElement>(null);

  useEffect(() => save(s), [s]);
  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", dark ? "#071718" : "#fbf9f3");
    saveDark(dark);
  }, [dark]);
  useEffect(() => {
    if (!top.current) return;
    const o = new IntersectionObserver(([e]) => setShowBar(!e!.isIntersecting && e!.boundingClientRect.top < 0));
    o.observe(top.current);
    return () => o.disconnect();
  }, []);

  const set = (p: Partial<State>) => setS((x) => ({ ...x, ...p }));
  const person = (k: "p1" | "p2") => (p: Partial<Person>) => {
    if (k === "p1" && p.rate !== undefined) setBefore(null);
    setS((x) => ({ ...x, [k]: { ...x[k], ...p } }));
  };
  const extra = (k: "x1" | "x2") => (v: Partial<Extra>) => setS((x) => ({ ...x, [k]: { ...x[k], ...v } }));
  const done = (f: string) => setS((x) => (x.edited.includes(f) ? x : { ...x, edited: [...x.edited, f] }));
  const setting = (k: keyof Settings) => (v: number) => setS((x) => ({ ...x, overrides: { ...x.overrides, [k]: v } }));

  // Eingabefelder bleiben flüssig, die Auswertung folgt unmittelbar danach.
  const settled = useDeferredValue(s);
  const issue = problem(s);
  const e = useMemo(() => (problem(settled) ? null : evaluate(toInputs(settled))), [settled]);
  const st = settingsOf(s);
  const official = officialValues();

  const core = s.partner ? [...CORE, ...CORE2] : CORE;
  const open = core.filter((f) => !s.edited.includes(f)).length;
  const example = open === core.length ? "Beispielzahlen" : open > 0 ? "Teils Beispielzahlen" : null;

  const stepRate = (delta: number) => {
    if (before === null) setBefore(s.p1.rate);
    setS((x) => ({ ...x, p1: { ...x.p1, rate: Math.max(0, x.p1.rate + delta) } }));
  };
  const ok = !issue && e;
  const d = ok ? (withGift && e.gift ? e.gift : e.base) : null;
  const box = ok ? toneBox[e.v.tone] : "border-border bg-card";

  return (
    <InfoProvider>
      {showBar && (
        <button
          type="button"
          onClick={() => window.scrollTo({ top: 0 })}
          className={`fixed inset-x-0 top-0 z-40 border-b pt-[env(safe-area-inset-top)] ${box}`}
        >
          <span className="mx-auto flex min-h-12 max-w-2xl items-center justify-between gap-3 px-4 text-base font-semibold">
            <span className={`text-left ${ok ? toneText[e.v.tone] : ""}`}>{ok ? e.v.title : "Angaben fehlen"}</span>
            {ok && (
              <span className="shrink-0 tabular-nums">
                {e.gift ? `${pct(e.success)} / ${pct(e.gift.success)}` : pct(e.success)} von 100
              </span>
            )}
          </span>
        </button>
      )}
      <main className="mx-auto w-full max-w-2xl px-4 pb-[max(3rem,env(safe-area-inset-bottom))] pt-[max(0.75rem,env(safe-area-inset-top))]">
        <header className="mb-2 flex items-center justify-between">
          <h1 className="text-xl font-extrabold">Altersvorsorge</h1>
          <div className="-mr-2 flex">
            <button type="button" aria-label="Hell- und Dunkelmodus wechseln" onClick={() => setDark((d) => !d)} className="grid h-11 w-11 place-items-center text-muted-foreground">
              {dark ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
            </button>
            <button type="button" aria-label="Zurücksetzen" onClick={() => setAskReset(true)} className="grid h-11 w-11 place-items-center text-muted-foreground">
              <RotateCcw className="h-5 w-5" />
            </button>
          </div>
        </header>

        {askReset && (
          <div role="alertdialog" aria-label="Zurücksetzen" className="mb-3 rounded-2xl border border-border bg-card p-4">
            <p className="mb-3 text-base">Alle Eingaben löschen und wieder Beispielzahlen zeigen?</p>
            <div className="grid grid-cols-2 gap-2">
              <button type="button" className="h-12 rounded-xl border border-border text-base font-semibold" onClick={() => setAskReset(false)}>
                Abbrechen
              </button>
              <button
                type="button"
                className="h-12 rounded-xl bg-primary text-base font-semibold text-primary-foreground"
                onClick={() => {
                  setS(DEFAULT_STATE);
                  setBefore(null);
                  setAskReset(false);
                }}
              >
                Zurücksetzen
              </button>
            </div>
          </div>
        )}

        <div className="grid gap-3">
          <section ref={top} aria-live="polite" className={`rounded-2xl border p-4 ${box}`}>
            {example && <p className="mb-1 text-sm font-semibold text-muted-foreground">{example}</p>}
            {!ok ? (
              <p className="text-lg font-semibold">{issue ?? "Rechnet …"}</p>
            ) : (
              <>
                <p className={`font-display text-[28px] font-extrabold leading-tight tracking-tight ${toneText[e.v.tone]}`}>{e.v.title}</p>
                <p className="mt-1 text-base">{e.v.text}</p>
                <div className="mt-3 border-t border-current/15">
                  {e.gift ? (
                    <table className="w-full text-base">
                      <thead>
                        <tr className="text-sm">
                          <td />
                          <th scope="col" className="w-[25%] whitespace-nowrap pt-2 text-right font-semibold">
                            ohne Erbe
                          </th>
                          <th scope="col" className="w-[25%] whitespace-nowrap pt-2 text-right font-semibold">
                            mit Erbe
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        <tr>
                          <th scope="row" className="text-left font-normal">
                            <span className="flex min-h-12 items-center">
                              Wie sicher?
                              <InfoTip title="Wie sicher ist das?" text={<SafetyExplained />} />
                            </span>
                          </th>
                          {[e.base, e.gift].map((x, i) => (
                            <td key={i} className="py-1 text-right font-bold leading-snug tabular-nums">
                              {pct(x.success)}
                              <span className="block text-sm font-semibold">{level(x.success).word}</span>
                            </td>
                          ))}
                        </tr>
                        <tr className="border-t border-current/15">
                          <th scope="row" className="text-left font-normal">
                            <span className="flex min-h-12 items-center">
                              Sparen beenden?
                              <InfoTip title="Sparen beenden" text="Ab diesem Alter musst du nichts mehr zurücklegen, und die Planung bleibt trotzdem solide (mindestens 85 von 100). In der Spalte „mit Erbe“ verlässt du dich darauf, dass das Erbe wie eingetragen kommt." />
                            </span>
                          </th>
                          {[e.base, e.gift].map((x, i) => (
                            <td key={i} className="whitespace-nowrap text-right font-bold">
                              {coastShort(x.coast)}
                            </td>
                          ))}
                        </tr>
                      </tbody>
                    </table>
                  ) : (
                    <>
                  <div className="flex min-h-12 items-center justify-between gap-2">
                    <span className="flex items-center text-base">
                      Wie sicher?
                      <InfoTip title="Wie sicher ist das?" text={<SafetyExplained />} />
                    </span>
                    <span className="text-right text-base font-bold">
                      {e.l.word}: {pct(e.success)} von 100
                    </span>
                  </div>
                  <div className="flex min-h-12 items-center justify-between gap-2 border-t border-current/15">
                    <span className="flex items-center text-base">
                      Sparen beenden
                      <InfoTip title="Sparen beenden" text="Ab diesem Alter musst du nichts mehr zurücklegen, und die Planung bleibt trotzdem solide (mindestens 85 von 100). Das Geld arbeitet bis zum Ruhestand weiter." />
                    </span>
                    <span className="text-right text-base font-bold">{coastText(e.coast, e.inputs, e.success)}</span>
                  </div>
                    </>
                  )}
                  {e.ph.length > 1 && (
                    <div className="border-t border-current/15 pt-3 text-base">
                      <p>Aus dem Ersparten nötig</p>
                      {e.ph.map((p) => (
                        <p key={p.from} className="flex justify-between">
                          <span>
                            von {p.from} bis {p.to}
                          </span>
                          <strong className="tabular-nums">{eur(p.gap)} / Monat</strong>
                        </p>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}
          </section>

          {ok && e.levers.length > 0 && (
            <Card>
              <h2 className="text-lg font-extrabold">{e.l.tone === "good" ? "Was würde noch mehr bringen?" : "Was hilft am meisten?"}</h2>
              {e.levers.some((x) => pct(x.success) > pct(e.success)) ? (
              <>
              <p className="text-sm text-muted-foreground">So viele von 100 Verläufen klappen dann{e.gift ? ", ohne Erbe" : ""}</p>
              <ul className="mt-1 divide-y divide-border">
                {e.levers.map((x) => (
                  <li key={x.key} className="flex min-h-11 items-center justify-between gap-3 text-base">
                    <span>{x.label}</span>
                    <span className="whitespace-nowrap font-bold tabular-nums">
                      {pct(e.success)} <span aria-label="auf">→</span> <span className={toneText[level(x.success).tone]}>{pct(x.success)}</span>
                    </span>
                  </li>
                ))}
              </ul>
              </>
              ) : (
                <p className="mt-1 text-base">
                  {e.l.tone === "good"
                    ? "Du bist schon so gut aufgestellt, dass kleine Schritte nichts mehr ändern."
                    : "2 Jahre länger arbeiten, 200 € mehr sparen oder etwas weniger ausgeben: Einzeln ändert hier nichts davon das Ergebnis."}
                </p>
              )}
              {e.extra !== 0 && e.inputs.years > 0 && (
                <p className="mt-1 border-t border-border pt-3 text-base">
                  {e.extra === null ? (
                    "Nur mit mehr Sparen wird die Planung nicht mehr solide."
                  ) : (
                    <>
                      Solide wird es {e.gift ? "ohne Erbe " : ""}mit <strong>{eur(e.extra)} mehr</strong> im Monat.
                    </>
                  )}
                </p>
              )}
            </Card>
          )}

          <Card>
            <h2 className="text-lg font-extrabold">Ausprobieren: {s.partner ? "deine Sparrate" : "Sparrate"}</h2>
            <div className="mt-2 flex items-center justify-between">
              <button type="button" aria-label="50 € weniger sparen" onClick={() => stepRate(-50)} className="grid h-13 w-16 place-items-center rounded-xl border border-primary text-primary">
                <Minus className="h-6 w-6" />
              </button>
              <span className="text-2xl font-bold tabular-nums" aria-live="polite">
                {eur(s.p1.rate)}
              </span>
              <button type="button" aria-label="50 € mehr sparen" onClick={() => stepRate(50)} className="grid h-13 w-16 place-items-center rounded-xl border border-primary text-primary">
                <Plus className="h-6 w-6" />
              </button>
            </div>
            {before !== null && before !== s.p1.rate && (
              <button
                type="button"
                className="mt-2 h-11 w-full text-base font-semibold text-primary"
                onClick={() => {
                  const v = before;
                  setBefore(null);
                  setS((x) => ({ ...x, p1: { ...x.p1, rate: v } }));
                }}
              >
                Zurück auf {eur(before)}
              </button>
            )}
          </Card>

          {example && (
            <button
              type="button"
              onClick={() => document.getElementById("eingaben")?.scrollIntoView()}
              className="h-13 rounded-xl bg-primary text-base font-bold text-primary-foreground"
            >
              Meine Zahlen eintragen
            </button>
          )}

          <Card id="eingaben">
            <h2 className="mb-3 text-lg font-extrabold">{s.partner ? "Person 1" : "Meine Zahlen"}</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              <PersonCore s={s} k="p1" patch={person("p1")} done={done} />
              <NumberField label="Ruhestand mit" suffix="Jahren" value={s.retireAge} onChange={(v) => set({ retireAge: v })} info={info.retire} onDone={() => done("p1.retire")} example={!s.edited.includes("p1.retire")} />
              <NumberField label={s.partner ? "Wunsch-Einkommen für beide" : "Wunsch-Einkommen im Ruhestand"} suffix="€ / Monat" value={s.wish} onChange={(v) => set({ wish: v })} info={info.wish} onDone={() => done("p1.wish")} example={!s.edited.includes("p1.wish")} />
            </div>
            {ok && hints(e.inputs).map((h) => (
              <p key={h} className="mt-3 rounded-xl bg-mid-soft px-3 py-2 text-sm">
                {h}
              </p>
            ))}
          </Card>

          <PartnerCard s={s} set={set} patch={person("p2")} done={done} />

          <InheritCard s={s} set={set} />

          <Fold title="Weitere Angaben">
            <div className="grid gap-3 sm:grid-cols-2">
              <NumberField label="Geld soll reichen bis" suffix="Jahre" value={s.endAge} onChange={(v) => set({ endAge: v })} info="Bis zu diesem Alter soll das Geld reichen. Plane lieber großzügig: Viele leben länger als der Durchschnitt." />
              <NumberField label="Weitere Einkünfte im Ruhestand" suffix="€ / Monat" value={s.otherIncome} onChange={(v) => set({ otherIncome: v })} info="Regelmäßige Einnahmen neben der gesetzlichen Rente, zum Beispiel Betriebsrente oder Miete. In heutiger Kaufkraft und nach Steuern." />
              {s.partner && <h3 className="text-base font-bold sm:col-span-2">Person 1</h3>}
              <PersonMore p={s.p1} patch={person("p1")} />
              <ExtraFields x={s.x1} p={s.p1} stopAge={Math.max(s.retireAge, s.p1.age)} set={extra("x1")} points={childPoints(toInputs(s).p1, st)} />
              {s.partner && (
                <>
                  <h3 className="text-base font-bold sm:col-span-2">Person 2</h3>
                  <PersonMore p={s.p2} patch={person("p2")} />
                  <ExtraFields x={s.x2} p={s.p2} stopAge={s.p2.age + Math.max(0, s.retireAge - s.p1.age)} set={extra("x2")} points={childPoints(toInputs(s).p2, st)} />
                </>
              )}
              <SliderField label="Fondskosten pro Jahr" suffix="%" min={0} max={2} step={0.01} value={s.ter} onChange={(v) => set({ ter: v })} info="Laufende Kosten deiner Fonds (TER). Breite ETFs liegen oft um 0,2 %, aktive Fonds deutlich höher." />
              <SliderField label="Abzüge von der Rente" suffix="%" dec={0} min={0} max={40} step={1} value={s.deductions} onChange={(v) => set({ deductions: v })} info="Kranken- und Pflegeversicherung sowie Steuern auf die Rente. 18 % sind eine grobe Annahme, im Einzelfall kann es deutlich abweichen." />
            </div>
          </Fold>

          <Fold title="Steuern">
            <Toggle label="Steuer auf Kursgewinne" info="25 % plus Solidaritätszuschlag, zusammen 26,375 %. Der Freibetrag von 1.000 € pro Person und Jahr ist eingerechnet. Das setzt voraus, dass du ihn jedes Jahr ausschöpfst." checked={s.kest} onChange={(v) => set({ kest: v })} />
            <Toggle label="Aktienfonds (30 % steuerfrei)" info="Bei Aktienfonds sind 30 % der Gewinne steuerfrei. Bei reinen Anleihen oder Zinsen ausschalten." checked={s.teilfreistellung} onChange={(v) => set({ teilfreistellung: v })} />
            <Toggle label="Kirchensteuer (8 %)" info="Mit 8 % Kirchensteuer (Bayern und Baden-Württemberg) steigt der Satz auf 27,82 %. In anderen Bundesländern sind es 9 % und damit etwas mehr." checked={s.kirchensteuer} onChange={(v) => set({ kirchensteuer: v })} />
            <fieldset className="mt-2">
              <legend className="flex items-center text-sm font-medium text-muted-foreground">
                Wann wird versteuert?
                <InfoTip title="Wann wird versteuert?" text="„Auf einmal“ versteuert den ganzen Gewinn zu Beginn des Ruhestands, das ist die vorsichtigere Annahme. „Nach und nach“ versteuert nur, was du jeden Monat entnimmst." />
              </legend>
              <div className="mt-1 grid grid-cols-2 gap-2">
                {(["A", "B"] as const).map((m) => (
                  <button key={m} type="button" aria-pressed={s.taxMode === m} onClick={() => set({ taxMode: m })} className={`h-12 rounded-xl border text-base font-semibold ${s.taxMode === m ? "border-primary bg-primary text-primary-foreground" : "border-border"}`}>
                    {m === "A" ? "Auf einmal" : "Nach und nach"}
                  </button>
                ))}
              </div>
            </fieldset>
          </Fold>

          <Fold title={`Amtliche Werte ${official.year}`}>
            <p className="mb-3 text-sm text-muted-foreground">
              Werden zum Jahreswechsel 2027 automatisch umgestellt. Ändern musst du hier normalerweise nichts.
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              <NumberField label="Rentenwert" suffix="€ je Punkt" dec={2} value={st.rentenwert} onChange={setting("rentenwert")} info="So viel Monatsrente bringt ein Entgeltpunkt. 42,52 € seit 1. Juli 2026, nächste Anpassung am 1. Juli 2027." />
              <NumberField label="Durchschnittsentgelt" suffix="€" value={st.durchschnittsentgelt} onChange={setting("durchschnittsentgelt")} info="Wer genau so viel verdient, sammelt einen Entgeltpunkt im Jahr. Vorläufig: 51.944 € für 2026, 53.452 € für 2027." />
              <NumberField label="Beitragsbemessungsgrenze" suffix="€" value={st.bbg} onChange={setting("bbg")} info="Gehalt darüber bringt keine weiteren Entgeltpunkte. 101.400 € für 2026, 106.200 € für 2027." />
              <NumberField label="Rente ohne Abschlag ab" suffix="Jahren" value={st.regelaltersgrenze} onChange={setting("regelaltersgrenze")} info="67 für alle ab Jahrgang 1964. Früher kostet 0,3 % je Monat, später bringt 0,5 % je Monat." />
              <NumberField label="Frühester Rentenbeginn" suffix="Jahre" value={st.fruehesterRentenbeginn} onChange={setting("fruehesterRentenbeginn")} info="Heute 63, mit 35 Versicherungsjahren. Die Bundesregierung plant 64 ab 2032. Stand Dezember 2026 ist das noch kein Gesetz." />
              <NumberField label="Sparerpauschbetrag" suffix="€ / Jahr" value={st.sparerpauschbetrag} onChange={setting("sparerpauschbetrag")} info="Steuerfreier Betrag für Kapitalerträge pro Person und Jahr." />
            </div>
            {Object.keys(s.overrides).length > 0 && (
              <button type="button" className="mt-3 h-12 w-full rounded-xl border border-border text-base font-semibold" onClick={() => set({ overrides: {} })}>
                Wieder amtliche Werte nutzen
              </button>
            )}
          </Fold>

          {outdated() && <p className="rounded-2xl bg-mid-soft px-4 py-3 text-base">{outdated()}</p>}

          {ok && d && (
            <>
              <h2 className="mt-3 text-lg font-extrabold">Genauer hinsehen</h2>
              {e.gift && (
                <div className="grid grid-cols-2 gap-2" role="group" aria-label="Details ohne oder mit Erbe">
                  {[false, true].map((g) => (
                    <button key={String(g)} type="button" aria-pressed={withGift === g} onClick={() => setWithGift(g)} className={`h-12 rounded-xl border text-base font-semibold ${withGift === g ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card"}`}>
                      {g ? "Mit Erbe" : "Ohne Erbe"}
                    </button>
                  ))}
                </div>
              )}
              <Fold title="So sicher ist das" note={`${pct(d.success)} von 100`} noteTone={level(d.success).tone}>
                <SafetyPanel inputs={d.inputs} setSdAcc={(v) => set({ mcSdAcc: v })} setSdWd={(v) => set({ mcSdWd: v })} />
              </Fold>
              <Fold title="Realistisch gerechnet" note={`${pct(d.success)} von 100`} noteTone={level(d.success).tone}>
                <ScenarioDetails inputs={d.inputs} sc={REAL} />
              </Fold>
              {d.others.map(({ sc, success }) => (
                <Fold key={sc.key} title={sc.key === "vorsichtig" ? "Vorsichtig gerechnet" : "Zuversichtlich gerechnet"} note={`${pct(success)} von 100`} noteTone={level(success).tone}>
                  <ScenarioDetails inputs={d.inputs} sc={sc} />
                </Fold>
              ))}
              <Fold title="Vermögensverlauf">
                <CapitalChart inputs={d.inputs} results={d.results} />
              </Fold>
            </>
          )}
        </div>

        <footer className="mt-6 text-center text-sm text-muted-foreground">
          Alle Beträge in heutiger Kaufkraft. Deine Zahlen bleiben auf diesem Gerät. Schätzung, keine Anlage- oder
          Rentenberatung.
        </footer>
      </main>
    </InfoProvider>
  );
}
