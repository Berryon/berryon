import { ArrowClockwiseIcon } from "@phosphor-icons/react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useGenerationTaskStore } from "@/stores/use-generation-task-store";

export function GenerationTaskRetryButton({ taskId }: { taskId: string }) {
  const { t } = useTranslation("canvas");
  const retryTasks = useGenerationTaskStore((state) => state.retryTasks);
  const [isRetrying, setIsRetrying] = useState(false);

  const handleRetry = async () => {
    if (isRetrying) return;
    setIsRetrying(true);
    try {
      await retryTasks([taskId]);
      toast.success(t("rail.taskCenter.retryRequested"));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t("rail.taskActions.retryFailed"));
    } finally {
      setIsRetrying(false);
    }
  };

  return (
    <Button
      type="button"
      variant="secondary"
      size="sm"
      disabled={isRetrying}
      className="mt-2 h-8 w-full rounded-[10px] text-xs"
      onClick={() => void handleRetry()}
    >
      <ArrowClockwiseIcon className={`h-3.5 w-3.5 ${isRetrying ? "animate-spin" : ""}`} />
      {t("rail.taskActions.retry")}
    </Button>
  );
}
