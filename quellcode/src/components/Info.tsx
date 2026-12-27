import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { Info as Icon, X } from "lucide-react";

type Content = { title: string; body: ReactNode };
const Ctx = createContext<(c: Content) => void>(() => {});

/** Ein einziges Infofeld am unteren Rand. Schließt über X, Esc oder Tippen daneben. */
export function InfoProvider({ children }: { children: ReactNode }) {
  const [content, setContent] = useState<Content | null>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const show = useCallback((c: Content) => {
    opener.current = document.activeElement as HTMLElement | null;
    setContent(c);
  }, []);
  const close = useCallback(() => {
    setContent(null);
    opener.current?.focus?.({ preventScroll: true });
  }, []);
  useEffect(() => {
    if (!content) return;
    closeRef.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
      if (e.key === "Tab") {
        e.preventDefault();
        closeRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [content, close]);

  return (
    <Ctx.Provider value={show}>
      {children}
      {content && (
        <div className="fixed inset-0 z-50 flex items-end justify-center" data-testid="info-layer">
          <button type="button" aria-hidden tabIndex={-1} onClick={close} className="absolute inset-0 bg-black/45" />
          <div
            role="dialog"
            aria-modal="true"
            aria-label={content.title}
            className="relative max-h-[75dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl border-t border-border bg-popover px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-3 text-popover-foreground"
          >
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-lg font-extrabold">{content.title}</h2>
              <button
                ref={closeRef}
                type="button"
                aria-label="Schließen"
                onClick={close}
                className="-mr-2 grid h-11 w-11 shrink-0 place-items-center rounded-full text-muted-foreground"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="space-y-2 pb-2 text-base leading-relaxed">{content.body}</div>
          </div>
        </div>
      )}
    </Ctx.Provider>
  );
}

/** Kleines Symbol, aber 44 px große Tippfläche. */
export function InfoTip({ title, text }: { title: string; text: ReactNode }) {
  const show = useContext(Ctx);
  return (
    <button
      type="button"
      aria-label={`Erklärung zu ${title}`}
      onClick={() => show({ title, body: typeof text === "string" ? <p>{text}</p> : text })}
      className="-my-3 -ml-2 inline-grid h-11 w-11 shrink-0 place-items-center text-muted-foreground"
    >
      <Icon className="h-[18px] w-[18px]" />
    </button>
  );
}
