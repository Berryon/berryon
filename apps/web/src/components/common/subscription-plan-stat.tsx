export function PlanStat({
  label,
  value,
  tone = "default",
}: {
  label: string;
  value: string;
  tone?: "default" | "starter" | "pro";
}) {
  const valueClass = {
    default: "text-foreground",
    starter: "text-[color:var(--subscription-starter,#a9d8ff)]",
    pro: "text-[color:var(--subscription-pro,#f2dc98)]",
  }[tone];

  return (
    <div className="min-h-[58px] overflow-hidden rounded-lg bg-[var(--subscription-subtle,rgb(255_255_255/0.025))] px-3 py-2">
      <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[color:var(--subscription-muted,rgb(255_255_255/0.45))]">
        {label}
      </div>
      <div
        key={value}
        className={`berryon-price-roll-char mt-1 text-sm font-medium tabular-nums ${valueClass}`}
      >
        {value}
      </div>
    </div>
  );
}
