import { ChevronRight, Info, Undo2 } from "lucide-react";
import type { Fast, Slow } from "@/lib/evaluate";
import { SCALES } from "@/lib/scale";
import { householdRate, openItems, partnerName, type State } from "@/lib/state";
import { coastWords, leverText, pct } from "@/lib/verdict";
import type { Lever } from "@/lib/sim";
import { eur } from "@/lib/format";
import { Slider } from "@/components/fields";
import { Monthly } from "@/components/Monthly";
import { RetireHandle, Ridge } from "@/components/Ridge";
import { useSheet } from "@/components/Sheet";
import { Coast, How, Levers, MonthlyTable, Safety, toneText } from "./details";
import { Mood, Wish, type Edit } from "./fields";

type Props = {
  s: State;
  f: Fast;
  q: Slow | null;
  /** Die langsamere Auswertung passt schon zu den aktuellen Werten. */
  settled: boolean;
  /** Ändern zum Ausprobieren: Die eigenen Werte bleiben gemerkt. */
  attempt: Edit;
  setTotalRate: (total: number) => void;
  onTry: (l: Lever) => void;
  /** Zurück zu den eigenen Werten. null = nichts ausprobiert. */
  onUndo: (() => void) | null;
  onOpenItems: () => void;
};

export function Result({ s, f, q, settled, attempt, setTotalRate, onTry, onUndo, onOpenItems }: Props) {
  const { show, close } = useSheet();
  const names = ["du", partnerName(s)];
  const people = s.partner ? names : names.slice(0, 1);
  const open = openItems(s);
  const n = pct(f.sim.success);
  const first = s.p1.age;
  const last = s.endAge;
  const how = () => show({ title: "So rechnet die App", body: <How s={s} f={f} /> });
  const best = q?.levers[0];
  const share = q ? (q.coast === 0 ? 100 : Math.min(99, Math.floor((q.have / Math.max(1, q.needed)) * 100))) : 0;
  const working = s.retireAge > s.p1.age;

  return (
    <div className="flex min-h-full flex-col">
      <header className="px-5 pt-[max(0.75rem,env(safe-area-inset-top))]">
        {open.length > 0 && (
          <button type="button" onClick={onOpenItems} className="relative -mt-1 mb-1.5 flex h-7 items-center gap-1 text-[14px] text-soft after:absolute after:-inset-x-2 after:-inset-y-2">
            <span className="h-1.5 w-1.5 rounded-full bg-ink" />
            <span className="pl-1">
              {s.known.length === 0 ? "Beispielzahlen, tippe für deine eigenen" : open.length === 1 ? "1 Angabe ist noch geschätzt" : `${open.length} Angaben sind noch geschätzt`}
            </span>
            <ChevronRight className="h-4 w-4" />
          </button>
        )}
        <button type="button" onClick={() => show({ title: "Wie sicher ist das?", body: <Safety f={f} onHow={how} /> })} className="flex min-h-[80px] w-full items-start justify-between gap-3 text-left" aria-live="polite">
          <span className="min-w-0">
            <span className="block text-balance font-display text-[clamp(22px,6.3vw,26px)] font-semibold leading-[1.1] tracking-[-0.02em]">{f.title}</span>
            <span className="mt-1 block text-[15px] leading-snug text-soft">{f.text}</span>
          </span>
          <span className={`shrink-0 text-right ${toneText[f.tone]}`}>
            <span className="block font-display text-[50px] font-medium leading-[0.86] tracking-[-0.04em]">{n}</span>
            <span className="mt-1.5 flex items-center justify-end gap-1 text-[13px] leading-none text-soft">
              von 100 Fällen
              <Info className="h-3.5 w-3.5" strokeWidth={1.75} />
            </span>
          </span>
        </button>
      </header>

      <div className="relative mt-1 min-h-[150px] flex-1">
        <div className="absolute inset-0">
          <Ridge fan={f.sim.fan} success={f.sim.success} retireAge={f.inputs.persons[0]!.age + f.inputs.years} />
        </div>
      </div>
      <RetireHandle first={first} last={last} value={s.retireAge} min={Math.max(first, 30)} max={Math.min(80, last - 3)} onChange={(retireAge) => attempt.state({ retireAge }, "retireAge")} />

      <div className="pt-1">
        <Monthly phases={f.phases} first={first} last={last} onOpen={() => show({ title: "Monatsgeld im Ruhestand", body: <MonthlyTable f={f} names={people} /> })} />
      </div>

      <div className={`mx-5 mt-2 grid ${working ? "grid-cols-2" : "grid-cols-1"} border-t border-line transition-opacity ${settled ? "" : "opacity-55"}`}>
        {working && (
          <button type="button" disabled={!q} onClick={() => q && show({ title: "Ab wann nicht mehr sparen?", body: <Coast q={q} success={f.sim.success} /> })} className="flex min-h-[66px] flex-col border-r border-line pr-3 pt-2.5 text-left">
            <span className="flex items-center text-[13px] leading-tight text-soft">
              Nicht mehr sparen
              <ChevronRight className="h-3.5 w-3.5" />
            </span>
            <span className="mt-0.5 block text-[16px] font-semibold leading-tight">{q ? coastWords(q.coast, q.inputs).short : "…"}</span>
            <span className="mt-2 block h-1 w-full rounded-full bg-well">
              <span className="block h-full rounded-full bg-ink" style={{ width: `${share}%` }} />
            </span>
          </button>
        )}
        <button
          type="button"
          disabled={!q}
          onClick={() =>
            q &&
            show({
              title: "Was hilft am meisten?",
              body: (
                <Levers
                  q={q}
                  success={f.sim.success}
                  onTry={(l) => {
                    onTry(l);
                    close();
                  }}
                />
              ),
            })
          }
          className={`flex min-h-[66px] flex-col pt-2.5 text-left ${working ? "pl-3" : ""}`}
        >
          <span className="flex items-center text-[13px] leading-tight text-soft">
            Hilft am meisten
            <ChevronRight className="h-3.5 w-3.5" />
          </span>
          {best && pct(best.success) <= n && n >= 95 ? (
            <span className="mt-0.5 block text-[16px] font-semibold leading-tight">passt schon</span>
          ) : best ? (
            <>
              <span className="mt-0.5 block text-[16px] font-semibold leading-tight">{best.key === "work" ? "2 Jahre später" : best.key === "spend" ? `${eur(best.step)} weniger` : `${eur(best.step)} mehr sparen`}</span>
              <span className="mt-1 block text-[13px] leading-tight text-soft" aria-label={leverText(best)}>
                dann {pct(best.success)} von 100
              </span>
            </>
          ) : (
            <span className="mt-0.5 block text-[16px] font-semibold leading-tight">…</span>
          )}
        </button>
      </div>

      <section className="relative mt-4 rounded-t-[26px] bg-panel px-5 pb-1 pt-4" aria-label="Ausprobieren">
        {/* Schwebt auf der Kante, damit beim Ziehen nichts verrutscht. */}
        {onUndo && (
          <button type="button" onClick={onUndo} className="absolute left-1/2 top-0 grid h-11 -translate-x-1/2 -translate-y-1/2 place-items-center">
            <span className="flex h-[30px] items-center gap-1.5 whitespace-nowrap rounded-full bg-ink px-3 text-[14px] font-semibold text-bg">
              <Undo2 className="h-4 w-4" />
              Zurück zu meinen Werten
            </span>
          </button>
        )}
        <Wish s={s} edit={attempt} plain />
        {working && <Slider label={s.partner ? "Ihr spart im Monat" : "Du sparst im Monat"} unit="€" value={householdRate(s)} scale={SCALES.rate} onChange={setTotalRate} />}
        <Mood s={s} edit={attempt} plain />
      </section>
    </div>
  );
}

