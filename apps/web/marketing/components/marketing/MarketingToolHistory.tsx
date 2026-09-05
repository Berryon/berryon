import { CdnImage } from "@/components/common/cdn-image";
import { getMarketingToolHistory } from "@/lib/marketing-tool-client";
import { SpinnerGap, WarningCircle } from "@phosphor-icons/react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { componentCopy } from "../../data/locales/components";
import type { MarketingLocale } from "../../lib/i18n";
import { ACTIVE_TASK_STATUSES, type MarketingToolTaskSummary } from "../../lib/marketing-tools-api";

type Props = {
  isSignedIn: boolean;
  locale: MarketingLocale;
  onSelect: (task: MarketingToolTaskSummary) => void;
  selectedTaskId?: string;
  toolSlug: string;
};

const dateLocales: Record<MarketingLocale, string> = {
  en: "en-US",
  "zh-CN": "zh-CN",
  ja: "ja-JP",
  ko: "ko-KR",
};

export function MarketingToolHistory({
  isSignedIn,
  locale,
  onSelect,
  selectedTaskId,
  toolSlug,
}: Props) {
  const copy = componentCopy[locale].marketingToolRunner;
  const [tasks, setTasks] = useState<MarketingToolTaskSummary[]>([]);
  const [error, setError] = useState(false);

  const refresh = useCallback(async () => {
    if (!isSignedIn) return;
    try {
      setTasks((await getMarketingToolHistory(toolSlug)) as MarketingToolTaskSummary[]);
      setError(false);
    } catch {
      setError(true);
    }
  }, [isSignedIn, toolSlug]);

  useEffect(() => {
    if (!isSignedIn) {
      setTasks([]);
      setError(false);
      return;
    }
    if (selectedTaskId) setError(false);
    void refresh();
  }, [isSignedIn, refresh, selectedTaskId]);

  const hasActiveTask = tasks.some((task) => ACTIVE_TASK_STATUSES.has(task.status));
  useEffect(() => {
    if (!hasActiveTask) return;
    const timer = window.setInterval(() => void refresh(), 5000);
    return () => window.clearInterval(timer);
  }, [hasActiveTask, refresh]);

  const dateFormatter = useMemo(
    () =>
      new Intl.DateTimeFormat(dateLocales[locale], {
        dateStyle: "medium",
        timeStyle: "short",
      }),
    [locale],
  );

  if (!isSignedIn || (!tasks.length && !error)) return null;

  return (
    <div className="mx-auto mt-8 w-full max-w-6xl border-border border-t pt-6">
      <div className="flex items-center justify-between gap-4">
        <h3 className="font-medium text-sm">{copy.history.title}</h3>
        {error ? <p className="text-destructive text-xs">{copy.history.loadFailed}</p> : null}
      </div>
      {tasks.length ? (
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {tasks.map((task) => {
            const result = task.results?.find((item) => item.mediaType === "image");
            const layerCount = task.results?.filter((item) => item.layerMetadata).length ?? 0;
            const resultCount = task.results?.length ?? 0;
            const active = ACTIVE_TASK_STATUSES.has(task.status);
            const failed = task.status === "failed" || task.status === "cancelled";
            const displayStatus = task.status === "awaiting_submission" ? "queued" : task.status;
            return (
              <button
                aria-label={copy.history.preview}
                className={`grid grid-cols-[4.5rem_1fr] gap-3 rounded-2xl border p-2 text-left transition hover:border-foreground/25 ${
                  selectedTaskId === task.id
                    ? "border-foreground/35 bg-foreground/3"
                    : "border-border"
                }`}
                key={task.id}
                onClick={() => onSelect(task)}
                type="button"
              >
                <div className="flex aspect-square items-center justify-center overflow-hidden rounded-xl bg-muted">
                  {result ? (
                    <CdnImage
                      alt=""
                      className="h-full w-full object-cover"
                      height={result.height}
                      src={result.url}
                      width={result.width}
                    />
                  ) : active ? (
                    <SpinnerGap aria-hidden="true" className="h-5 w-5 animate-spin" />
                  ) : failed ? (
                    <WarningCircle aria-hidden="true" className="h-5 w-5 text-destructive" />
                  ) : null}
                </div>
                <span className="min-w-0 self-center">
                  <span className="block font-medium text-sm">{copy.status[displayStatus]}</span>
                  <span className="mt-1 block text-muted-foreground text-xs">
                    {dateFormatter.format(new Date(task.createdAt))}
                  </span>
                  {layerCount || resultCount ? (
                    <span className="mt-1 block text-muted-foreground text-xs">
                      {layerCount || resultCount}{" "}
                      {layerCount ? copy.history.layers : copy.history.results}
                    </span>
                  ) : null}
                </span>
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
