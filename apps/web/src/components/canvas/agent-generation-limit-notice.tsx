import { Button } from "@/components/ui/button";
import { parseActiveGenerationLimitDetails } from "@/lib/active-generation-limit";
import { openGenerationTasksPanel } from "@/stores/use-canvas-rail-store";
import { openSubscriptionDialog } from "@/stores/use-subscription-store";
import { useTranslation } from "react-i18next";

interface AgentGenerationLimitNoticeProps {
  details?: Record<string, unknown>;
  showTitle?: boolean;
}

export function AgentGenerationLimitNotice({
  details,
  showTitle = true,
}: AgentGenerationLimitNoticeProps) {
  const { t } = useTranslation("canvas");
  const { limit, activeCount, upgradeAvailable } = parseActiveGenerationLimitDetails(details);
  const hasCounts = limit !== null && activeCount !== null;

  return (
    <div className="min-w-0">
      {showTitle ? (
        <p className="font-medium leading-5 text-foreground">{t("chat.generationLimit.title")}</p>
      ) : null}
      <p
        className={`${showTitle ? "mt-1" : ""} whitespace-normal wrap-break-word text-xs leading-5 text-muted-foreground`}
      >
        {t(
          hasCounts ? "chat.generationLimit.description" : "chat.generationLimit.fallback",
          hasCounts ? { limit, activeCount } : undefined,
        )}
      </p>
      <div className="mt-2.5 flex flex-wrap gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-7 rounded-full px-3 text-[11px]"
          onClick={openGenerationTasksPanel}
        >
          {t("chat.generationLimit.viewTasks")}
        </Button>
        {upgradeAvailable ? (
          <Button
            type="button"
            size="sm"
            className="h-7 rounded-full px-3 text-[11px]"
            onClick={() => openSubscriptionDialog()}
          >
            {t("chat.generationLimit.upgrade")}
          </Button>
        ) : null}
      </div>
    </div>
  );
}
