// Where the journey is, in words.
const STEPS = ["Waiting", "Alert", "Confirm", "Receipt"];

export default function Progress({ at }: { at: 0 | 1 | 2 | 3 }) {
  return (
    <ol aria-label="Progress" className="grid grid-cols-4 gap-1.5">
      {STEPS.map((label, i) => (
        <li key={label} aria-current={i === at ? "step" : undefined} className="space-y-1.5">
          <span className={`block h-1 rounded-full ${i <= at ? "bg-ember" : "bg-raised"}`} />
          <span className={`block text-[11px] ${i === at ? "font-medium text-ink" : "text-faint"}`}>{label}</span>
        </li>
      ))}
    </ol>
  );
}
