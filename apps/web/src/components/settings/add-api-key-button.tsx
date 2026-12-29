import { useTranslation } from "react-i18next";
import { type ApiKeyNeed, getAiStepLabelKey, getAiSteps, runAiStep } from "@/lib/api-keys";
import { cn } from "@/lib/utils";

export function AddApiKeyButton({
  className,
  need = "chat",
}: {
  className?: string;
  need?: ApiKeyNeed;
}) {
  const { t } = useTranslation("common");
  return getAiSteps(need).map((step, index) => (
    <button
      key={step}
      type="button"
      data-add-api-key={step}
      onClick={() => void runAiStep(step)}
      className={cn(
        "inline-flex h-8 shrink-0 items-center rounded-full px-3 text-xs font-medium whitespace-nowrap focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring",
        index === 0
          ? "bg-primary text-primary-foreground transition-opacity hover:opacity-90"
          : "border border-border bg-card text-foreground transition-colors hover:bg-accent",
        className,
      )}
    >
      {t(getAiStepLabelKey(step))}
    </button>
  ));
}
