import { useId, useRef, useState } from "react";
import { InfoTip } from "./Info";
import { countSignificant, cursorAfterFormat, formatDeInput, nf, parseDe } from "@/lib/format";

type Props = {
  label: string;
  value: number | null;
  onChange: (v: number) => void;
  /** Wenn gesetzt, darf das Feld leer bleiben. */
  onClear?: () => void;
  onDone?: () => void;
  info?: string;
  suffix?: string;
  placeholder?: string;
  dec?: number;
  /** Platzhalterwert: wird grau gezeigt, bis das Feld angefasst wurde. */
  example?: boolean;
  /** Muss ausgefüllt werden. Solange leer, zählt das Feld als offen. */
  required?: boolean;
  /** Ohne dieses Feld gibt es kein Ergebnis: Dorthin springt „Angaben offen“ zuerst. */
  first?: boolean;
};

export function NumberField({ label, value, onChange, onClear, onDone, info, suffix, placeholder, dec = 0, example, required, first }: Props) {
  const id = useId();
  const ref = useRef<HTMLInputElement>(null);
  const [raw, setRaw] = useState<string | null>(null);
  const display = raw ?? (value === null ? "" : nf(value, dec));

  return (
    <div>
      <div className="mb-1 flex min-h-6 items-center text-sm font-medium text-muted-foreground">
        <label htmlFor={id}>{label}</label>
        {info && <InfoTip title={label} text={info} />}
      </div>
      <div className="flex min-h-12 items-center gap-2 rounded-xl border border-border bg-background px-3 focus-within:border-primary focus-within:ring-2 focus-within:ring-ring/30">
        <input
          id={id}
          data-first={first || undefined}
          data-open={example || (required && value === null) || undefined}
          ref={ref}
          inputMode={dec > 0 ? "decimal" : "numeric"}
          autoComplete="off"
          placeholder={placeholder}
          value={display}
          onFocus={(e) => {
            // Ganzen Wert markieren, damit Tippen ihn direkt ersetzt.
            const el = e.currentTarget;
            requestAnimationFrame(() => {
              if (document.activeElement === el) el.setSelectionRange(0, el.value.length);
            });
          }}
          onChange={(e) => {
            const el = e.target;
            const sig = countSignificant(el.value, el.selectionStart ?? el.value.length);
            let typed = el.value;
            if (dec > 0 && /^-?\d+\.\d{1,2}$/.test(typed.trim())) typed = typed.trim().replace(".", ",");
            let formatted = formatDeInput(typed, dec);
            if (dec === 0) formatted = formatted.split(",")[0] ?? "";
            setRaw(formatted);
            if (formatted === "" && onClear) onClear();
            else onChange(parseDe(formatted));
            requestAnimationFrame(() => {
              const c = cursorAfterFormat(el.value, sig);
              if (document.activeElement === el) el.setSelectionRange(c, c);
            });
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") e.currentTarget.blur();
          }}
          onBlur={() => {
            setRaw(null);
            onDone?.();
          }}
          className={`h-12 w-full min-w-0 bg-transparent text-right text-lg tabular-nums outline-none ${example && raw === null ? "font-normal text-muted-foreground" : "font-semibold text-foreground"} placeholder:text-base placeholder:font-normal placeholder:text-muted-foreground`}
        />
        {suffix && <span className="shrink-0 text-sm text-muted-foreground">{suffix}</span>}
      </div>
    </div>
  );
}
