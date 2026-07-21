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
    starter: "text-[#a9d8ff]",
    pro: "text-[#f2dc98]",
  }[tone];

  return (
    <div className="min-h-[58px] overflow-hidden rounded-lg bg-white/[0.025] px-3 py-2">
      <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-white/45">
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
