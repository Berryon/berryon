import { cn } from "@/lib/utils";
import { BerryonLoader } from "./common/berryon-loader";

export function LoadingScreen({
  fullScreen = true,
  label,
  className,
}: {
  fullScreen?: boolean;
  label?: string;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex items-center justify-center bg-background",
        fullScreen ? "fixed inset-0 z-50" : "py-8",
        className,
      )}
    >
      <BerryonLoader size="screen" label={label} />
    </div>
  );
}
