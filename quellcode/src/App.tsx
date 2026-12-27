import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { Mountain, SlidersHorizontal } from "lucide-react";
import { fast, slow, type Slow } from "@/lib/evaluate";
import { pct } from "@/lib/verdict";
import { DEFAULT_STATE, fix, householdRate, load, loadLight, openItems, save, saveLight, withTotalRate, type PersonState, type State, type Tab } from "@/lib/state";
import type { Lever } from "@/lib/sim";
import { SheetProvider, useSheet } from "@/components/Sheet";
import { Result } from "@/views/Result";
import { Inputs } from "@/views/Inputs";
import { Start } from "@/views/Start";
import { Action, toneText } from "@/views/details";
import type { Edit } from "@/views/fields";

/** Farbe von --bg in styles.css. Das iPhone färbt damit die Statusleiste. */
const BAR = { dark: "#0f1526", light: "#f3f6fa" };

/** Werte, die sich auf dem Startbild ausprobieren lassen. */
type Own = Pick<State, "retireAge" | "endAge" | "changeAge" | "wish" | "mood" | "known"> & { rates: [number, number] };
const own = (s: State): Own => ({
  retireAge: s.retireAge,
  endAge: s.endAge,
  changeAge: s.changeAge,
  wish: s.wish,
  mood: s.mood,
  known: s.known,
  rates: [s.p1.rate, s.p2.rate],
});

function useMedia(query: string) {
  const [match, setMatch] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const m = window.matchMedia(query);
    const on = () => setMatch(m.matches);
    on();
    m.addEventListener("change", on);
    return () => m.removeEventListener("change", on);
  }, [query]);
  return match;
}

/** Rechnet erst, wenn kurz nichts mehr gezogen wird. So lange bleibt der letzte Stand stehen. */
function useSlow(s: State): { q: Slow | null; settled: boolean } {
  const [done, setDone] = useState<{ s: State; q: Slow } | null>(null);
  useEffect(() => {
    const t = window.setTimeout(() => setDone({ s, q: slow(s) }), done ? 160 : 0);
    return () => clearTimeout(t);
    // Nur neue Eingaben lösen eine neue Rechnung aus.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s]);
  return { q: done?.q ?? null, settled: done?.s === s };
}

function Shell() {
  const [s, setS] = useState<State>(load);
  const [light, setLight] = useState(loadLight);
  const [view, setView] = useState<"result" | "inputs">("result");
  const [tab, setTab] = useState<Tab>("p1");
  const [guided, setGuided] = useState<"first" | "again" | null>(s.ready ? null : "first");
  const [mine, setMine] = useState<Own | null>(null);
  const wide = useMedia("(min-width: 900px)");
  const { show, close } = useSheet();

  // Speichern: kurz gebündelt, beim Verlassen sofort.
  const latest = useRef(s);
  latest.current = s;
  useEffect(() => {
    const t = window.setTimeout(() => save(s), 250);
    return () => clearTimeout(t);
  }, [s]);
  useEffect(() => {
    const now = () => save(latest.current);
    window.addEventListener("pagehide", now);
    document.addEventListener("visibilitychange", now);
    return () => {
      window.removeEventListener("pagehide", now);
      document.removeEventListener("visibilitychange", now);
    };
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle("light", light);
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", light ? BAR.light : BAR.dark);
    saveLight(light);
  }, [light]);

  // Regler folgen dem Finger sofort, die Rechnung kommt im selben Atemzug hinterher.
  const calm = useDeferredValue(s);
  const f = useMemo(() => fast(calm), [calm]);
  const { q, settled } = useSlow(s);

  const confirm = (known: string[], keys: string[]) => (keys.every((k) => known.includes(k)) ? known : [...new Set([...known, ...keys])]);
  const makeEdit = useCallback(
    (before: () => void): Edit => ({
      state: (patch, ...keys) => {
        before();
        setS((x) => fix({ ...x, ...patch, known: confirm(x.known, keys) }));
      },
      person: (k, patch: Partial<PersonState>, ...keys) => {
        before();
        setS((x) => fix({ ...x, [k]: { ...x[k], ...patch }, known: confirm(x.known, keys) }));
      },
    }),
    [],
  );
  const edit = useMemo(() => makeEdit(() => setMine(null)), [makeEdit]);
  const attempt = useMemo(() => makeEdit(() => setMine((m) => m ?? own(latest.current))), [makeEdit]);
  const setTotalRate = (total: number) => {
    setMine((m) => m ?? own(s));
    setS((x) => withTotalRate(x, total));
  };
  const undo = () => {
    if (!mine) return;
    const { rates, ...rest } = mine;
    setS((x) => fix({ ...x, ...rest, p1: { ...x.p1, rate: rates[0] }, p2: { ...x.p2, rate: rates[1] } }));
    setMine(null);
  };
  const changed = mine !== null && JSON.stringify({ ...own(s), known: 0 }) !== JSON.stringify({ ...mine, known: 0 });
  const onTry = (l: Lever) => {
    if (l.key === "work") attempt.state({ retireAge: s.retireAge + l.step });
    if (l.key === "spend") attempt.state({ wish: s.wish - l.step });
    if (l.key === "save") setTotalRate(householdRate(s) + l.step);
  };

  const go = (v: "result" | "inputs") => {
    setView(v);
    window.scrollTo({ top: 0 });
  };
  const jump = () => {
    const next = openItems(s)[0];
    if (!next) return;
    setTab(next.tab);
    setView("inputs");
    window.setTimeout(() => document.getElementById(next.key)?.scrollIntoView({ block: "center" }), 60);
  };

  // Einmaliger Hinweis für alle, deren Zahlen aus der Vorgängerversion stammen.
  const told = useRef(false);
  useEffect(() => {
    if (!s.news || told.current) return;
    told.current = true;
    const seen = () => setS((x) => ({ ...x, news: false }));
    seen();
    show({
      title: "Neu gestaltet und genauer gerechnet",
      body: (
        <>
          <p>Deine Eingaben sind noch da. Das Ergebnis kann sich trotzdem geändert haben, denn die App rechnet jetzt mit:</p>
          <ul className="list-disc space-y-1.5 pl-5">
            <li>Krankenversicherung, bis die Rente beginnt</li>
            <li>Aktienanteil: steuert Rendite und Risiko zusammen</li>
            <li>Versorgungswerk: steigt 1,5 % im Jahr statt mit den Preisen</li>
            <li>Steuer erst beim Verkauf</li>
          </ul>
          <p>Stell als Erstes ein, wie viel in Aktien steckt. Das bewegt das Ergebnis stark.</p>
          <Action
            onClick={() => {
              close();
              setTab("assume");
              go("inputs");
            }}
          >
            Aktienanteil einstellen
          </Action>
          <Action quiet onClick={close}>
            Später
          </Action>
        </>
      ),
    });
  }, [s.news, show, close]);

  if (guided)
    return (
      <div className="app mx-auto max-w-[520px]" data-tone={f.tone}>
        <Start
          s={s}
          edit={edit}
          replace={setS}
          again={guided === "again"}
          onDone={() => {
            setS((x) => ({ ...x, ready: true }));
            setGuided(null);
            go("result");
          }}
        />
      </div>
    );

  const result = (
    <Result s={s} f={f} q={q} settled={settled} attempt={attempt} setTotalRate={setTotalRate} onTry={onTry} onUndo={changed ? undo : null} onOpenItems={jump} />
  );
  const inputs = (
    <Inputs
      s={s}
      f={f}
      edit={edit}
      replace={(next) => {
        setMine(null);
        setS(next);
      }}
      tab={tab}
      setTab={(t) => {
        setTab(t);
        if (!wide) window.scrollTo({ top: 0 });
      }}
      light={light}
      setLight={setLight}
      onRestart={() => {
        setGuided("again");
        window.scrollTo({ top: 0 });
      }}
      onReset={() => {
        setS(DEFAULT_STATE);
        setMine(null);
        setGuided("first");
        window.scrollTo({ top: 0 });
      }}
    />
  );

  if (wide)
    return (
      <div className="app mx-auto grid max-w-[1040px] grid-cols-2 gap-10 px-6" data-tone={f.tone} style={{ "--mini": "0px" } as CSSProperties}>
        <div className="sticky top-0 h-dvh max-h-[900px] overflow-y-auto">{result}</div>
        <div className="min-h-dvh border-l border-line pl-6 pt-4">{inputs}</div>
      </div>
    );

  return (
    <div className="app mx-auto max-w-[520px]" data-tone={f.tone} style={{ "--mini": "calc(max(0px, env(safe-area-inset-top)) + 60px)" } as CSSProperties}>
      <div className="flex min-h-dvh flex-col pb-[calc(56px+env(safe-area-inset-bottom))]">
        {view === "result" ? (
          <div className="flex flex-1 flex-col [&>div]:flex-1">{result}</div>
        ) : (
          <>
            <button type="button" onClick={() => go("result")} aria-label={`${f.title}, ${pct(f.sim.success)} von 100. Zum Ergebnis`} className="sticky top-0 z-30 block w-full bg-bg pt-[env(safe-area-inset-top)] text-left">
              <span className="flex h-[58px] items-center justify-between gap-3 px-5">
                <span className="min-w-0 truncate font-display text-[17px] font-semibold tracking-tight">{f.title}</span>
                <span className={`shrink-0 font-display text-[30px] font-medium leading-none tracking-[-0.03em] ${toneText[f.tone]}`}>{pct(f.sim.success)}</span>
              </span>
              <span className="block h-[2px] bg-well">
                <span className="block h-full bg-glow transition-[width] duration-200" style={{ width: `${pct(f.sim.success)}%` }} />
              </span>
            </button>
            {inputs}
          </>
        )}
      </div>
      <nav aria-label="Ansicht" className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-panel pb-[env(safe-area-inset-bottom)]">
        <div className="mx-auto flex h-14 max-w-[520px]">
          {(
            [
              ["result", "Ergebnis", Mountain],
              ["inputs", "Angaben", SlidersHorizontal],
            ] as const
          ).map(([v, name, Icon]) => (
            <button key={v} type="button" aria-current={view === v ? "page" : undefined} onClick={() => go(v)} className={`flex flex-1 items-center justify-center gap-2 text-[15px] ${view === v ? "font-semibold" : "text-soft"}`}>
              <Icon className="h-5 w-5" strokeWidth={view === v ? 2 : 1.6} />
              {name}
            </button>
          ))}
        </div>
      </nav>
    </div>
  );
}

export default function App() {
  return (
    <SheetProvider>
      <Shell />
    </SheetProvider>
  );
}
