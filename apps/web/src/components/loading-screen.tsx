import { useTranslation } from "react-i18next";
import { i18n } from "@/i18n";
import { cn } from "@/lib/utils";
import { common } from "@/locales/en/common";
import { BerryonLoadingMark } from "./common/berryon-loading-mark";

export function LoadingScreen({
  fullScreen = true,
  label,
  className,
}: {
  fullScreen?: boolean;
  label?: string;
  className?: string;
}) {
  const { t, ready } = useTranslation("common", { i18n, useSuspense: false });
  const defaultLabel = ready ? t("status.loading") : common.status.loading;
  const text = label ?? defaultLabel;
  return (
    <output
      className={cn(
        "flex flex-col items-center justify-center gap-3 bg-background",
        fullScreen ? "fixed inset-0 z-50" : "py-8",
        className,
      )}
      aria-live="polite"
    >
      <BerryonLoadingMark />
      <span className="text-sm text-muted-foreground">{text}</span>
    </output>
  );
}
