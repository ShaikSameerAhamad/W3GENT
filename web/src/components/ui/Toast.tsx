"use client";
import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from "react";

// One short message at a time, read out politely, gone after 4 s.
const Ctx = createContext<(text: string) => void>(() => {});
export const useToast = () => useContext(Ctx);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [text, setText] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const show = useCallback((t: string) => {
    setText(t);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setText(null), 4000);
  }, []);
  return (
    <Ctx.Provider value={show}>
      {children}
      <div aria-live="polite" role="status">
        {text ? (
          <div className="u-toast" data-testid="toast">
            {text}
          </div>
        ) : null}
      </div>
    </Ctx.Provider>
  );
}
