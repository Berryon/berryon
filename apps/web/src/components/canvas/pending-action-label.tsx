import { BerryOrbit } from "@/components/common/berryon-loader";
import { cn } from "@/lib/utils";

/** Both translations size the button, including when the pending label is longer. */
export function PendingActionLabel({
  pending,
  label,
  pendingLabel = label,
  withOrbit = false,
}: {
  pending: boolean;
  label: string;
  pendingLabel?: string;
  withOrbit?: boolean;
}) {
  return (
    <span className="inline-grid place-items-center">
      <span className={cn("col-start-1 row-start-1", pending && "invisible")}>{label}</span>
      <span
        className={cn(
          "col-start-1 row-start-1 inline-flex items-center gap-1.5",
          !pending && "invisible",
        )}
      >
        {withOrbit && <span className="size-4">{pending && <BerryOrbit />}</span>}
        {pendingLabel}
      </span>
    </span>
  );
}
