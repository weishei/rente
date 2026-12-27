import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { Info, X } from "lucide-react";

type Content = { title: string; body: ReactNode };
const Ctx = createContext<{ show: (c: Content) => void; close: () => void }>({ show: () => {}, close: () => {} });
export const useSheet = () => useContext(Ctx);

/** Ein Blatt am unteren Rand für Erklärungen und Einzelheiten. Schließt über X, Esc oder Tippen daneben. */
export function SheetProvider({ children }: { children: ReactNode }) {
  const [content, setContent] = useState<Content | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const show = useCallback((c: Content) => {
    opener.current = document.activeElement as HTMLElement | null;
    setContent(c);
  }, []);
  const close = useCallback(() => {
    setContent(null);
    opener.current?.focus?.({ preventScroll: true });
  }, []);
  const value = useRef({ show, close }).current;

  useEffect(() => {
    if (!content) return;
    const focusable = () => [...(box.current?.querySelectorAll<HTMLElement>("button, input, select, a[href]") ?? [])];
    box.current?.focus({ preventScroll: true });
    const scroll = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
      if (e.key !== "Tab") return;
      const list = focusable();
      const first = list[0];
      const last = list[list.length - 1];
      if (e.shiftKey && (document.activeElement === first || document.activeElement === box.current)) {
        e.preventDefault();
        last?.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = scroll;
      window.removeEventListener("keydown", onKey);
    };
  }, [content, close]);

  return (
    <Ctx.Provider value={value}>
      {children}
      {content && (
        <div className="fixed inset-0 z-50 flex items-end justify-center">
          <button type="button" aria-hidden tabIndex={-1} onClick={close} className="veil absolute inset-0 bg-black/60" />
          <div
            ref={box}
            role="dialog"
            tabIndex={-1}
            aria-modal="true"
            aria-label={content.title}
            className="sheet relative max-h-[82dvh] outline-none w-full max-w-lg overflow-y-auto overscroll-contain rounded-t-[28px] bg-panel px-5 pb-[max(1.75rem,env(safe-area-inset-bottom))] pt-3"
          >
            <div className="flex items-start justify-between gap-3">
              <h2 className="pt-2 font-display text-[21px] font-semibold leading-tight tracking-tight">{content.title}</h2>
              <button type="button" aria-label="Schließen" onClick={close} className="-mr-3 grid h-11 w-11 shrink-0 place-items-center text-soft">
                <X className="h-[22px] w-[22px]" strokeWidth={1.75} />
              </button>
            </div>
            <div className="space-y-3 pt-2 text-[16px] leading-relaxed">{content.body}</div>
          </div>
        </div>
      )}
    </Ctx.Provider>
  );
}

/** Kleines Symbol, aber 44 px große Tippfläche. */
export function InfoTip({ title, text }: { title: string; text: ReactNode }) {
  const { show } = useSheet();
  return (
    <button
      type="button"
      aria-label={`Erklärung zu ${title}`}
      onClick={() => show({ title, body: typeof text === "string" ? <p>{text}</p> : text })}
      className="-my-3 -ml-1.5 inline-grid h-11 w-11 shrink-0 place-items-center text-soft"
    >
      <Info className="h-[17px] w-[17px]" strokeWidth={1.75} />
    </button>
  );
}
