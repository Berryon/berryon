import { CopyIcon } from "@phosphor-icons/react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { CanvasGenerationTask } from "@/stores/use-generation-task-store";
import { getReadableTaskParams } from "./task-center-utils";

export function TaskPromptSummary({
  title,
  prompt,
  className,
}: {
  title: string;
  prompt: string;
  className?: string;
}) {
  const { t } = useTranslation("canvas");
  const trimmedPrompt = prompt.trim();
  const hasPrompt = trimmedPrompt.length > 0;

  const copyPrompt = async () => {
    if (!hasPrompt) return;
    try {
      await navigator.clipboard.writeText(trimmedPrompt);
      toast.success(t("rail.taskDetail.copied"));
    } catch {
      toast.error(t("rail.taskActions.requestFailed"));
    }
  };

  return (
    <div className={cn("group/prompt pointer-events-auto relative min-w-0", className)}>
      <p className="line-clamp-2 text-sm font-medium leading-5 text-foreground">{title}</p>
      {hasPrompt ? (
        <div className="pointer-events-none absolute left-0 top-full z-30 mt-2 w-[min(760px,calc(100vw-4rem))] translate-y-1 rounded-lg border border-border bg-popover p-3 opacity-0 shadow-2xl backdrop-blur-sm transition duration-150 group-hover/prompt:pointer-events-auto group-hover/prompt:translate-y-0 group-hover/prompt:opacity-100 group-focus-within/prompt:pointer-events-auto group-focus-within/prompt:translate-y-0 group-focus-within/prompt:opacity-100">
          <div className="mb-2 flex items-center justify-between gap-2">
            <span className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
              {t("rail.taskDetail.section.prompt")}
            </span>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-7 px-2 text-[11px]"
              onClick={(event) => {
                event.stopPropagation();
                void copyPrompt();
              }}
            >
              <CopyIcon className="h-3.5 w-3.5" />
              {t("rail.taskDetail.action.copyPrompt")}
            </Button>
          </div>
          <p className="max-h-56 overflow-y-auto whitespace-pre-wrap wrap-break-word text-sm leading-6 text-foreground">
            {trimmedPrompt}
          </p>
        </div>
      ) : null}
    </div>
  );
}

export function TaskParamChips({
  task,
  className,
}: {
  task: CanvasGenerationTask;
  className?: string;
}) {
  const { t } = useTranslation("canvas");
  const params = getReadableTaskParams(task);
  if (params.length === 0) return null;

  return (
    <div className={cn("flex flex-wrap gap-1.5", className)}>
      {params.map((row) => (
        <span
          key={`${row.labelKey}-${row.value}`}
          className="inline-flex items-center gap-1 rounded-md border border-border/70 bg-background/55 px-2 py-1 text-[11px] leading-none text-muted-foreground"
        >
          <span>{t(`rail.taskDetail.param.${row.labelKey}`)}</span>
          <span className="font-mono text-foreground">{row.value}</span>
        </span>
      ))}
    </div>
  );
}
