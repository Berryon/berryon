import { CaretDownIcon, PlusIcon, XIcon } from "@phosphor-icons/react";
import type { GenerationTaskResult, GenerationTaskSummary } from "@repo/shared";
import { formatCostUsd } from "@repo/shared";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { CdnImage } from "@/components/common/cdn-image";
import { Button } from "@/components/ui/button";
import { useFlowHistory } from "@/hooks/use-flow-history";
import {
  getHistoryGroupLabelKey,
  getHistoryPanelView,
  getHistoryStatusLabelKey,
  getHistoryTaskMediaType,
  getHistoryTaskResults,
  getHistoryTaskTitle,
  groupHistoryTasks,
  type HistoryDateGroup,
  type HistoryInsertOutcome,
} from "@/lib/node-flow-history-insert";
import { nodeFlowVideoThumbnailUrl } from "@/lib/node-flow-video-thumbnail";
import { nodeFlowWheelGuard } from "./wheel-guard";
import "./history-panel.css";

export interface NodeFlowHistoryPanelProps {
  projectId: string;
  open: boolean;
  disabled: boolean;
  onClose: () => void;
  onInsert: (task: GenerationTaskSummary, result: GenerationTaskResult) => HistoryInsertOutcome;
}

function stopCanvasEvent(event: { stopPropagation: () => void }) {
  event.stopPropagation();
}

export function NodeFlowHistoryPanel(props: NodeFlowHistoryPanelProps) {
  const { t, i18n } = useTranslation("nodeFlow");
  const history = useFlowHistory(props.projectId, props.open);
  const [insertedKeys, setInsertedKeys] = useState<ReadonlySet<string>>(() => new Set());
  const [collapsedGroups, setCollapsedGroups] = useState<ReadonlySet<HistoryDateGroup>>(
    () => new Set(),
  );
  const [feedback, setFeedback] = useState<{ tone: "error" | "success"; message: string } | null>(
    null,
  );
  // Escape must close the panel from anywhere, matching the library panel: the aside's own
  // onKeyDown only fires when focus is inside it, which is not guaranteed after rail clicks.
  useEffect(() => {
    if (!props.open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented || event.isComposing) return;
      if (event.target instanceof Element) {
        const target = event.target;
        if (
          target.closest(
            '[role="dialog"], [role="menu"], input, textarea, select, [contenteditable="true"]',
          )
        )
          return;
      }
      if (
        document.querySelector(
          '[role="dialog"][data-state="open"], [role="menu"][data-state="open"]',
        )
      )
        return;
      event.preventDefault();
      event.stopPropagation();
      props.onClose();
    };
    window.addEventListener("keydown", handleKeyDown, true);
    return () => window.removeEventListener("keydown", handleKeyDown, true);
  }, [props.open, props.onClose]);

  useEffect(() => {
    if (!feedback) return;
    const timer = window.setTimeout(() => setFeedback(null), 4000);
    return () => window.clearTimeout(timer);
  }, [feedback]);

  useEffect(() => {
    if (props.disabled) setFeedback(null);
  }, [props.disabled]);

  // The panel stays mounted while closed, so reset the local collapse state on every open.
  useEffect(() => {
    if (props.open) setCollapsedGroups(new Set());
  }, [props.open]);

  if (!props.open) return null;

  const language = i18n.resolvedLanguage ?? i18n.language ?? "en";
  const timeFormatter = new Intl.DateTimeFormat(language, { hour: "2-digit", minute: "2-digit" });
  const dateTimeFormatter = new Intl.DateTimeFormat(language, {
    dateStyle: "medium",
    timeStyle: "short",
  });
  const formatTime = (createdAt: string, group: HistoryDateGroup) => {
    const created = new Date(createdAt);
    if (!Number.isFinite(created.getTime())) return "";
    return (group === "earlier" ? dateTimeFormatter : timeFormatter).format(created);
  };
  const view = getHistoryPanelView(history.status, history.tasks.length);
  const sections = groupHistoryTasks(history.tasks, new Date());
  const untitled = t("history.untitled");

  const insertResult = (task: GenerationTaskSummary, result: GenerationTaskResult) => {
    if (props.disabled) return;
    const key = `${task.id}:${result.mediaId}`;
    let outcome: HistoryInsertOutcome;
    try {
      outcome = props.onInsert(task, result);
    } catch {
      outcome = "failed";
    }
    if (outcome === "inserted") {
      setInsertedKeys((previous) => new Set(previous).add(key));
      setFeedback({ tone: "success", message: t("history.inserted") });
    } else if (outcome === "failed" || outcome === "invalid") {
      setFeedback({ tone: "error", message: t("history.insertFailed") });
    }
  };

  const loadMoreOnScroll = (event: { currentTarget: HTMLDivElement }) => {
    const element = event.currentTarget;
    if (element.scrollHeight - element.scrollTop - element.clientHeight < 120) history.loadMore();
  };

  const renderResult = (
    task: GenerationTaskSummary,
    result: GenerationTaskResult,
    title: string,
  ) => {
    const key = `${task.id}:${result.mediaId}`;
    const inserted = insertedKeys.has(key);
    return (
      <figure className="nf-history-result" key={result.mediaId}>
        <a
          className="nf-history-thumb"
          href={result.url}
          target="_blank"
          rel="noreferrer"
          aria-label={`${t("history.viewDetails")}: ${title}`}
        >
          {result.mediaType === "video" ? (
            <video
              className="nf-history-video"
              src={nodeFlowVideoThumbnailUrl(result.url)}
              muted
              playsInline
              preload="metadata"
            />
          ) : (
            <CdnImage src={result.url} alt="" loading="lazy" />
          )}
          <span className="nf-history-detail">{t("history.viewDetails")}</span>
        </a>
        <Button
          type="button"
          className="nf-history-insert"
          variant={inserted ? "ghost" : "secondary"}
          size="sm"
          disabled={props.disabled || inserted}
          aria-label={`${t("history.insert")}: ${title}`}
          onClick={() => insertResult(task, result)}
        >
          <PlusIcon aria-hidden="true" />
          {inserted ? t("history.inserted") : t("history.insert")}
        </Button>
      </figure>
    );
  };

  const renderTask = (task: GenerationTaskSummary, group: HistoryDateGroup) => {
    const title = getHistoryTaskTitle(untitled, task);
    const results = getHistoryTaskResults(task);
    const mediaType = getHistoryTaskMediaType(task);
    return (
      <article className="nf-history-task" key={task.id}>
        <header className="nf-history-task-head">
          <span className="nf-history-kind">
            {t(mediaType === "image" ? "history.typeImage" : "history.typeVideo")}
          </span>
          <time className="nf-history-time" dateTime={task.createdAt}>
            {formatTime(task.createdAt, group)}
          </time>
        </header>
        <p className="nf-history-title" title={title}>
          {title}
        </p>
        <p className="nf-history-meta">
          <span>{t("history.resultCount", { count: results.length })}</span>
          {task.reservationStatus === "consumed" && task.reservedMicroUsd > 0 && (
            <span>
              {t("history.charged", {
                cost: formatCostUsd(task.chargedMicroUsd ?? task.reservedMicroUsd),
              })}
            </span>
          )}
          {task.status !== "succeeded" && (
            <span className="nf-history-state" data-status={task.status}>
              {t(getHistoryStatusLabelKey(task.status))}
            </span>
          )}
        </p>
        {task.status === "succeeded" && results.length > 0 && (
          <div className="nf-history-results">
            {results.map((result) => renderResult(task, result, title))}
          </div>
        )}
      </article>
    );
  };

  return (
    <aside
      ref={nodeFlowWheelGuard}
      className="nf-history nodrag nopan nowheel"
      aria-label={t("history.title")}
      onPointerDown={stopCanvasEvent}
      onClick={stopCanvasEvent}
      onDoubleClick={stopCanvasEvent}
      onKeyDown={(event) => {
        // Keep canvas shortcuts out while focus is inside the panel; Escape close is handled by
        // the window capture listener so it also works when focus sits outside the panel.
        event.stopPropagation();
      }}
    >
      <header className="nf-history-header">
        <strong>{t("history.title")}</strong>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={t("history.close")}
          onClick={props.onClose}
        >
          <XIcon aria-hidden="true" />
        </Button>
      </header>
      <div className="nf-history-scroll" onScroll={loadMoreOnScroll}>
        {view === "loading" && (
          <p className="nf-history-status" role="status">
            {t("loading")}
          </p>
        )}
        {view === "error" && (
          <div className="nf-history-status nf-history-error" role="alert">
            <p>{t("history.loadFailed")}</p>
            <Button type="button" variant="outline" size="sm" onClick={history.reload}>
              {t("history.retry")}
            </Button>
          </div>
        )}
        {view === "empty" && <p className="nf-history-status">{t("history.empty")}</p>}
        {view === "list" &&
          sections.map((section) => {
            const collapsed = collapsedGroups.has(section.group);
            const label = t(`history.${getHistoryGroupLabelKey(section.group)}`);
            return (
              <section
                key={section.group}
                className="nf-history-section"
                aria-label={label}
                data-collapsed={collapsed || undefined}
              >
                <h3>
                  <button
                    type="button"
                    className="nf-history-section-toggle"
                    aria-expanded={!collapsed}
                    aria-controls={`nf-history-section-${section.group}`}
                    onClick={() =>
                      setCollapsedGroups((previous) => {
                        const next = new Set(previous);
                        if (next.has(section.group)) next.delete(section.group);
                        else next.add(section.group);
                        return next;
                      })
                    }
                  >
                    <CaretDownIcon
                      className="nf-history-section-chevron"
                      aria-hidden
                      weight="bold"
                    />
                    <span className="nf-history-section-label">{label}</span>
                    <span className="nf-history-section-count">{section.tasks.length}</span>
                  </button>
                </h3>
                <div id={`nf-history-section-${section.group}`} hidden={collapsed}>
                  {section.tasks.map((task) => renderTask(task, section.group))}
                </div>
              </section>
            );
          })}
        {view === "list" && history.loadMoreFailed && (
          <div className="nf-history-status nf-history-error" role="alert">
            <p>{t("history.loadFailed")}</p>
            <Button type="button" variant="outline" size="sm" onClick={history.retryLoadMore}>
              {t("history.retry")}
            </Button>
          </div>
        )}
        {view === "list" && history.hasMore && !history.loadMoreFailed && (
          <Button
            type="button"
            className="nf-history-load-more"
            variant="ghost"
            size="sm"
            disabled={history.loadingMore}
            onClick={history.loadMore}
          >
            {history.loadingMore ? t("loading") : t("history.loadMore")}
          </Button>
        )}
      </div>
      <p
        className="nf-history-feedback"
        data-tone={feedback?.tone}
        role="status"
        aria-live="polite"
      >
        {feedback?.message ?? ""}
      </p>
    </aside>
  );
}
