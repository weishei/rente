import { useEffect, useRef, useState, type ReactNode } from "react";
import { InfoTip, useSheet } from "./Sheet";
import { useSlide } from "./useSlide";
import { formatDeInput, nf, parseDe } from "@/lib/format";
import { nudge, type Scale } from "@/lib/scale";

/** Zahl rechts neben der Beschriftung. Antippen öffnet die Tastatur für den genauen Wert. */
function Exact({ label, value, unit, dec, min, max, muted, onChange }: { label: string; value: number; unit: string; dec: number; min: number; max: number; muted?: boolean; onChange: (v: number) => void }) {
  const [raw, setRaw] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const text = nf(value, value % 1 === 0 ? 0 : dec);
  useEffect(() => {
    if (raw !== null) input.current?.select();
    // Nur beim Öffnen markieren, nicht bei jedem Zeichen.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [raw === null]);
  const done = () => {
    if (raw !== null && raw !== "") onChange(Math.min(max, Math.max(min, parseDe(raw))));
    setRaw(null);
  };
  if (raw !== null)
    return (
      <span className="-mr-2 flex h-9 items-center gap-1 rounded-lg bg-well px-2 text-[17px] font-semibold">
        <input
          ref={input}
          aria-label={label}
          inputMode={dec > 0 ? "decimal" : "numeric"}
          autoComplete="off"
          value={raw}
          size={Math.max(3, raw.length)}
          onChange={(e) => {
            let typed = e.target.value;
            if (dec > 0 && /^\d+\.\d{1,2}$/.test(typed.trim())) typed = typed.trim().replace(".", ",");
            const next = formatDeInput(typed, dec);
            setRaw(dec > 0 ? next : (next.split(",")[0] ?? ""));
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") e.currentTarget.blur();
            if (e.key === "Escape") setRaw(null);
          }}
          onBlur={done}
          className="min-w-0 bg-transparent text-right tabular-nums outline-none"
        />
        <span className="font-normal text-soft">{unit}</span>
      </span>
    );
  return (
    <button
      type="button"
      aria-label={`${label}: ${text} ${unit}, genau eingeben`}
      onClick={() => setRaw(nf(value, value % 1 === 0 ? 0 : dec))}
      className="-mx-2 flex h-11 min-w-12 items-center justify-end whitespace-nowrap px-2 text-[17px] font-semibold tabular-nums"
    >
      <span className={`border-b border-dotted border-soft/70 leading-snug ${muted ? "text-soft" : ""}`}>
        {text} {unit}
      </span>
    </button>
  );
}

export type SliderProps = {
  label: string;
  value: number;
  scale: Scale;
  unit: string;
  onChange: (v: number) => void;
  /** Nachkommastellen beim genauen Eingeben. */
  dec?: number;
  /** Obergrenze beim genauen Eingeben, sonst zehnmal die Skala. */
  limit?: number;
  info?: ReactNode;
  /** Kurze Zeile darunter, immer sichtbar. */
  hint?: ReactNode;
  /** Wert ist geschätzt oder ein Beispiel. */
  guess?: boolean;
  /** Zurück zur Schätzung. */
  onGuess?: () => void;
  /** Sprungziel aus "Angaben geschätzt". */
  id?: string;
  /** Beschriftung unter der Leiste, z. B. "vorsichtig" und "zuversichtlich". */
  ends?: [string, string];
  /** Ersetzt die Zahl rechts, z. B. durch ein Wort. */
  word?: string;
};

export function Slider(p: SliderProps) {
  const { label, value, scale, unit, onChange, dec = 0 } = p;
  const pos = scale.pos(value);
  const step = (dir: 1 | -1) => onChange(nudge(scale, value, dir));
  const { dragging, handlers } = useSlide({ pos, inset: 13, onPos: (x) => onChange(scale.value(x)), onStep: step });
  const text = p.word ?? `${nf(value, dec > 0 && value % 1 !== 0 ? Math.min(dec, 2) : 0)} ${unit}`;
  const { close } = useSheet();
  const info = p.onGuess ? (
    <>
      {p.info && <p>{p.info}</p>}
      <button
        type="button"
        onClick={() => {
          p.onGuess!();
          close();
        }}
        className="min-h-12 w-full rounded-2xl border border-line px-4 text-[16px] font-semibold"
      >
        Wieder schätzen lassen
      </button>
    </>
  ) : (
    p.info
  );
  return (
    <div id={p.id} className="scroll-mt-44 py-0.5">
      <div className="relative z-10 flex h-8 items-center justify-between gap-2">
        <span className="flex min-w-0 items-center text-[15px] leading-tight">
          <span>{label}</span>
          {info && <InfoTip title={label} text={info} />}
          {p.guess && <span className="ml-1.5 shrink-0 rounded-full border border-line px-2 py-0.5 text-[13px] leading-none text-soft">geschätzt</span>}
        </span>
        {p.word ? (
          <span className="text-[17px] font-semibold">{p.word}</span>
        ) : (
          <Exact label={label} value={value} unit={unit} dec={dec} min={scale.min} max={p.limit ?? scale.max * 10} muted={p.guess} onChange={onChange} />
        )}
      </div>
      <div className="slide -mb-1.5 -mt-2.5" data-drag={dragging || undefined} {...handlers}>
        <div className="slide-track">
          <div className="slide-fill" style={{ width: `calc(13px + ${pos} * (100% - 26px))`, opacity: p.guess ? 0.55 : 1 }} />
        </div>
        <div className="slide-knob" style={{ left: `calc(13px + ${pos} * (100% - 26px))` }} />
        <input
          type="range"
          aria-label={label}
          aria-valuetext={text}
          min={0}
          max={1000}
          value={Math.round(pos * 1000)}
          // Tastatur und Vorlesehilfen gehen in runden Schritten des Werts, nicht in Tausendsteln der Leiste.
          onChange={(e) => step(Number(e.target.value) >= Math.round(pos * 1000) ? 1 : -1)}
          onKeyDown={(e) => {
            const dir = ["ArrowRight", "ArrowUp"].includes(e.key) ? 1 : ["ArrowLeft", "ArrowDown"].includes(e.key) ? -1 : 0;
            if (!dir) return;
            e.preventDefault();
            step(dir as 1 | -1);
          }}
        />
      </div>
      {p.ends && (
        <div className="-mt-1.5 flex justify-between text-[13px] text-soft">
          <span>{p.ends[0]}</span>
          <span>{p.ends[1]}</span>
        </div>
      )}
      {p.hint && <p className="-mt-0.5 pb-1.5 text-[14px] leading-snug text-soft">{p.hint}</p>}
    </div>
  );
}

export function Toggle({ label, hint, info, on, onChange, children }: { label: string; hint?: string; info?: ReactNode; on: boolean; onChange: (v: boolean) => void; children?: ReactNode }) {
  return (
    <div>
      <div className="flex min-h-[52px] items-center justify-between gap-3">
        <div className="min-w-0">
          <span className="flex items-center text-[15px] leading-tight">
            {label}
            {info && <InfoTip title={label} text={info} />}
          </span>
          {hint && <p className="text-[14px] leading-snug text-soft">{hint}</p>}
        </div>
        <button type="button" role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)} className="-mr-0.5 grid h-11 w-[54px] shrink-0 place-items-center">
          <span className="switch" />
        </button>
      </div>
      {on && children && <div className="mb-2 border-l-2 border-line pl-4">{children}</div>}
    </div>
  );
}

export function Choice<T extends string>({ label, info, value, options, onChange }: { label: string; info?: ReactNode; value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <div className="py-2">
      {label && (
        <div className="mb-2 flex min-h-6 items-center text-[15px] leading-tight">
          {label}
          {info && <InfoTip title={label} text={info} />}
        </div>
      )}
      <div role="radiogroup" aria-label={label || "Auswahl"} className="flex gap-1 rounded-2xl bg-well/60 p-1">
        {options.map(([v, text]) => (
          <button
            key={v}
            type="button"
            role="radio"
            aria-checked={v === value}
            onClick={() => onChange(v)}
            className={`min-h-11 flex-1 rounded-xl px-2 text-[15px] leading-tight ${v === value ? "bg-ink font-semibold text-bg" : "text-ink"}`}
          >
            {text}
          </button>
        ))}
      </div>
    </div>
  );
}

export function NameField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <label className="flex min-h-[52px] items-center justify-between gap-3 text-[15px]">
      Name
      <input
        type="text"
        autoComplete="off"
        maxLength={20}
        value={value}
        placeholder="freiwillig"
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
        }}
        className="h-11 w-40 min-w-0 rounded-xl bg-well/60 px-3 text-right text-[17px] font-semibold outline-none placeholder:font-normal placeholder:text-soft focus:ring-2 focus:ring-ink"
      />
    </label>
  );
}

/** Einzelne Zahl ohne Leiste, für Werte, die kaum jemand ändert. */
export function Figure({ label, value, unit, dec = 0, max, onChange }: { label: string; value: number; unit: string; dec?: number; max: number; onChange: (v: number) => void }) {
  return (
    <div className="flex min-h-12 items-center justify-between gap-3 text-[15px]">
      <span>{label}</span>
      <Exact label={label} value={value} unit={unit} dec={dec} min={0} max={max} onChange={onChange} />
    </div>
  );
}
