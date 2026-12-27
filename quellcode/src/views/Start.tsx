import { useMemo, useState, type ReactNode } from "react";
import { ChevronLeft } from "lucide-react";
import { fast } from "@/lib/evaluate";
import { DEFAULT_STATE, partnerName, switchPartner, type State } from "@/lib/state";
import { Choice } from "@/components/fields";
import { Ridge } from "@/components/Ridge";
import { Action } from "./details";
import { Age, Claim, KindOf, Name, Rate, Retire, Salary, Savings, Stocks, Wish, type Edit, type Who } from "./fields";

type Props = { s: State; edit: Edit; replace: (s: State) => void; onDone: () => void; /** Beim erneuten Durchgehen entfällt die Begrüßung. */ again: boolean };

const ASKED = ["p1", "p2"].flatMap((k) => [`${k}.age`, `${k}.salary`, `${k}.capital`, `${k}.rate`]).concat("retireAge", "wish", "stocks", "stocksLater");

/** Geführter Start: fünf kurze Schritte, danach steht das Ergebnis. */
export function Start({ s: raw, edit, replace, onDone, again }: Props) {
  // Was hier gerade abgefragt wird, braucht den Zusatz "geschätzt" nicht.
  const s: State = { ...raw, known: [...raw.known, ...ASKED] };
  const [step, setStep] = useState(again ? 1 : 0);
  const scene = useMemo(() => fast({ ...DEFAULT_STATE, wish: 2600, stocksLater: 60, p1: { ...DEFAULT_STATE.p1, rate: 700, capital: 60000 } }), []);
  const go = (n: number) => {
    setStep(n);
    window.scrollTo({ top: 0 });
  };

  if (step === 0)
    return (
      <div className="flex min-h-dvh flex-col" data-tone={scene.tone}>
        <div className="px-6 pt-[max(3rem,calc(env(safe-area-inset-top)+1.5rem))]">
          <h1 className="text-balance font-display text-[40px] font-semibold leading-[1.04] tracking-[-0.03em]">Reicht dein Geld im Ruhestand?</h1>
          <p className="mt-4 max-w-[22rem] text-[17px] leading-relaxed text-soft">Fünf kurze Schritte, dann siehst du es. Ohne Anmeldung, und deine Zahlen bleiben auf diesem Gerät.</p>
        </div>
        <div className="pointer-events-none relative min-h-[180px] flex-1" aria-hidden="true">
          <div className="absolute inset-0">
            <Ridge fan={scene.sim.fan} success={scene.sim.success} retireAge={67} bare />
          </div>
        </div>
        <div className="space-y-2 bg-[var(--ridge-near)] px-6 pb-[max(1.5rem,calc(env(safe-area-inset-bottom)+0.75rem))] pt-6">
          <Action onClick={() => go(1)}>Los geht’s</Action>
          <Action quiet onClick={onDone}>
            Erst mit Beispielzahlen ansehen
          </Action>
        </div>
      </div>
    );

  const who: Who[] = s.partner ? ["p1", "p2"] : ["p1"];
  const we = s.partner;
  const each = (render: (k: Who) => ReactNode) =>
    who.map((k, n) => (
      <section key={k} className={n ? "mt-5 border-t border-line pt-4" : ""}>
        {we && <h2 className="pb-1 font-display text-[18px] font-semibold">{k === "p1" ? "Du" : partnerName(s)}</h2>}
        {render(k)}
      </section>
    ));

  const steps: { title: string; text: string; keys: string[]; body: ReactNode }[] = [
    {
      title: "Für wen rechnest du?",
      text: "Zu zweit zählen ein gemeinsamer Topf und zwei Renten.",
      keys: who.map((k) => `${k}.age`),
      body: (
        <>
          <Choice
            label=""
            value={we ? "two" : "one"}
            options={[
              ["one", "Nur für mich"],
              ["two", "Zu zweit"],
            ]}
            onChange={(v) => replace(switchPartner(raw, v === "two"))}
          />
          <div className="h-3" />
          {each((k) => (
            <>
              {k === "p2" && <Name s={s} edit={edit} />}
              <Age s={s} k={k} edit={edit} />
            </>
          ))}
        </>
      ),
    },
    {
      title: we ? "Was verdient ihr?" : "Was verdienst du?",
      text: "Daraus ergibt sich die Rente. Was du nicht zur Hand hast, schätzt die App.",
      keys: who.map((k) => `${k}.salary`),
      body: each((k) => (
        <>
          <Salary s={s} k={k} edit={edit} />
          <KindOf s={s} k={k} edit={edit} />
          <Claim s={s} k={k} edit={edit} />
        </>
      )),
    },
    {
      title: we ? "Was legt ihr zurück?" : "Was legst du zurück?",
      text: "Alles, was für den Ruhestand gedacht ist. Den Notgroschen lass weg.",
      keys: who.flatMap((k) => [`${k}.capital`, `${k}.rate`]),
      body: each((k) => (
        <>
          <Savings s={s} k={k} edit={edit} />
          <Rate s={s} k={k} edit={edit} />
        </>
      )),
    },
    {
      title: we ? "Wie soll euer Ruhestand aussehen?" : "Wie soll dein Ruhestand aussehen?",
      text: "Rechne in heutigen Preisen und nach Steuern.",
      keys: ["retireAge", "wish"],
      body: (
        <>
          <Retire s={s} edit={edit} />
          <Wish s={s} edit={edit} />
        </>
      ),
    },
    {
      title: "Wie ist das Geld angelegt?",
      text: "Der Aktienanteil steuert Rendite und Risiko.",
      keys: ["stocks", "stocksLater"],
      body: (
        <>
          <Stocks s={s} edit={edit} />
          <Stocks s={s} edit={edit} later />
        </>
      ),
    },
  ];
  const now = steps[step - 1]!;
  const next = () => {
    edit.state({}, ...now.keys);
    if (step === steps.length) onDone();
    else go(step + 1);
  };

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-20 flex items-center gap-2 bg-bg px-3 pb-2 pt-[max(0.5rem,env(safe-area-inset-top))]">
        <button type="button" aria-label="Zurück" onClick={() => (step === 1 && again ? onDone() : go(step - 1))} className="grid h-11 w-11 place-items-center">
          <ChevronLeft className="h-6 w-6" strokeWidth={1.75} />
        </button>
        <div className="flex flex-1 gap-1.5 pr-3" role="img" aria-label={`Schritt ${step} von ${steps.length}`}>
          {steps.map((_, n) => (
            <span key={n} className={`h-1 flex-1 rounded-full ${n < step ? "bg-ink" : "bg-well"}`} />
          ))}
        </div>
      </header>
      <main className="flex-1 px-5 pb-6 pt-3" key={step}>
        <h1 className="text-balance font-display text-[28px] font-semibold leading-[1.1] tracking-[-0.02em]">{now.title}</h1>
        <p className="mb-5 mt-2 text-[16px] leading-snug text-soft">{now.text}</p>
        {now.body}
      </main>
      <div className="sticky bottom-0 z-20 bg-bg px-5 pb-[max(1rem,calc(env(safe-area-inset-bottom)+0.5rem))] pt-2">
        <Action onClick={next}>{step === steps.length ? "Ergebnis ansehen" : "Weiter"}</Action>
      </div>
    </div>
  );
}
