import { ArrowsOutSimpleIcon, ImagesIcon, PlayIcon } from "@phosphor-icons/react";
import type { GenerationTaskResult, GenerationTaskSummary } from "@repo/shared";
import { formatCostUsd } from "@repo/shared";
import {
  Component,
  type ComponentType,
  lazy,
  type ReactNode,
  Suspense,
  useEffect,
  useMemo,
  useState,
} from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Shimmer } from "@/components/ui/shimmer";
import { useFlowHistory, useHistoryUserId } from "@/hooks/use-flow-history";
import { useBillingEnabled } from "@/lib/billing-display";
import {
  getHistoryTaskResults,
  getHistoryTaskTitle,
  getHistoryVideoDuration,
  type HistoryInsertOutcome,
} from "@/lib/node-flow-history-insert";
import { formatNodeFlowVideoTime } from "@/lib/node-flow-video-controls";
import { useOptionalNodeFlowUI } from "./context";
import type { NodeFlowHistoryViewerProps } from "./history-viewer";
import { type DropPoint, LibraryMedia } from "./library-media";

/** Seam for the viewer chunk; tests replace `load` to simulate an offline / stale-hash failure. */
export const historyViewerChunk = { load: () => import("./history-viewer") };

// The viewer pulls in the zoom/video players and the canvas i18n namespace; load it on first use.
// A rejected `lazy` stays rejected, so a failed load drops it and the next open builds a new one.
let viewer: {
  load: () => Promise<unknown>;
  Component: ComponentType<NodeFlowHistoryViewerProps>;
} | null = null;
function getHistoryViewer() {
  const load = historyViewerChunk.load;
  if (viewer?.load !== load) viewer = { load, Component: lazy(load) };
  return viewer.Component;
}
function resetHistoryViewer() {
  viewer = null;
}

/**
 * Keeps a failed viewer load (chunk or on-demand i18n namespace) local: the viewer closes with a
 * message instead of the error reaching the root boundary and taking down the editor.
 */
class HistoryViewerBoundary extends Component<
  { onFailed: () => void; children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    resetHistoryViewer();
    this.props.onFailed();
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

interface GeneratedResult {
  task?: GenerationTaskSummary;
  result: GenerationTaskResult;
  title: string;
}
interface ViewedResult extends GeneratedResult {
  returnFocusTo: HTMLElement;
}

export interface NodeFlowHistoryPanelProps {
  projectId: string;
  open: boolean;
  disabled: boolean;
  onClose: () => void;
  search?: string;
  onInsertLocal?: (
    result: GenerationTaskResult,
    title: string,
    point?: DropPoint,
  ) => HistoryInsertOutcome;
  onInsert: (
    task: GenerationTaskSummary,
    result: GenerationTaskResult,
    point?: DropPoint,
  ) => HistoryInsertOutcome;
}

export function NodeFlowHistoryPanel(props: NodeFlowHistoryPanelProps) {
  // The viewer holds media URLs and insertion callbacks independently of the query cache.
  // Discard them in the same render that changes the account or project.
  const userId = useHistoryUserId();
  return <ScopedHistoryPanel key={JSON.stringify([userId, props.projectId])} {...props} />;
}

function ScopedHistoryPanel(props: NodeFlowHistoryPanelProps) {
  const { t } = useTranslation("nodeFlow");
  const billingEnabled = useBillingEnabled();
  const history = useFlowHistory(props.projectId, props.open);
  const ui = useOptionalNodeFlowUI();
  // What is on the canvas right now is the truth for "added": deleting the node frees the result.
  const canvasMedia = useMemo(() => {
    const ids = new Set<string>();
    for (const node of ui?.document.nodes ?? []) if (node.media) ids.add(node.media.id);
    return ids;
  }, [ui?.document.nodes]);
  const [insertedKeys, setInsertedKeys] = useState<ReadonlySet<string>>(() => new Set());
  const [viewing, setViewing] = useState<ViewedResult | null>(null);
  const [feedback, setFeedback] = useState<{ tone: "error" | "success"; message: string } | null>(
    null,
  );
  useEffect(() => {
    if (!feedback) return;
    const timer = window.setTimeout(() => setFeedback(null), 4000);
    return () => window.clearTimeout(timer);
  }, [feedback]);

  useEffect(() => {
    if (props.disabled) setFeedback(null);
  }, [props.disabled]);

  useEffect(() => {
    if (!props.open) setViewing(null);
  }, [props.open]);
  if (!props.open) return null;
  const Viewer = getHistoryViewer();
  const media = new Map<string, GeneratedResult>();
  const query = props.search?.trim().toLowerCase();
  for (const task of history.tasks) {
    if (task.status !== "succeeded") continue;
    const title = getHistoryTaskTitle(t("history.untitled"), task);
    for (const result of getHistoryTaskResults(task)) {
      if (!media.has(result.mediaId)) media.set(result.mediaId, { task, title, result });
    }
  }
  if (props.onInsertLocal && ui) {
    const titles = new Map(ui.document.nodes.map((node) => [node.id, node.title]));
    for (const run of [...ui.document.runs].reverse()) {
      if (run.status !== "succeeded") continue;
      for (const result of run.results) {
        if (media.has(result.mediaId)) continue;
        media.set(result.mediaId, {
          result,
          title: titles.get(run.nodeId) || t("history.untitled"),
        });
      }
    }
  }
  const entries = Array.from(media.values()).filter(
    ({ title }) => !query || title.toLowerCase().includes(query),
  );
  const isInserted = ({ result }: GeneratedResult) =>
    ui ? canvasMedia.has(result.mediaId) : insertedKeys.has(result.mediaId);
  const insertResult = ({ task, result, title }: GeneratedResult, point?: DropPoint) => {
    if (props.disabled) return;
    let outcome: HistoryInsertOutcome;
    try {
      outcome = task
        ? props.onInsert(task, result, point)
        : (props.onInsertLocal?.(result, title, point) ?? "invalid");
    } catch {
      outcome = "failed";
    }
    if (outcome === "inserted") {
      setInsertedKeys((previous) => new Set(previous).add(result.mediaId));
      setFeedback({ tone: "success", message: t("history.inserted") });
    } else if (outcome === "failed" || outcome === "invalid")
      setFeedback({ tone: "error", message: t("history.insertFailed") });
  };
  const failed = history.status === "error" || history.loadMoreFailed;
  return (
    <section aria-label={t("library.generated")} className="flex min-h-0 flex-1 flex-col">
      <div
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-0.5"
        aria-busy={history.refreshing}
        onScroll={(event) => {
          const el = event.currentTarget;
          if (el.scrollHeight - el.scrollTop - el.clientHeight < 120) history.loadMore();
        }}
      >
        <ul className="grid grid-cols-3 gap-1.5">
          {entries.map((item) => {
            const { task, title, result } = item;
            const duration = task ? getHistoryVideoDuration(task) : null;
            return (
              <li
                key={result.mediaId}
                className="group relative aspect-square [content-visibility:auto]"
              >
                <LibraryMedia
                  src={result.url}
                  title={title}
                  cover={result.coverUrl}
                  mediaType={result.mediaType}
                  label={`${t("history.insert")}: ${title}`}
                  disabled={props.disabled}
                  onInsert={(point) => insertResult(item, point)}
                >
                  {result.mediaType === "video" && (
                    <span
                      data-video
                      className="absolute right-1 bottom-1 flex items-center gap-1 rounded-md bg-background/75 px-1 py-0.5 text-[11px]"
                    >
                      <PlayIcon weight="fill" />
                      {duration !== null && (
                        <span data-duration>{formatNodeFlowVideoTime(duration)}</span>
                      )}
                    </span>
                  )}
                </LibraryMedia>
                <Button
                  type="button"
                  variant="secondary"
                  size="icon"
                  aria-haspopup="dialog"
                  className="absolute top-1 right-1 size-7 bg-popover/90 pointer-fine:opacity-0 group-hover:opacity-100 group-focus-within:opacity-100"
                  aria-label={`${t("history.viewDetails")}: ${title}`}
                  onClick={(e) => setViewing({ ...item, returnFocusTo: e.currentTarget })}
                >
                  <ArrowsOutSimpleIcon />
                </Button>
                {task &&
                  billingEnabled &&
                  task.reservationStatus === "consumed" &&
                  task.reservedMicroUsd > 0 && (
                    <span className="pointer-events-none absolute top-1 left-1 hidden rounded-md bg-background/90 px-1 text-[11px] group-hover:block group-focus-within:block">
                      {t("history.charged", {
                        cost: formatCostUsd(task.chargedMicroUsd ?? task.reservedMicroUsd),
                      })}
                    </span>
                  )}
              </li>
            );
          })}
        </ul>
        {!entries.length &&
          !failed &&
          (history.status === "loading" ? (
            <Shimmer role="status" className="block py-10 text-center text-xs">
              {t("loading")}
            </Shimmer>
          ) : (
            <div className="flex flex-col items-center gap-3 py-12 text-center text-xs text-muted-foreground">
              <ImagesIcon className="size-6" />
              {t(query ? "library.noResults" : "history.empty")}
            </div>
          ))}
        {failed ? (
          <div className="py-5 text-center text-xs text-destructive" role="alert">
            <p>{t(history.loadMoreFailed ? "history.loadMoreFailed" : "history.loadFailed")}</p>
            <Button
              variant="ghost"
              size="sm"
              onClick={history.loadMoreFailed ? history.retryLoadMore : history.reload}
            >
              {t("history.retry")}
            </Button>
          </div>
        ) : (
          history.hasMore && (
            <Button
              variant="ghost"
              className="mt-2 w-full text-xs"
              size="sm"
              disabled={history.loadingMore}
              onClick={history.loadMore}
            >
              {t(history.loadingMore ? "loading" : "history.loadMore")}
            </Button>
          )
        )}
      </div>
      {viewing && (
        <HistoryViewerBoundary
          key={viewing.result.mediaId}
          onFailed={() => {
            viewing.returnFocusTo.focus();
            setViewing(null);
            setFeedback({ tone: "error", message: t("history.viewerFailed") });
          }}
        >
          <Suspense fallback={null}>
            <Viewer
              result={viewing.result}
              title={viewing.title}
              durationHint={viewing.task ? getHistoryVideoDuration(viewing.task) : null}
              inserted={isInserted(viewing)}
              insertDisabled={props.disabled}
              feedback={feedback}
              onInsert={() => insertResult(viewing)}
              onClose={() => setViewing(null)}
              returnFocusTo={viewing.returnFocusTo}
            />
          </Suspense>
        </HistoryViewerBoundary>
      )}
      <p
        className="text-center text-xs text-muted-foreground data-[tone=error]:text-destructive"
        data-tone={feedback?.tone}
        role="status"
        aria-live="polite"
      >
        {feedback?.message ?? ""}
      </p>
    </section>
  );
}
