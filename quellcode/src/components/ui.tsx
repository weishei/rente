import { useState, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { InfoTip } from "./Info";
import { nf } from "@/lib/format";
import type { Tone } from "@/lib/verdict";

export const toneText: Record<Tone, string> = { bad: "text-bad", mid: "text-mid", good: "text-good" };
export const toneBox: Record<Tone, string> = {
  bad: "border-bad/35 bg-bad-soft",
  mid: "border-mid/35 bg-mid-soft",
  good: "border-good/35 bg-good-soft",
};

export function Card({ children, className = "", id }: { children: ReactNode; className?: string; id?: string }) {
  return (
    <section id={id} className={`scroll-mt-20 rounded-2xl border border-border bg-card p-4 ${className}`}>
      {children}
    </section>
  );
}

/** Aufklappbarer Bereich. Inhalt wird erst beim Öffnen berechnet. */
export function Fold({ title, note, noteTone, children }: { title: string; note?: string; noteTone?: Tone; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <section className="rounded-2xl border border-border bg-card px-4">
      <h2>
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
      </h2>
      {open && <div className="pb-4">{children}</div>}
    </section>
  );
}

export function Toggle({ label, info, checked, onChange }: { label: string; info: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="flex min-h-12 items-center justify-between gap-2">
      <span className="flex items-center text-base">
        {label}
        <InfoTip title={label} text={info} />
      </span>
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
        className="h-11 w-full cursor-pointer accent-primary"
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
