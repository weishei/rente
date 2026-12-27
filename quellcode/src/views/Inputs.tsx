import { useEffect, useRef } from "react";
import { ChevronRight } from "lucide-react";
import type { Fast } from "@/lib/evaluate";
import { outdated } from "@/lib/official";
import { openItems, partnerName, switchPartner, type State, type Tab } from "@/lib/state";
import { pensionNotes } from "@/lib/verdict";
import { Toggle } from "@/components/fields";
import { useSheet } from "@/components/Sheet";
import { Action, How } from "./details";
import { Age, Change, Claim, Costs, EndAge, Fold, GiftOf, Health, KindOf, Mood, MoreOf, Name, Other, Rate, Retire, Salary, Savings, Stocks, Wish, type Edit, type Who } from "./fields";

type Props = {
  s: State;
  f: Fast;
  edit: Edit;
  replace: (next: State) => void;
  tab: Tab;
  setTab: (t: Tab) => void;
  light: boolean;
  setLight: (v: boolean) => void;
  onRestart: () => void;
  onReset: () => void;
};

function PersonFields({ s, k, edit }: { s: State; k: Who; edit: Edit }) {
  return (
    <>
      <Age s={s} k={k} edit={edit} />
      <Salary s={s} k={k} edit={edit} />
      <KindOf s={s} k={k} edit={edit} />
      <Claim s={s} k={k} edit={edit} />
      <Savings s={s} k={k} edit={edit} />
      <Rate s={s} k={k} edit={edit} />
      <GiftOf s={s} k={k} edit={edit} />
      <Fold title="Mehr Angaben" key={k}>
        <MoreOf s={s} k={k} edit={edit} />
      </Fold>
    </>
  );
}

export function Inputs({ s, f, edit, replace, tab, setTab, light, setLight, onRestart, onReset }: Props) {
  const { show, close } = useSheet();
  const open = openItems(s);
  const tabs: [Tab, string][] = [
    ["p1", "Du"],
    ["p2", s.partner ? partnerName(s) : "Zu zweit"],
    ["plan", "Ruhestand"],
    ["assume", "Annahmen"],
  ];
  const bar = useRef<HTMLDivElement>(null);
  useEffect(() => {
    bar.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [tab]);
  const names = ["du", partnerName(s)];

  return (
    <div>
      <div ref={bar} role="tablist" aria-label="Angaben" className="sticky top-[var(--mini)] z-20 flex gap-1 overflow-x-auto bg-bg px-3 [scrollbar-width:none]">
        {tabs.map(([t, name]) => (
          <button
            key={t}
            type="button"
            role="tab"
            aria-selected={t === tab}
            onClick={() => setTab(t)}
            className={`relative min-h-12 min-w-12 flex-1 whitespace-nowrap px-2 text-[15px] ${t === tab ? "font-semibold" : "text-soft"}`}
          >
            <span className="inline-block max-w-[7.5rem] truncate align-middle">{name}</span>
            {open.some((o) => o.tab === t) && <span className="ml-1 inline-block h-1.5 w-1.5 rounded-full bg-ink align-middle" aria-label="noch geschätzt" />}
            <span className={`absolute inset-x-2 bottom-0 h-[2px] rounded-full ${t === tab ? "bg-ink" : "bg-line"}`} />
          </button>
        ))}
      </div>

      <div role="tabpanel" className="px-5 pb-8 pt-4">
        {outdated() && <p className="mb-3 rounded-2xl border border-line p-3 text-[15px]">{outdated()}</p>}
        {tab === "p1" && <PersonFields s={s} k="p1" edit={edit} />}
        {tab === "p2" && (
          <>
            <Toggle
              label="Zu zweit rechnen"
              hint={s.partner ? undefined : "Ein gemeinsamer Topf, zwei Renten."}
              on={s.partner}
              onChange={(on) => replace(switchPartner(s, on))}
              info="Ihr rechnet mit einem gemeinsamen Topf und hört im selben Jahr auf zu arbeiten. Die Rente beginnt je Person im eigenen Alter."
            />
            {s.partner && (
              <>
                <Name s={s} edit={edit} />
                <PersonFields s={s} k="p2" edit={edit} />
              </>
            )}
          </>
        )}
        {tab === "plan" && (
          <>
            <Retire s={s} edit={edit} />
            <Wish s={s} edit={edit} />
            <Change s={s} edit={edit} />
            <Health s={s} edit={edit} f={f} />
            <EndAge s={s} edit={edit} />
            <Other s={s} edit={edit} />
            {pensionNotes(f.sim.plan, f.inputs, names).map((n) => (
              <p key={n} className="mt-3 border-t border-line pt-3 text-[14px] leading-snug text-soft">
                {n}
              </p>
            ))}
          </>
        )}
        {tab === "assume" && (
          <>
            <Mood s={s} edit={edit} />
            <Stocks s={s} edit={edit} />
            <Stocks s={s} edit={edit} later />
            <Costs s={s} edit={edit} />
            <div className="border-t border-line">
              <button type="button" onClick={() => show({ title: "So rechnet die App", body: <How s={s} f={f} /> })} className="flex min-h-14 w-full items-center justify-between text-left text-[16px] font-semibold">
                So rechnet die App
                <ChevronRight className="h-5 w-5 text-soft" strokeWidth={1.75} />
              </button>
            </div>
            <div className="border-t border-line pt-1">
              <Toggle label="Helle Ansicht" on={light} onChange={setLight} />
            </div>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <button type="button" onClick={onRestart} className="min-h-12 rounded-2xl border border-line px-2 text-[15px] font-semibold">
                Geführt durchgehen
              </button>
              <button
                type="button"
                onClick={() =>
                  show({
                    title: "Alle Eingaben löschen?",
                    body: (
                      <>
                        <p>Danach startet die App wie beim ersten Mal. Das lässt sich nicht rückgängig machen.</p>
                        <Action
                          onClick={() => {
                            close();
                            onReset();
                          }}
                        >
                          Löschen
                        </Action>
                        <Action quiet onClick={close}>
                          Abbrechen
                        </Action>
                      </>
                    ),
                  })
                }
                className="min-h-12 rounded-2xl border border-line px-2 text-[15px] font-semibold"
              >
                Alles löschen
              </button>
            </div>
            <p className="pt-5 text-[14px] leading-snug text-soft">Deine Zahlen bleiben auf diesem Gerät. Schätzung, keine Anlage-, Steuer- oder Rentenberatung.</p>
          </>
        )}
      </div>
    </div>
  );
}
