"use client";
import { useEffect, useRef, type ReactNode } from "react";
import { IconClose } from "@/components/shell/icons";

// A side sheet: a modal dialog with a focus trap. Esc or the close button closes it, and focus goes
// back to whatever opened it.
export default function Sheet({ open, onClose, title, children, header }: { open: boolean; onClose: () => void; title: string; children: ReactNode; header?: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const back = useRef<Element | null>(null);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    if (!open) return;
    back.current = document.activeElement;
    const first = box.current?.querySelector<HTMLElement>("button, [href], input, select, textarea, [tabindex]:not([tabindex='-1'])");
    first?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        close.current();
      } else if (e.key === "Tab" && box.current) {
        const all = [...box.current.querySelectorAll<HTMLElement>("button, [href], input, select, textarea, [tabindex]:not([tabindex='-1'])")].filter((el) => !el.hasAttribute("disabled"));
        if (!all.length) return;
        const [a, z] = [all[0], all[all.length - 1]];
        if (e.shiftKey && document.activeElement === a) {
          e.preventDefault();
          z.focus();
        } else if (!e.shiftKey && document.activeElement === z) {
          e.preventDefault();
          a.focus();
        }
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      if (back.current instanceof HTMLElement) back.current.focus();
    };
  }, [open]);
  if (!open) return null;
  return (
    <>
      <div className="u-scrim" onClick={onClose} aria-hidden="true" />
      <div ref={box} role="dialog" aria-modal="true" aria-label={title} className="u-sheet">
        <div className="u-sheet-hd">
          {header ?? <b className="flex-1 font-semibold">{title}</b>}
          <button type="button" className="u-b" data-v="ghost" data-size="sm" aria-label="Close" onClick={onClose}>
            <IconClose size={16} />
          </button>
        </div>
        <div className="u-sheet-bd">{children}</div>
      </div>
    </>
  );
}
