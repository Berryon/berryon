import type { AdminGenerationTaskSummary } from "@repo/shared";
import type { BadgeProps } from "@/components/ui/badge";

type Language = "en" | "zh-CN";

const statusVariants: Record<AdminGenerationTaskSummary["status"], BadgeProps["variant"]> = {
  awaiting_submission: "outline",
  queued: "outline",
  running: "secondary",
  succeeded: "default",
  failed: "destructive",
  cancelled: "outline",
};

export function getTaskStatusVariant(
  status: AdminGenerationTaskSummary["status"],
): BadgeProps["variant"] {
  return statusVariants[status];
}

export function formatTaskDateTime(value: string, language: Language): string {
  return new Intl.DateTimeFormat(language === "zh-CN" ? "zh-CN" : "en-US", {
    dateStyle: "medium",
    timeStyle: "medium",
  }).format(new Date(value));
}

export function formatTaskDuration(startedAt: string | null, finishedAt: string | null): string {
  if (!startedAt || !finishedAt) return "—";
  const milliseconds = Math.max(0, Date.parse(finishedAt) - Date.parse(startedAt));
  if (milliseconds < 1_000) return `${milliseconds}ms`;
  return `${(milliseconds / 1_000).toFixed(1)}s`;
}
