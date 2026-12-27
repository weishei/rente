import { useEffect, useId, useState, type CSSProperties, type ReactNode } from "react";
import { ChevronDown, Minus, Plus } from "lucide-react";
import { InfoTip } from "./Info";
import { countSignificant, cursorAfterFormat, formatDeInput, nf, parseDe } from "@/lib/format";
import type { Tone } from "@/lib/verdict";

export const toneText: Record<Tone, string> = { bad: "text-bad", mid: "text-mid", good: "text-good" };
export const toneBar: Record<Tone, string> = { bad: "bg-bad", mid: "bg-mid", good: "bg-good" };

export function Card({ children, className = "", id }: { children: ReactNode; className?: string; id?: string }) {
  return (
    <section id={id} className={`scroll-mt-20 rounded-2xl border border-border bg-card p-4 shadow-card ${className}`}>
      {children}
    </section>
  );
}

/** Zusammengehörige Klappbereiche in einer Karte mit Trennlinien. */
export function FoldGroup({ children }: { children: ReactNode }) {
  return <div className="divide-y divide-border rounded-2xl border border-border bg-card shadow-card">{children}</div>;
}

/** Klappbereich am unteren Rand einer Karte. */
export function CardFold(props: { title: string; force?: number; children: ReactNode }) {
  return (
    <div className="-mx-4 -mb-4 mt-4 border-t border-border">
      <Fold {...props} />
    </div>
  );
}

/** Aufklappbarer Bereich innerhalb einer FoldGroup. Inhalt wird erst beim Öffnen berechnet. */
export function Fold({ title, note, noteTone, force = 0, children }: { title: string; note?: string; noteTone?: Tone; /** Jede Erhöhung klappt den Bereich auf. */ force?: number; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (force) setOpen(true);
  }, [force]);
  return (
    <section className="px-4">
      <h3>
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          className="flex min-h-14 w-full items-center gap-3 text-left"
        >
          <span className="text-base font-bold">{title}</span>
          {note && (
            <span className={`ml-auto font-sans text-sm font-semibold tracking-normal ${noteTone ? toneText[noteTone] : "text-muted-foreground"}`}>
              {note}
            </span>
          )}
          <ChevronDown className={`h-5 w-5 shrink-0 text-muted-foreground transition-transform ${note ? "" : "ml-auto"} ${open ? "rotate-180" : ""}`} />
        </button>
      </h3>
      {open && <div className="pb-4">{children}</div>}
    </section>
  );
}

/** Skala 0 bis 100 mit den Zonen riskant, knapp, solide. Die Zahl selbst steht als Text darüber. */
export function SafetyMeter({ value, tone }: { value: number; tone: Tone }) {
  const v = Math.min(100, Math.max(0, Math.round(value)));
  return (
    <div className="pb-3" aria-hidden="true">
      <div className="relative">
        <div className="flex h-2.5 gap-0.5 overflow-hidden rounded-full">
          <div className="w-[60%] bg-bad/35" />
          <div className="w-[25%] bg-mid/45" />
          <div className="w-[15%] bg-good/50" />
        </div>
        {/* Der Zeiger bleibt auch bei 0 und 100 ganz sichtbar. */}
        <div
          data-marker
          className={`absolute -top-1 h-[18px] w-2 rounded-full ring-2 ring-card transition-[left] duration-200 ${toneBar[tone]}`}
          style={{ left: `calc(${v} * (100% - 8px) / 100)` }}
        />
      </div>
      <div className="mt-1.5 flex gap-0.5 text-[13px]">
        <span className="w-[60%]">riskant</span>
        <span className="w-[25%]">knapp</span>
        <span className="w-[15%] whitespace-nowrap text-right">solide</span>
      </div>
    </div>
  );
}

/** Plus/Minus mit direkter Eingabe. Gerechnet wird nur mit Werten zwischen min und max. */
export function StepperRow({
  label,
  value,
  step,
  min,
  max,
  unit,
  effect,
  onChange,
}: {
  label: string;
  value: number;
  step: number;
  min: number;
  max: number;
  unit: string;
  effect?: ReactNode;
  onChange: (v: number) => void;
}) {
  const id = useId();
  const [raw, setRaw] = useState<string | null>(null);
  const go = (d: number) => onChange(Math.min(max, Math.max(min, value + d)));
  const btn = "grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-primary text-primary disabled:opacity-40";
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 py-2">
      <div>
        <label htmlFor={id} className="block text-base leading-snug">
          {label}
        </label>
        {effect && <p className="text-sm text-muted-foreground">{effect}</p>}
      </div>
      <div className="ml-auto flex items-center gap-1">
        <button type="button" aria-label={`${label}: ${nf(step)} ${unit} weniger`} disabled={value <= min} onClick={() => go(-step)} className={btn}>
          <Minus className="h-5 w-5" />
        </button>
        <input
          id={id}
          inputMode="numeric"
          autoComplete="off"
          value={raw ?? (unit === "€" ? `${nf(value)} €` : nf(value))}
          onFocus={(e) => {
            const el = e.currentTarget;
            setRaw(nf(value));
            requestAnimationFrame(() => {
              if (document.activeElement === el) el.setSelectionRange(0, el.value.length);
            });
          }}
          onChange={(e) => {
            const el = e.target;
            const sig = countSignificant(el.value, el.selectionStart ?? el.value.length);
            const text = formatDeInput(el.value, 0).split(",")[0] ?? "";
            setRaw(text);
            // Halbfertige Eingaben ("5" auf dem Weg zu "50") ändern das Ergebnis nicht.
            const v = parseDe(text);
            if (text !== "" && v >= min && v <= max) onChange(v);
            requestAnimationFrame(() => {
              const c = cursorAfterFormat(el.value, sig);
              if (document.activeElement === el) el.setSelectionRange(c, c);
            });
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") e.currentTarget.blur();
          }}
          onBlur={() => setRaw(null)}
          className="h-11 w-[84px] rounded-xl bg-transparent text-center text-lg font-bold tabular-nums outline-none focus:ring-2 focus:ring-ring"
        />
        <button type="button" aria-label={`${label}: ${nf(step)} ${unit} mehr`} disabled={value >= max} onClick={() => go(step)} className={btn}>
          <Plus className="h-5 w-5" />
        </button>
      </div>
    </div>
  );
}

export function TextField({ label, value, placeholder, onChange }: { label: string; value: string; placeholder?: string; onChange: (v: string) => void }) {
  return (
    <label className="block text-sm font-medium text-muted-foreground">
      {label}
      <input
        type="text"
        autoComplete="off"
        maxLength={20}
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
        }}
        className="mt-1 h-12 w-full rounded-xl border border-border bg-background px-3 text-right text-lg font-semibold text-foreground outline-none placeholder:text-base placeholder:font-normal placeholder:text-muted-foreground focus:border-primary focus:ring-2 focus:ring-ring/30"
      />
    </label>
  );
}

export function Toggle({ label, hint, info, checked, strong, onChange }: { label: string; /** Als Überschrift einer Karte. */ strong?: boolean; /** Kurze Erklärung, immer sichtbar. */ hint?: string; info: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="flex min-h-12 items-center justify-between gap-2">
      <div>
        <span className={`flex items-center ${strong ? "font-display text-lg font-extrabold" : "text-base"}`}>
          {label}
          <InfoTip title={label} text={info} />
        </span>
        {hint && <p className="text-sm text-muted-foreground">{hint}</p>}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={() => onChange(!checked)}
        className="grid h-11 w-14 shrink-0 place-items-center"
      >
        <span className={`relative block h-7 w-12 rounded-full transition-colors ${checked ? "bg-primary" : "bg-switch"}`}>
          <span className={`absolute top-0.5 h-6 w-6 rounded-full bg-white transition-all ${checked ? "left-[22px]" : "left-0.5"}`} />
        </span>
      </button>
    </div>
  );
}

export function SliderField(props: { label: string; info: string; value: number; onChange: (v: number) => void; min: number; max: number; step: number; suffix: string; dec?: number }) {
  const { label, info, value, onChange, min, max, step, suffix, dec = 2 } = props;
  return (
    <div>
      <div className="flex items-center justify-between">
        <span className="flex items-center text-sm font-medium text-muted-foreground">
          {label}
          <InfoTip title={label} text={info} />
        </span>
        <span className="text-base font-semibold tabular-nums">
          {nf(value, dec)} {suffix}
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-label={label}
        onChange={(e) => onChange(Number(e.target.value))}
        style={{ "--fill": `${((value - min) / (max - min)) * 100}%` } as CSSProperties}
        className="range-input h-11 w-full cursor-pointer"
      />
    </div>
  );
}

export function Row({ label, value, info, tone }: { label: string; value: string; info?: string; tone?: Tone }) {
  return (
    <div className="flex min-h-12 items-center justify-between gap-3 border-t border-border py-1.5 text-base first:border-t-0">
      <span className="flex items-center text-muted-foreground">
        {label}
        {info && <InfoTip title={label} text={info} />}
      </span>
      <span className={`text-right font-semibold tabular-nums ${tone ? toneText[tone] : ""}`}>{value}</span>
    </div>
  );
}
