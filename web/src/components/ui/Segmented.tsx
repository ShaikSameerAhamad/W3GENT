"use client";
export default function Segmented<T extends string>({ items, value, onChange, label }: { items: { key: T; label: string }[]; value: T; onChange: (k: T) => void; label: string }) {
  return (
    <div role="group" aria-label={label} className="u-seg">
      {items.map((s) => (
        <button key={s.key} type="button" aria-pressed={s.key === value} onClick={() => onChange(s.key)}>
          {s.label}
        </button>
      ))}
    </div>
  );
}
