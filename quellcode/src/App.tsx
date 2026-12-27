import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { ChevronRight, Moon, RotateCcw, Sun } from "lucide-react";
import { SCENARIOS, computeAll, childPoints, fundEstimate, insuredToday, officialValues, outdated, type Inputs, type Person, type Settings } from "@/lib/pension";
import { coastAge, extraRateForTarget, levers, simulate } from "@/lib/sim";
import { coastText, hints, level, pct, phases, verdict } from "@/lib/verdict";
import { DEFAULT_STATE, fundIssue, inheritEntries, load, loadDark, pauseIssue, openCount, partnerName, problem, save, saveDark, settingsOf, switchPartner, toInputs, type Extra, type State } from "@/lib/state";
import { eur, nf } from "@/lib/format";
import { InfoProvider, InfoTip } from "@/components/Info";
import { NumberField } from "@/components/NumberField";
import { Card, Fold, FoldGroup, SafetyMeter, SliderField, StepperRow, TextField, Toggle, toneBar, toneText } from "@/components/ui";
import { ScenarioDetails } from "@/components/ScenarioDetails";
import { SafetyExplained, SafetyPanel } from "@/components/SafetyPanel";
import { CapitalChart } from "@/components/CapitalChart";

const REAL = SCENARIOS[1]!;
type Trial = { rate: number; retireAge: number; wish: number };

/** Ist das Erbe eingeschaltet, zählt es in jeder Zahl mit. "without" ist nur der Vergleichswert. */
function evaluate(inputs: Inputs) {
  const results = computeAll(inputs);
  const success = simulate(inputs, REAL).success;
  const without = inputs.inherit?.length ? simulate({ ...inputs, inherit: null }, REAL).success : null;
  return {
    inputs,
    results,
    success,
    without,
    v: verdict(results[1]!, success, inputs, without),
    l: level(success),
    coast: coastAge(inputs, REAL),
    levers: levers(inputs, REAL),
    extra: extraRateForTarget(inputs, REAL),
    ph: phases(inputs, REAL),
    others: [SCENARIOS[0]!, SCENARIOS[2]!].map((sc) => ({ sc, success: simulate(inputs, sc).success })),
  };
}

const info = {
  age: "Dein heutiges Alter in Jahren.",
  salary: "Bruttojahresgehalt heute, inklusive Bonus und Urlaubsgeld. Daraus ergibt sich, wie viel Rente mit jedem weiteren Arbeitsjahr dazukommt. Der Rechner nimmt an, dass das Gehalt mit dem Durchschnitt aller Löhne mitwächst.",
  ep: "Die Punkte, die du bisher für die gesetzliche Rente gesammelt hast. Sie stehen im jährlichen Brief „Renteninformation“ der Deutschen Rentenversicherung. Ein Punkt entspricht einem Jahr mit Durchschnittsverdienst.",
  capital: "Alles, was du für später angelegt hast: Depot, ETFs, Fonds, Tagesgeld. Nicht das selbst bewohnte Zuhause und nicht den Notgroschen.",
  rate: "Was du heute jeden Monat für später zurücklegst, zum Beispiel per Sparplan.",
  retire: "In diesem Alter hörst du auf zu arbeiten. Mit Partnerin oder Partner hören beide im selben Jahr auf.",
  wish: "So viel Geld soll im Ruhestand jeden Monat da sein, nach Steuern und in heutiger Kaufkraft. Mit Partnerin oder Partner: für beide zusammen, nicht je Person.",
  insured: "Ab 35 Versicherungsjahren kannst du die Rente schon ab 63 bekommen, mit Abschlag. Es zählen nicht nur Beitragsjahre, sondern auch Schule und Studium ab 17 (bis zu 8 Jahre) und Kindererziehung. Leer heißt: Der Rechner zählt jedes Jahr ab deinem 17. Geburtstag. Hattest du Lücken, trag die Zahl aus deinem Versicherungsverlauf ein, den es kostenlos bei der Deutschen Rentenversicherung gibt. Jahre bis zum Ruhestand zählt der Rechner selbst dazu. Jahre ganz ohne Gehalt zählen nur mit, wenn du Kindererziehung angegeben hast.",
  growth: "Viele sparen mehr, wenn das Gehalt steigt. Damit die Sparrate ihre Kaufkraft behält, müsste sie so stark steigen wie die Preise. Der Rechner nimmt dafür 2 % im Jahr an. Bleibt deine Sparrate immer gleich, trag 0 ein.",
};

/** Versorgungswerk statt gesetzlicher Rente, z. B. bei Anwältinnen, Ärzten oder Architekten. */
function FundFields({ x, p, st, set }: { x: Extra; p: Person; st: Settings; set: (v: Partial<Extra>) => void }) {
  const issue = fundIssue(x);
  const gain = x.fundPerYear ?? fundEstimate(p.salary, p.age, st);
  return (
    <div className="grid gap-2 sm:col-span-2">
      <Toggle
        label="Rente vom Versorgungswerk"
        hint="Nur für Berufe wie Anwältin, Arzt oder Architekt."
        info="Wer dort einzahlt, sammelt mit dem Gehalt keine Entgeltpunkte bei der gesetzlichen Rente. Stattdessen zählt die Rente vom Versorgungswerk. Was jedes weitere Arbeitsjahr bringt, schätzt die App aus dem Gehalt, nach den Regeln des Versorgungswerks der Anwälte und Steuerberater in Bayern. Andere Versorgungswerke rechnen anders. Den genauen Wert kannst du unter „Weitere Angaben“ eintragen. Die App nimmt an, dass diese Rente mit den Preisen steigt. Garantiert ist das nicht."
        checked={x.fundOn}
        onChange={(v) => set({ fundOn: v })}
      />
      {x.fundOn && (
        <div className="grid gap-3 rounded-xl bg-secondary p-3">
          <NumberField required label="Rente laut letzter Mitteilung" suffix="€ / Monat" dec={2} value={x.fundEarned} onChange={(v) => set({ fundEarned: v })} onClear={() => set({ fundEarned: null })} info="Das Versorgungswerk schickt jedes Jahr eine Mitteilung. Gemeint ist die bisher erreichte Monatsrente (brutto), oft Anwartschaft genannt. Nicht die Hochrechnung bis 67, sonst wird zu viel gerechnet. Steht dort ein Jahresbetrag, teile ihn durch 12." />
          <p className="text-sm">
            {x.fundPerYear === null ? "Aus dem Gehalt geschätzt: " : "Selbst eingetragen: "}
            Ein Arbeitsjahr bringt {x.fundPerYear === null ? "heute etwa " : ""}
            <strong>{eur(gain)}</strong> mehr Monatsrente{x.fundPerYear === null ? ", später etwas weniger" : ""}.
          </p>
          {issue && <p className="text-sm font-semibold text-mid">{issue}</p>}
        </div>
      )}
    </div>
  );
}

/** Seltene Angaben zum Versorgungswerk. Alle haben einen brauchbaren Standardwert. */
function FundMore({ x, ep, st, p, set, setEp }: { x: Extra; ep: number | null; st: Settings; p: Person; set: (v: Partial<Extra>) => void; setEp: (v: number) => void }) {
  return (
    <>
      <NumberField label="Versorgungswerk: Zuwachs pro Arbeitsjahr" suffix="€ / Monat" dec={2} placeholder={`geschätzt ${nf(fundEstimate(p.salary, p.age, st))}`} value={x.fundPerYear} onChange={(v) => set({ fundPerYear: v })} onClear={() => set({ fundPerYear: null })} info="Leer heißt: aus dem Gehalt geschätzt, mit jedem Jahr etwas weniger. Genauer geht es mit den letzten beiden Mitteilungen: neue Monatsrente minus alte. Diesen Wert nimmt die App dann für jedes weitere Jahr gleich an." />
      <NumberField label="Versorgungswerk: Rente beginnt mit" suffix="Jahren" value={x.fundStart} onChange={(v) => set({ fundStart: v })} info="Meist 67. Früher geht oft mit Abschlägen. Die rechnet die App nicht selbst aus, trag dann die gekürzten Beträge ein." />
      <SliderField label="Versorgungswerk: Abzüge" suffix="%" dec={0} min={0} max={50} step={1} value={x.fundDeduction} onChange={(v) => set({ fundDeduction: v })} info="Krankenkasse, Pflege und Steuern. Höher als bei der gesetzlichen Rente, weil gesetzlich Versicherte den Krankenkassenbeitrag hier allein tragen. 27 % sind eine grobe Annahme. Bei privater Krankenversicherung kann es ganz anders sein." />
      <NumberField label="Entgeltpunkte von früher" placeholder="keine" dec={2} value={ep} onChange={setEp} info="Nur falls vor dem Versorgungswerk schon in die gesetzliche Rente eingezahlt wurde. Das zählt nur, wenn dort insgesamt mindestens 5 Beitragsjahre zusammenkommen. Sonst leer lassen." />
    </>
  );
}

function PersonCore({ s, k, patch, done, setExtra }: { s: State; k: "p1" | "p2"; patch: (p: Partial<Person>) => void; done: (f: string) => void; setExtra: (v: Partial<Extra>) => void }) {
  const p = s[k];
  const x = k === "p1" ? s.x1 : s.x2;
  const f = (name: string) => ({ onDone: () => done(`${k}.${name}`), example: !s.edited.includes(`${k}.${name}`) });
  return (
    <>
      <NumberField label="Alter" suffix="Jahre" value={p.age} onChange={(v) => patch({ age: v })} info={k === "p1" ? info.age : undefined} {...f("age")} />
      <NumberField label="Bruttojahresgehalt" suffix="€" value={p.salary} onChange={(v) => patch({ salary: v })} info={info.salary} {...f("salary")} />
      {k === "p2" && <FundFields x={x} p={p} st={settingsOf(s)} set={setExtra} />}
      {!x.fundOn && <NumberField label="Entgeltpunkte bisher" dec={2} value={p.ep} onChange={(v) => patch({ ep: v })} info={info.ep} {...f("ep")} />}
      <NumberField label="Vorhandenes Kapital" suffix="€" value={p.capital} onChange={(v) => patch({ capital: v })} info={info.capital} {...f("capital")} />
      <NumberField label="Sparrate im Monat" suffix="€" value={p.rate} onChange={(v) => patch({ rate: v })} info={info.rate} {...f("rate")} />
    </>
  );
}

/** Freiwillige Angaben einer Person unter "Weitere Angaben". */
function PersonMore({ s, k, patch, done, set }: { s: State; k: "p1" | "p2"; patch: (p: Partial<Person>) => void; done: (f: string) => void; set: (v: Partial<Extra>) => void }) {
  const p = s[k];
  const x = k === "p1" ? s.x1 : s.x2;
  const st = settingsOf(s);
  const years = Math.max(0, s.retireAge - s.p1.age);
  const later = Math.min(10, years);
  return (
    <>
      <div>
        <NumberField label="Sparrate jedes Jahr erhöhen um" suffix="%" dec={1} value={p.growth} onChange={(v) => patch({ growth: v })} info={info.growth} />
        {p.rate > 0 && later > 0 && (
          <p className="mt-1 text-sm text-muted-foreground">
            {p.growth > 0
              ? `Aus ${eur(p.rate)} im Monat werden in ${later === 1 ? "einem Jahr" : `${later} Jahren`} ${eur(p.rate * Math.pow(1 + p.growth / 100, later))}.`
              : `Es bleibt bei ${eur(p.rate)} im Monat.`}
          </p>
        )}
      </div>
      {!x.fundOn && (
        <NumberField label="Versicherungsjahre bisher" suffix="Jahre" placeholder={`geschätzt ${nf(insuredToday({ ...p, insuredYears: null }))}`} value={p.insuredYears ?? null} onChange={(v) => patch({ insuredYears: Math.min(60, v) })} onClear={() => patch({ insuredYears: null })} info={info.insured} />
      )}
      <ExtraFields x={x} p={p} stopAge={p.age + years} set={set} points={childPoints(toInputs(s)[k], st)} />
      {k === "p1" && <FundFields x={x} p={p} st={st} set={set} />}
      {x.fundOn && (
        <FundMore
          x={x}
          p={p}
          st={st}
          set={set}
          ep={s.edited.includes(`${k}.ep`) ? p.ep : null}
          setEp={(v) => {
            patch({ ep: v });
            done(`${k}.ep`);
          }}
        />
      )}
    </>
  );
}

function PartnerCard({ s, set, patch, done, setExtra }: { s: State; set: (p: Partial<State>) => void; patch: (p: Partial<Person>) => void; done: (f: string) => void; setExtra: (v: Partial<Extra>) => void }) {
  return (
    <Card>
      <Toggle
        label="Mit Partnerin oder Partner"
        info="Ihr rechnet mit einem gemeinsamen Topf und hört im selben Jahr auf zu arbeiten. Die Rente beginnt je Person im eigenen Alter."
        checked={s.partner}
        onChange={(on) => set(switchPartner(s, on))}
      />
      {s.partner && (
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <div className="grid gap-3 rounded-xl bg-secondary p-3 sm:col-span-2">
            <p className="text-base font-semibold">Wie viel braucht ihr zusammen im Monat?</p>
            <NumberField
              required
              label="Wunsch-Einkommen für beide"
              suffix="€ / Monat"
              placeholder={`bisher ${nf(s.wishSingle ?? s.wish)} für dich`}
              value={s.wishPending ? null : s.wish}
              onChange={(v) => set({ wish: v, wishPending: false, edited: [...new Set([...s.edited, "p1.wish"])] })}
              onClear={() => set({ wishPending: true })}
              info={info.wish}
            />
          </div>
          <TextField label="Name (freiwillig)" placeholder="Partner/in" value={s.name2} onChange={(v) => set({ name2: v })} />
          <PersonCore s={s} k="p2" patch={patch} done={done} setExtra={setExtra} />
        </div>
      )}
    </Card>
  );
}

/** Elternzeit, Teilzeit und Kindererziehung einer Person. */
function ExtraFields({ x, p, stopAge, set, points }: { x: Extra; p: Person; stopAge: number; set: (v: Partial<Extra>) => void; points: number }) {
  const issue = pauseIssue(x, p.age, stopAge);
  return (
    <div className="grid gap-2 sm:col-span-2">
      <Toggle
        label="Elternzeit oder Teilzeit geplant"
        hint="Weniger Gehalt oder Sparen für ein paar Jahre."
        info="Gilt auch für eine Auszeit. In diesen Jahren rechnet der Rechner mit dem Gehalt und der Sparrate, die du hier einträgst. Das senkt die Rente und das Ersparte. Danach geht es mit deinen normalen Werten weiter."
        checked={x.pauseOn}
        onChange={(v) => set({ pauseOn: v })}
      />
      {x.pauseOn && (
        <div className="grid gap-3 rounded-xl bg-secondary p-3">
          <div className="grid grid-cols-2 gap-3">
            <NumberField required label="Von Alter" value={x.from} onChange={(v) => set({ from: v })} onClear={() => set({ from: null })} />
            <NumberField required label="Bis Alter" value={x.to} onChange={(v) => set({ to: v })} onClear={() => set({ to: null })} />
          </div>
          <NumberField required label="Bruttojahresgehalt in dieser Zeit" suffix="€" value={x.salary} onChange={(v) => set({ salary: v })} onClear={() => set({ salary: null })} />
          <NumberField required label="Sparrate in dieser Zeit" suffix="€ / Monat" value={x.rate} onChange={(v) => set({ rate: v })} onClear={() => set({ rate: null })} />
          {issue && <p className="text-sm font-semibold text-mid">{issue}</p>}
        </div>
      )}
      <Toggle
        label="Rentenpunkte für Kinder"
        hint="Bis zu 3 Punkte je Kind, nur für einen Elternteil."
        info="Für jedes Kind ab Jahrgang 1992 gibt es bis zu 3 Entgeltpunkte, aber immer nur für einen Elternteil gleichzeitig. Wer schon gut verdient, bekommt weniger, weil es eine Obergrenze gibt. Bitte nur Kinder zählen, deren Erziehungszeit noch nicht in der Renteninformation steht."
        checked={x.childrenOn}
        onChange={(v) => set({ childrenOn: v })}
      />
      {x.childrenOn && (
        <div className="grid gap-2 rounded-xl bg-secondary p-3">
          <NumberField required label="Kinder, die noch nicht angerechnet sind" value={x.children} onChange={(v) => set({ children: Math.min(12, v) })} onClear={() => set({ children: null })} />
          <p className="text-sm">
            {x.children && points < 0.05 ? (
              "Bringt hier keine Punkte. Mit diesem Gehalt ist die Obergrenze schon erreicht."
            ) : x.children ? (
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
  return (
    <Card>
      <Toggle
        label="Erbe einrechnen"
        info="Ist der Schalter an, zählt das Erbe in allen Ergebnissen mit. Ist er aus, spielt es keine Rolle. Trag je Person nur den eigenen Anteil ein, nach Steuern und in heutiger Kaufkraft, und schätze lieber vorsichtig. Wer nichts erbt, lässt die Felder leer. Eine Immobilie zählt nur, wenn du sie verkaufen würdest. Der Rechner nimmt an, dass du das Geld komplett anlegst."
        checked={s.inheritOn}
        onChange={(v) => set({ inheritOn: v })}
      />
      {s.inheritOn && (
        <div className="mt-3 grid gap-3">
          {inheritEntries(s).map((x) => {
            const own = x.who === 1;
            const amount = own ? "inheritAmount" : "inherit2Amount";
            const age = own ? "inheritAge" : "inherit2Age";
            return (
              <div key={x.who} className="grid gap-3">
                {s.partner && <h3 className="text-base font-bold">{own ? "Dein Erbe" : `Erbe von ${partnerName(s)}`}</h3>}
                <NumberField required={x.missing} label={own ? "Betrag, dein Anteil" : "Betrag, eigener Anteil"} suffix="€" placeholder={s.partner && !x.missing ? "keins" : undefined} value={x.amount} onChange={(v) => set({ [amount]: v })} onClear={() => set({ [amount]: null })} />
                <NumberField required={x.missing} label={own ? "Dein Alter dabei" : `Alter von ${partnerName(s)} dabei`} suffix="Jahre" value={x.age} onChange={(v) => set({ [age]: v })} onClear={() => set({ [age]: null })} />
                {x.issue && <p className="text-sm font-semibold text-mid">{x.issue}</p>}
              </div>
            );
          })}
        </div>
      )}
    </Card>
  );
}

export default function App() {
  const [s, setS] = useState<State>(load);
  const [dark, setDark] = useState(loadDark);
  const [askReset, setAskReset] = useState(false);
  /** Werte vor dem Ausprobieren, damit man zurückkann. */
  const [before, setBefore] = useState<Trial | null>(null);
  const order = useRef<string[]>(["work", "save", "spend"]);
  const [showBar, setShowBar] = useState(false);
  const top = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLButtonElement>(null);

  useEffect(() => save(s), [s]);
  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", dark ? "#071718" : "#fbf9f3");
    saveDark(dark);
  }, [dark]);
  // Sobald die Überschrift des Urteils oben verschwindet, übernimmt die Leiste.
  useEffect(() => {
    if (!top.current) return;
    const o = new IntersectionObserver(([x]) => setShowBar(!x!.isIntersecting && x!.boundingClientRect.top < 40), {
      rootMargin: "-8px 0px 0px 0px",
    });
    o.observe(top.current);
    return () => o.disconnect();
  }, []);
  // Bei offener Tastatur verschiebt iOS den sichtbaren Ausschnitt. Die Leiste wandert mit.
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const place = () => {
      if (bar.current) bar.current.style.transform = `translateY(${Math.max(0, vv.offsetTop)}px)`;
    };
    place();
    vv.addEventListener("scroll", place);
    vv.addEventListener("resize", place);
    return () => {
      vv.removeEventListener("scroll", place);
      vv.removeEventListener("resize", place);
    };
  }, [showBar]);

  const set = (p: Partial<State>) => setS((x) => ({ ...x, ...p }));
  const person = (k: "p1" | "p2") => (p: Partial<Person>) => {
    if (k === "p1") setBefore(null);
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

  const open = openCount(s);
  /** Noch gar nichts eingetragen. */
  const example = !s.edited.length && !s.partner && !s.inheritOn;
  const [more, setMore] = useState(0);
  /** Springt zum nächsten offenen Feld, notfalls in den eingeklappten Bereich. */
  const nextOpen = () => {
    const go = () => {
      const el = document.querySelector<HTMLInputElement>("input[data-open]");
      if (!el) return false;
      el.focus({ preventScroll: true });
      el.scrollIntoView({ block: "center" });
      return true;
    };
    if (go()) return;
    setMore((n) => n + 1);
    window.setTimeout(go, 80);
  };

  const now: Trial = { rate: s.p1.rate, retireAge: s.retireAge, wish: s.wish };
  const apply = (t: Trial) =>
    setS((x) => ({ ...x, retireAge: t.retireAge, wish: t.wish, p1: { ...x.p1, rate: t.rate } }));
  const attempt = (p: Partial<Trial>) => {
    if (before === null) setBefore(now);
    apply({ ...now, ...p });
  };
  const changed = before !== null && (before.rate !== now.rate || before.retireAge !== now.retireAge || before.wish !== now.wish);
  // Wichtigster Hebel zuerst. Beim Ausprobieren bleibt die Reihenfolge stehen, damit nichts unter dem Finger springt.
  if (!before && e && !issue) {
    const keys = e.levers.map((x) => x.key);
    order.current = [...keys, ...["work", "save", "spend"].filter((k) => !keys.includes(k))];
  }
  const ok = !issue && e;

  return (
    <InfoProvider>
      {showBar && (
        <button
          ref={bar}
          type="button"
          onClick={() => window.scrollTo({ top: 0 })}
          className="fixed inset-x-0 top-0 z-40 bg-card pt-[env(safe-area-inset-top)] shadow-bar"
        >
          <span className="mx-auto flex min-h-12 max-w-2xl items-center justify-between gap-3 px-4 text-base font-bold">
            <span className={`text-left ${ok ? toneText[e.v.tone] : ""}`}>{ok ? e.v.title : "Angaben fehlen"}</span>
            {ok && <span className="shrink-0 tabular-nums">{pct(e.success)} von 100</span>}
          </span>
          <span aria-hidden="true" className="block h-1 bg-secondary">
            {ok && <span className={`block h-full transition-[width] duration-200 ${toneBar[e.v.tone]}`} style={{ width: `${pct(e.success)}%` }} />}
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
            <p className="mb-3 text-base">Alle Eingaben löschen und neu beginnen?</p>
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
          <section aria-live="polite" className="rounded-2xl border border-border bg-card p-4 shadow-card">
            <div ref={top}>
              {!ok ? (
                <p className="text-lg font-semibold">{issue ?? "Rechnet …"}</p>
              ) : (
                <p className={`font-display text-[30px] font-extrabold leading-tight tracking-tight ${toneText[e.v.tone]}`}>{e.v.title}</p>
              )}
            </div>
            {ok && (
              <>
                <p className="mt-1 text-pretty text-base">{e.v.text}</p>
                <div className="mt-3 border-t border-border">
                  <div className="flex min-h-12 items-center justify-between gap-2">
                    <span className="flex items-center text-base">
                      Wie sicher?
                      <InfoTip title="Wie sicher ist das?" text={<SafetyExplained />} />
                    </span>
                    <span className="text-right text-base font-bold">
                      {e.l.word}
                    </span>
                  </div>
                  <SafetyMeter value={e.success} tone={e.l.tone} />
                  <p className="pb-3 text-base">
                    In <strong>{pct(e.success)} von 100</strong> Fällen reicht das Geld.
                  </p>
                  <div className="flex min-h-12 items-center justify-between gap-2 border-t border-border">
                    <span className="flex items-center text-base">
                      So lange sparen
                      <InfoTip title="So lange sparen" text="Bis zu diesem Alter musst du noch etwas zurücklegen. Danach kannst du damit aufhören, und die Planung bleibt trotzdem solide (mindestens 85 von 100). Das Geld arbeitet bis zum Ruhestand weiter. „Bis zum Ruhestand“ heißt: Früher aufhören geht mit deinen Zahlen nicht." />
                    </span>
                    <span className="text-right text-base font-bold">{coastText(e.coast, e.inputs)}</span>
                  </div>
                  {e.without !== null && (
                    <div className="flex min-h-12 items-center justify-between gap-2 border-t border-border text-base">
                      <span>Zum Vergleich ohne Erbe</span>
                      <span className="text-right font-bold">{pct(e.without)} von 100</span>
                    </div>
                  )}
                  {e.ph.length > 1 && (
                    <div className="border-t border-border pt-3 text-base">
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
            {open > 0 && !example && (
              <button type="button" onClick={nextOpen} className="-mb-2 flex min-h-12 w-full items-center justify-between border-t border-border text-left text-base font-semibold text-primary">
                <span>{open === 1 ? "Noch 1 Angabe offen" : `Noch ${open} Angaben offen`}</span>
                <ChevronRight aria-hidden="true" className="h-5 w-5" />
              </button>
            )}
          </section>

          <Card>
            <h2 className="text-lg font-extrabold">{ok && e.l.tone === "good" ? "Was würde noch mehr bringen?" : "Was hilft am meisten?"}</h2>
            <p className="text-sm text-muted-foreground">In so vielen von 100 Fällen reicht es dann</p>
            <div className="mt-1 divide-y divide-border">
              {order.current.map((k) => {
                const x = ok ? e.levers.find((l) => l.key === k) : undefined;
                const effect = x && ok && (
                  <span className="whitespace-nowrap tabular-nums">
                    {x.label}: {pct(e.success)} <span aria-label="auf">→</span>{" "}
                    <strong className={toneText[level(x.success).tone]}>{pct(x.success)}</strong>
                  </span>
                );
                if (k === "work")
                  return (
                    <StepperRow key={k} label="Ruhestand mit" unit="Jahre" step={1} value={s.retireAge} min={Math.max(30, s.p1.age)} max={Math.max(30, Math.min(80, s.endAge - 1))} effect={effect} onChange={(v) => attempt({ retireAge: v })} />
                  );
                if (k === "save")
                  return (
                    <StepperRow key={k} label={s.partner ? "Deine Sparrate" : "Sparrate"} unit="€" step={50} value={s.p1.rate} min={0} max={20000} effect={effect} onChange={(v) => attempt({ rate: v })} />
                  );
                if (s.partner && s.wishPending) return null;
                return (
                  <StepperRow key={k} label={s.partner ? "Ihr braucht" : "Du brauchst"} unit="€" step={100} value={s.wish} min={100} max={50000} effect={effect} onChange={(v) => attempt({ wish: v })} />
                );
              })}
            </div>
            {ok && e.extra !== 0 && e.inputs.years > 0 && (
              <p className="border-t border-border pt-3 text-base">
                {e.extra === null ? (
                  "Nur mit mehr Sparen wird die Planung nicht mehr solide."
                ) : (
                  <>
                    Solide wird es mit <strong>{eur(e.extra)} mehr</strong> im Monat.
                  </>
                )}
              </p>
            )}
            {changed && before && (
              <button
                type="button"
                className="mt-2 min-h-11 w-full rounded-xl border border-border px-3 py-2 text-base font-semibold text-primary"
                onClick={() => {
                  apply(before);
                  setBefore(null);
                }}
              >
                Zurück zu meinen Werten
              </button>
            )}
          </Card>

          {example && (
            <div className="grid gap-1.5">
              <button
                type="button"
                onClick={() => document.getElementById("eingaben")?.scrollIntoView()}
                className="h-13 rounded-xl bg-primary text-base font-bold text-primary-foreground"
              >
                Meine Zahlen eintragen
              </button>
              <p className="text-center text-sm text-muted-foreground">Bis dahin rechnet die App mit einem Beispiel.</p>
            </div>
          )}

          <Card id="eingaben">
            <h2 className="text-lg font-extrabold">Meine Zahlen</h2>
            {open > 0 && <p className="text-sm text-muted-foreground">Graue Zahlen antippen und ändern.</p>}
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <PersonCore s={s} k="p1" patch={person("p1")} done={done} setExtra={extra("x1")} />
              <NumberField label="Ruhestand mit" suffix="Jahren" value={s.retireAge} onChange={(v) => { setBefore(null); set({ retireAge: v }); }} info={info.retire} onDone={() => done("p1.retire")} example={!s.edited.includes("p1.retire")} />
              {/* Mit Partner/in steht das gemeinsame Wunsch-Einkommen in deren Karte. */}
              {!s.partner && (
                <NumberField label="Wunsch-Einkommen im Ruhestand" suffix="€ / Monat" value={s.wish} onChange={(v) => { setBefore(null); set({ wish: v }); }} info={info.wish} onDone={() => done("p1.wish")} example={!s.edited.includes("p1.wish")} />
              )}
            </div>
            {ok && hints(e.inputs, partnerName(s)).map((h) => (
              <p key={h} className="mt-3 rounded-xl bg-mid-soft px-3 py-2 text-sm">
                {h}
              </p>
            ))}
          </Card>

          <PartnerCard s={s} set={(p) => { setBefore(null); set(p); }} patch={person("p2")} done={done} setExtra={extra("x2")} />

          <InheritCard s={s} set={set} />

          <FoldGroup>
          <Fold title="Weitere Angaben" force={more}>
            <p className="mb-3 text-sm text-muted-foreground">Alles freiwillig. Ohne Änderung rechnet die App mit üblichen Annahmen.</p>
            <div className="grid gap-3 sm:grid-cols-2">
              <NumberField label="Geld soll reichen bis" suffix="Jahre" value={s.endAge} onChange={(v) => set({ endAge: v })} info="Bis zu diesem Alter soll das Geld reichen. Plane lieber großzügig: Viele leben länger als der Durchschnitt." />
              <NumberField label="Weitere Einkünfte im Ruhestand" suffix="€ / Monat" value={s.otherIncome} onChange={(v) => set({ otherIncome: v })} info="Regelmäßige Einnahmen neben der gesetzlichen Rente, zum Beispiel Betriebsrente oder Miete. In heutiger Kaufkraft und nach Steuern." />
              {s.partner && <h3 className="mt-2 border-t border-border pt-4 text-base font-bold sm:col-span-2">Du</h3>}
              <PersonMore s={s} k="p1" patch={person("p1")} done={done} set={extra("x1")} />
              {s.partner && (
                <>
                  <h3 className="mt-2 border-t border-border pt-4 text-base font-bold sm:col-span-2">{partnerName(s)}</h3>
                  <PersonMore s={s} k="p2" patch={person("p2")} done={done} set={extra("x2")} />
                </>
              )}
              <h3 className="mt-2 border-t border-border pt-4 text-base font-bold sm:col-span-2">Kosten und Abzüge</h3>
              <SliderField label="Fondskosten pro Jahr" suffix="%" min={0} max={2} step={0.01} value={s.ter} onChange={(v) => set({ ter: v })} info="Laufende Kosten deiner Fonds (TER). Breite ETFs liegen oft um 0,2 %, aktive Fonds deutlich höher." />
              <SliderField label="Abzüge von der gesetzlichen Rente" suffix="%" dec={0} min={0} max={40} step={1} value={s.deductions} onChange={(v) => set({ deductions: v })} info="Kranken- und Pflegeversicherung sowie Steuern auf die Rente. 18 % sind eine grobe Annahme, im Einzelfall kann es deutlich abweichen." />
            </div>
          </Fold>

          <Fold title="Steuern">
            <Toggle label="Steuer auf Kursgewinne" info="25 % plus Solidaritätszuschlag, zusammen 26,375 %. Der Freibetrag von 1.000 € pro Person und Jahr ist eingerechnet. Das setzt voraus, dass du ihn jedes Jahr ausschöpfst. Gewinne, die heute schon in deinem Depot stecken, zählen hier nicht mit. Die Steuer darauf fällt also zusätzlich an." checked={s.kest} onChange={(v) => set({ kest: v })} />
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
              <NumberField label="Frühester Rentenbeginn" suffix="Jahre" value={st.fruehesterRentenbeginn} onChange={setting("fruehesterRentenbeginn")} info="Heute 63, aber nur mit 35 Versicherungsjahren. Mit weniger beginnt die Rente im Rechner automatisch ohne Abschlag zur Regelaltersgrenze. Die Bundesregierung plant 64 ab 2032. Stand Dezember 2026 ist das noch kein Gesetz." />
              <NumberField label="Sparerpauschbetrag" suffix="€ / Jahr" value={st.sparerpauschbetrag} onChange={setting("sparerpauschbetrag")} info="Steuerfreier Betrag für Kapitalerträge pro Person und Jahr." />
            </div>
            {Object.keys(s.overrides).length > 0 && (
              <button type="button" className="mt-3 h-12 w-full rounded-xl border border-border text-base font-semibold" onClick={() => set({ overrides: {} })}>
                Wieder amtliche Werte nutzen
              </button>
            )}
          </Fold>
          </FoldGroup>

          {outdated() && <p className="rounded-2xl bg-mid-soft px-4 py-3 text-base">{outdated()}</p>}

          {ok && (
            <>
              <h2 className="mt-3 text-lg font-extrabold">Genauer hinsehen</h2>
              <FoldGroup>
              <Fold title="Realistisch gerechnet" note={`${pct(e.success)} von 100`} noteTone={level(e.success).tone}>
                <ScenarioDetails inputs={e.inputs} sc={REAL} />
                <h4 className="mt-4 border-t border-border pt-4 text-base font-bold">So sicher ist das</h4>
                <SafetyPanel inputs={e.inputs} setSdAcc={(v) => set({ mcSdAcc: v })} setSdWd={(v) => set({ mcSdWd: v })} />
              </Fold>
              {e.others.map(({ sc, success }) => (
                <Fold key={sc.key} title={sc.key === "vorsichtig" ? "Vorsichtig gerechnet" : "Zuversichtlich gerechnet"} note={`${pct(success)} von 100`} noteTone={level(success).tone}>
                  <ScenarioDetails inputs={e.inputs} sc={sc} />
                </Fold>
              ))}
              <Fold title="Vermögensverlauf">
                <CapitalChart inputs={e.inputs} results={e.results} />
              </Fold>
              </FoldGroup>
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
