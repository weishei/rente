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
  example?: boolean;
};

export function NumberField({ label, value, onChange, onClear, onDone, info, suffix, placeholder, dec = 0, example }: Props) {
  const id = useId();
  const ref = useRef<HTMLInputElement>(null);
  const [raw, setRaw] = useState<string | null>(null);
  const display = raw ?? (value === null ? "" : nf(value, dec));

  return (
    <div>
      <div className="mb-1 flex min-h-6 items-center text-sm font-medium text-muted-foreground">
        <label htmlFor={id}>{label}</label>
        {info && <InfoTip title={label} text={info} />}
        {example && <span className="ml-auto text-[13px] font-normal">Beispiel</span>}
      </div>
      <div className="flex min-h-12 items-center gap-2 rounded-xl border border-border bg-background px-3 focus-within:border-primary focus-within:ring-2 focus-within:ring-ring/30">
        <input
          id={id}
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
            // Beim Löschen nicht: aus "1.234" wird kurz "1.23", gemeint ist 123.
            const deleting = (e.nativeEvent as InputEvent).inputType?.startsWith("delete");
            if (dec > 0 && !deleting && /^-?\d+\.\d{1,2}$/.test(typed.trim())) typed = typed.trim().replace(".", ",");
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
          className="h-12 w-full min-w-0 bg-transparent text-right text-lg font-semibold tabular-nums text-foreground outline-none placeholder:text-base placeholder:font-normal placeholder:text-muted-foreground"
        />
        {suffix && <span className="shrink-0 text-sm text-muted-foreground">{suffix}</span>}
      </div>
    </div>
  );
}
