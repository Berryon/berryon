import { ArrowClockwiseIcon } from "@phosphor-icons/react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { BerryOrbit } from "@/components/common/berryon-loader";
import { Button } from "@/components/ui/button";
import { useGenerationTaskStore } from "@/stores/use-generation-task-store";

export function GenerationTaskRetryButton({ taskId }: { taskId: string }) {
  const { t } = useTranslation("canvas");
  const retryTasks = useGenerationTaskStore((state) => state.retryTasks);
  const isRetrying = useGenerationTaskStore((state) => state.retryingTaskIds.has(taskId));

  const handleRetry = async () => {
    if (isRetrying) return;
    try {
      await retryTasks([taskId]);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t("rail.taskActions.retryFailed"));
    }
  };

  return (
    <Button
      type="button"
      variant="secondary"
      size="sm"
      aria-busy={isRetrying}
      disabled={isRetrying}
      className="mt-2 h-8 w-full rounded-[10px] text-xs"
      onClick={() => void handleRetry()}
    >
      {isRetrying ? (
        <BerryOrbit className="size-3.5" />
      ) : (
        <ArrowClockwiseIcon className="size-3.5" />
      )}
      {t("rail.taskActions.retry")}
    </Button>
  );
}
