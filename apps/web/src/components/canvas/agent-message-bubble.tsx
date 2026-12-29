import {
  ArrowsOutSimpleIcon,
  CaretRightIcon,
  CheckCircleIcon,
  CopyIcon,
  CrosshairIcon,
  DownloadSimpleIcon,
  ImageIcon,
  PuzzlePieceIcon,
  VideoCameraIcon,
  WarningIcon,
} from "@phosphor-icons/react";
import {
  type ActionStatus,
  type AgentMessageGenerationTaskSegment,
  type AgentMessageSegment,
  type AgentQuestion,
  ERROR_CODES,
  formatCostUsd,
} from "@repo/shared";
import { memo, type ReactNode, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import Markdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import { toast } from "sonner";
import { AddApiKeyButton } from "@/components/settings/add-api-key-button";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Shimmer } from "@/components/ui/shimmer";
import { isActiveGenerationLimitError } from "@/lib/active-generation-limit";
import { getApiKeyCopy, getApiKeyNeed } from "@/lib/api-keys";
import { billingEnabled } from "@/lib/billing-display";
import { resolveGenerationErrorMessage } from "@/lib/generation-preparation-error";
import { keyedMessageSegments, withOccurrenceKeys } from "@/lib/list-keys";
import { cn } from "@/lib/utils";
import { type ChatMessage, useAgentStore } from "@/stores/use-agent-store";
import { useGenerationTaskStore } from "@/stores/use-generation-task-store";
import { openRechargeDialog } from "@/stores/use-recharge-store";
import { getAgentActionFailureCta } from "./agent-action-failure";
import { AgentBalanceBlock, isBalanceBlockedRun } from "./agent-balance-block";
import { getToolLabel, locateMediaOnCanvas } from "./agent-event-cards";
import { AgentGenerationLimitNotice } from "./agent-generation-limit-notice";
import {
  getAgentTaskFallbackAspectRatio,
  getAgentTaskResultAspectRatio,
  getAgentTaskResultGridClass,
  getAgentTaskResultTileClass,
} from "./agent-generation-task-layout";
import { AgentInspiration } from "./agent-inspiration";
import { AgentMessageErrorCard } from "./agent-message-error-card";
import { AgentMessageModeLabel } from "./agent-message-mode-label";
import { AgentMessageRoleLabel } from "./agent-message-role-label";
import { AgentProcessTrace, buildAgentProcessTrace } from "./agent-process-trace";
import { AgentQuestionCard } from "./agent-question-card";
import { isGenerationTaskSubmissionUnknown } from "./generation-task-panel-utils";
import { GenerationTaskResultImage } from "./generation-task-result-image";
import { GenerationTaskRetryButton } from "./generation-task-retry-button";
import { MediaPlaceholder } from "./media-placeholder";
import { downloadTaskResult } from "./task-center/task-center-utils";
import { TaskResultPreviewDialog } from "./task-center/task-result-preview-dialog";
import { UserPinList } from "./user-pin-list";
import { UserReferenceChip } from "./user-reference-chip";

const REMARK_PLUGINS = [remarkGfm];

const BASE_MARKDOWN_COMPONENTS: Components = {
  p: ({ children }) => <p className="mb-2 last:mb-0 wrap-break-word">{children}</p>,
  strong: ({ children }) => <strong className="font-semibold">{children}</strong>,
  ul: ({ children }) => <ul className="mb-2 list-disc pl-4 last:mb-0">{children}</ul>,
  ol: ({ children }) => <ol className="mb-2 list-decimal pl-4 last:mb-0">{children}</ol>,
  li: ({ children }) => <li className="mb-0.5">{children}</li>,
  code: ({ children }) => (
    <code className="rounded bg-background/60 px-1 py-0.5 text-xs">{children}</code>
  ),
  pre: ({ children }) => (
    <pre className="my-2 overflow-x-auto rounded-[10px] bg-background/60 p-2 text-xs">
      {children}
    </pre>
  ),
  table: ({ children }) => (
    <div className="my-2 overflow-x-auto">
      <table className="w-full border-collapse text-xs">{children}</table>
    </div>
  ),
  thead: ({ children }) => <thead className="border-b border-border">{children}</thead>,
  th: ({ children }) => (
    <th className="px-2 py-1 text-left font-semibold text-muted-foreground">{children}</th>
  ),
  td: ({ children }) => <td className="border-t border-border/50 px-2 py-1">{children}</td>,
  del: ({ children }) => <del className="text-muted-foreground line-through">{children}</del>,
  input: ({ checked, ...props }) => (
    <input type="checkbox" checked={checked} disabled className="mr-1.5 align-middle" {...props} />
  ),
  a: ({ href, children }) => (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="underline underline-offset-2 hover:text-foreground/80"
    >
      {children}
    </a>
  ),
};

const WEB_MARKDOWN_COMPONENTS: Components = {
  ...BASE_MARKDOWN_COMPONENTS,
  img: ({ alt }: { alt?: string }) => <span>{alt}</span>,
};

const REFERENCE_DEF_RE = /^\s*\[[^\]]+\]:/m;
const FENCE_LINE_RE = /^\s{0,3}(`{3,}|~{3,})/;
const LIST_ITEM_RE = /^\s{0,3}(?:[-*+]|\d{1,9}[.)])(?:\s+|$)/;
const BLOCKQUOTE_RE = /^\s{0,3}>/;
const INDENTED_CONTINUATION_RE = /^[ \t]+\S/;

/**
 * Memoize top-level CommonMark blocks. Keep fences, indented continuations (including loose lists
 * and 4-space content after 10. ), consecutive list items and blockquote paragraphs intact.
 * Link or footnote reference definitions require a single block.
 */
function splitMarkdownBlocks(content: string): string[] {
  if (!content.includes("\n\n") || REFERENCE_DEF_RE.test(content)) {
    return [content];
  }
  const lines = content.split("\n");
  const blocks: string[] = [];
  let current: string[] = [];
  let currentHasList = false;
  let currentEndsWithQuote = false;
  let fenceChar: string | null = null;
  let fenceLen = 0;

  const flush = () => {
    if (current.length > 0) {
      const joined = current.join("\n").trim();
      if (joined.length > 0) {
        blocks.push(joined);
      }
      current = [];
      currentHasList = false;
      currentEndsWithQuote = false;
    }
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const fenceMatch = FENCE_LINE_RE.exec(line);
    if (fenceMatch) {
      const marker = fenceMatch[1];
      if (!fenceChar) {
        fenceChar = marker[0];
        fenceLen = marker.length;
      } else if (marker[0] === fenceChar && marker.length >= fenceLen) {
        fenceChar = null;
        fenceLen = 0;
      }
      current.push(line);
      continue;
    }

    if (!fenceChar && line.trim().length === 0) {
      // Peek ahead to the next non-blank line to decide if splitting is CommonMark-safe.
      let nextIdx = i + 1;
      while (nextIdx < lines.length && lines[nextIdx].trim().length === 0) {
        nextIdx++;
      }
      const nextLine = nextIdx < lines.length ? lines[nextIdx] : null;
      const keepTogether =
        nextLine !== null &&
        (INDENTED_CONTINUATION_RE.test(nextLine) ||
          (currentHasList && LIST_ITEM_RE.test(nextLine)) ||
          (currentEndsWithQuote && BLOCKQUOTE_RE.test(nextLine)));

      if (keepTogether) {
        current.push(line);
      } else {
        flush();
      }
      continue;
    }

    if (!fenceChar) {
      if (LIST_ITEM_RE.test(line)) currentHasList = true;
      currentEndsWithQuote = BLOCKQUOTE_RE.test(line);
    }
    current.push(line);
  }
  flush();

  return blocks.length > 0 ? blocks : [content];
}

const MarkdownBlock = memo(function MarkdownBlock({
  content,
  stripImages,
}: {
  content: string;
  stripImages: boolean;
}) {
  return (
    <Markdown
      remarkPlugins={REMARK_PLUGINS}
      components={stripImages ? WEB_MARKDOWN_COMPONENTS : BASE_MARKDOWN_COMPONENTS}
    >
      {content}
    </Markdown>
  );
});

const StreamingMarkdown = memo(function StreamingMarkdown({
  content,
  stripImages,
}: {
  content: string;
  stripImages: boolean;
}) {
  const blocks = useMemo(() => splitMarkdownBlocks(content), [content]);
  if (blocks.length === 1) {
    return <MarkdownBlock content={blocks[0]} stripImages={stripImages} />;
  }
  return (
    <>
      {blocks.map((block, index) => (
        <MarkdownBlock
          // biome-ignore lint/suspicious/noArrayIndexKey: Streaming markdown blocks append monotonically by block index.
          key={index}
          content={block}
          stripImages={stripImages}
        />
      ))}
    </>
  );
});

type AgentMessageBrandKitSegment = Extract<AgentMessageSegment, { type: "brand_kit" }>;
type VisibleAssistantSegment =
  | Extract<AgentMessageSegment, { type: "action" }>
  | Extract<AgentMessageSegment, { type: "error" }>
  | Extract<AgentMessageSegment, { type: "generation_task" }>
  | Extract<AgentMessageSegment, { type: "question" }>
  | Extract<AgentMessageSegment, { type: "skill" }>
  | Extract<AgentMessageSegment, { type: "text" }>;

function isVisibleAssistantSegment(
  segment: AgentMessageSegment,
): segment is VisibleAssistantSegment {
  return (
    segment.type === "action" ||
    segment.type === "error" ||
    segment.type === "generation_task" ||
    segment.type === "question" ||
    (segment.type === "text" && segment.content.trim().length > 0) ||
    segment.type === "skill"
  );
}
function ActionStatusChip({
  children,
  disabled = false,
  onClick,
  variant = "secondary",
}: {
  children: ReactNode;
  disabled?: boolean;
  onClick: () => void;
  variant?: "primary" | "secondary";
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "shrink-0 rounded-full px-2 py-1 text-[11px] font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50",
        variant === "primary"
          ? "bg-foreground text-background hover:opacity-90"
          : "bg-background/80 text-foreground shadow-[inset_0_0_0_1px_hsl(var(--border)/0.72)] hover:bg-background",
      )}
    >
      {children}
    </button>
  );
}

function ActionStatusCard({ action, onRetry }: { action: ActionStatus; onRetry?: () => void }) {
  const { t } = useTranslation("canvas");
  const isWorking = useAgentStore((state) => state.isWorking);
  // The persisted label is written server-side in one language; `labelKey` is the
  // localizable source of truth and `action.label` stays the last-resort fallback.
  let label = getToolLabel(action.type, action.labelKey, t) || action.label;
  let error = action.error;
  if (action.type === "web_search" || action.type === "web_fetch") {
    const isFetch = action.type === "web_fetch";
    label = isFetch
      ? t("agent.tools.webFetch")
      : getToolLabel(action.type, action.labelKey, t) || t("agent.tools.webSearch");
    const errorKey = isFetch ? "agent.fetchErrors" : "agent.searchErrors";
    error = t(`${errorKey}.${action.errorCode}`, {
      defaultValue: t(`${errorKey}.${isFetch ? "WEB_FETCH_FAILED" : "WEB_SEARCH_FAILED"}`),
    });
  }
  const keyNeed = getApiKeyNeed(action.errorCode);
  if (keyNeed && error) error = getApiKeyCopy(keyNeed, action.errorDetails).message;

  if (isActiveGenerationLimitError(action.errorCode)) {
    return (
      <div className="flex w-full max-w-[320px] items-start gap-2.5 rounded-[12px] border border-border/70 bg-muted/42 p-3 text-sm text-foreground">
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-background/70 text-muted-foreground shadow-[inset_0_0_0_1px_hsl(var(--border)/0.64)]">
          <WarningIcon className="h-3.5 w-3.5" />
        </span>
        <AgentGenerationLimitNotice details={action.errorDetails} />
      </div>
    );
  }

  const failureCta =
    action.status === "error" && error ? getAgentActionFailureCta(action.errorCode) : null;

  return (
    <div className="flex min-w-0 items-start gap-1.5 rounded-[10px] bg-muted/52 px-3 py-2 text-xs text-muted-foreground">
      {action.status === "success" && (
        <CheckCircleIcon className="h-3.5 w-3.5 shrink-0 text-[#22C55E]" />
      )}
      {action.status === "error" && (
        <WarningIcon className="h-3.5 w-3.5 shrink-0 text-destructive" />
      )}
      <span className="min-w-0 flex-1 whitespace-normal wrap-break-word leading-5">
        <Shimmer active={action.status === "pending"}>{label}</Shimmer>
        {action.attempt && action.attempt > 1 ? (
          <span className="ml-1 opacity-60">
            {t("chat.retryAttempt", { count: action.attempt })}
          </span>
        ) : null}
        {action.status === "error" && error ? (
          <span className="mt-0.5 block text-destructive">
            {t("chat.errorStateLabel")} {error}
          </span>
        ) : null}
      </span>
      {failureCta ? (
        <span className="ml-auto flex shrink-0 items-start gap-1.5">
          {billingEnabled && failureCta.kind === "recharge" ? (
            <ActionStatusChip
              variant="primary"
              onClick={() => openRechargeDialog("insufficient_balance")}
            >
              {t("chat.actionFailure.recharge")}
            </ActionStatusChip>
          ) : null}
          {failureCta.kind === "add-key" ? (
            <AddApiKeyButton need={keyNeed ?? undefined} className="h-7" />
          ) : null}
          {failureCta.kind !== "none" && onRetry ? (
            <ActionStatusChip disabled={isWorking} onClick={onRetry}>
              {t("chat.retryAction")}
            </ActionStatusChip>
          ) : null}
        </span>
      ) : null}
    </div>
  );
}

function getGenerationTaskStatusIcon(status: AgentMessageGenerationTaskSegment["status"]) {
  if (status === "awaiting_submission") {
    return <WarningIcon className="h-3.5 w-3.5 text-destructive" />;
  }
  if (status === "succeeded") return <CheckCircleIcon className="h-3.5 w-3.5 text-[#22C55E]" />;
  if (status === "failed" || status === "cancelled") {
    return <WarningIcon className="h-3.5 w-3.5 text-destructive" />;
  }
  return null;
}

function GenerationPromptPopover({ prompt }: { prompt: string }) {
  const { t } = useTranslation("canvas");
  const trimmedPrompt = prompt.trim();
  if (!trimmedPrompt) return null;

  const copyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(trimmedPrompt);
      toast.success(t("info.promptCopied"));
    } catch {
      toast.error(t("rail.taskActions.requestFailed"));
    }
  };

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          aria-label={t("chat.generationTask.viewPrompt")}
          title={t("chat.generationTask.viewPrompt")}
          className="mt-2 h-auto w-full items-start justify-between gap-2 rounded-[10px] px-2 py-1.5 text-left text-xs font-normal leading-relaxed text-muted-foreground hover:bg-background/50 hover:text-foreground data-[state=open]:bg-background/50 data-[state=open]:text-foreground"
        >
          <span className="min-w-0 flex-1 line-clamp-2">{trimmedPrompt}</span>
          <CaretRightIcon className="mt-0.5 h-3.5 w-3.5 shrink-0" />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        side="left"
        align="start"
        sideOffset={8}
        collisionPadding={16}
        style={{ zIndex: 330 }}
        className="flex max-h-[min(320px,var(--radix-popover-content-available-height))] w-[min(360px,calc(100vw-24px))] flex-col overflow-hidden rounded-[14px] border-border/80 p-0 shadow-[0_18px_38px_rgba(0,0,0,0.32)]"
      >
        <div className="flex items-center justify-between gap-3 border-b border-border/70 px-3 py-2.5">
          <p className="text-xs font-semibold text-foreground">{t("info.prompt")}</p>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-7 rounded-full px-2.5 text-[11px]"
            onClick={() => void copyPrompt()}
          >
            <CopyIcon className="h-3.5 w-3.5" />
            {t("info.copyPrompt")}
          </Button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-3">
          <p className="whitespace-pre-wrap wrap-break-word pr-1 text-xs leading-5 text-foreground">
            {trimmedPrompt}
          </p>
        </div>
      </PopoverContent>
    </Popover>
  );
}
export function resolveGenerationTaskSegmentError(
  task: Pick<AgentMessageGenerationTaskSegment, "errorCode" | "error">,
  t: (key: string, options?: { defaultValue?: string }) => string,
): string {
  if (task.errorCode) {
    return (
      resolveGenerationErrorMessage(task.errorCode, {
        fallback: t("chat.generationTask.failedFallback"),
        translate: (canvasSubKey, defaultValue) => t(canvasSubKey, { defaultValue }),
      }) ?? t("chat.generationTask.failedFallback")
    );
  }
  if (task.error === "errors.provider.contentPolicy") {
    return t("errors.generation.contentPolicy");
  }
  return t("chat.generationTask.failedFallback");
}

function GenerationTaskSegmentCard({ task }: { task: AgentMessageGenerationTaskSegment }) {
  const { t } = useTranslation("canvas");
  const editor = useAgentStore((state) => state.editorRef);
  const [previewMediaId, setPreviewMediaId] = useState<string | null>(null);
  const isVideo = task.mediaType === "video";
  const isSubmittingRetry = useGenerationTaskStore((state) =>
    state.retryingTaskIds.has(task.taskId),
  );
  const isRetryTask = useGenerationTaskStore((state) =>
    Boolean(state.tasks.get(task.taskId)?.retryOfTaskId),
  );
  const executionPhase = useGenerationTaskStore(
    (state) => state.tasks.get(task.taskId)?.executionPhase,
  );
  const queuePosition = useGenerationTaskStore(
    (state) => state.tasks.get(task.taskId)?.queuePosition,
  );
  const receipt = useGenerationTaskStore((state) => state.tasks.get(task.taskId)?.chargeReceipt);
  const isActive = isSubmittingRetry || task.status === "queued" || task.status === "running";
  const isSubmissionUnknown =
    !isSubmittingRetry &&
    isGenerationTaskSubmissionUnknown({ status: task.status, executionPhase });
  const canRetry = !isSubmittingRetry && (task.status === "failed" || task.status === "cancelled");
  let title = t(isVideo ? "chat.generationTask.videoTitle" : "chat.generationTask.imageTitle");
  if (task.operation === "decompose") title = t("agent.tools.decomposeImage");
  let statusLabel = t(`chat.generationTask.status.${task.status}`);
  if (isSubmissionUnknown) {
    statusLabel = t("rail.taskStatuses.submissionUnknown");
  } else if (isActive && (isSubmittingRetry || isRetryTask)) {
    statusLabel = t("chat.generationTask.retrying");
  } else if (isActive && executionPhase) {
    statusLabel = t(`rail.taskPhases.${executionPhase}`);
  }
  // Only failed cards carry a receipt line; successful generations follow the normal
  // per-generation price and need no per-card accounting.
  let chargeLabel: string | undefined;
  if (billingEnabled && !isSubmittingRetry && task.status === "failed") {
    chargeLabel =
      receipt &&
      receipt.chargedMicroUsd !== null &&
      receipt.reservedMicroUsd !== null &&
      receipt.refundedMicroUsd !== null
        ? t("chat.generationTask.chargeReceipt", {
            reserved: formatCostUsd(receipt.reservedMicroUsd),
            refunded: formatCostUsd(receipt.refundedMicroUsd),
            charged: formatCostUsd(receipt.chargedMicroUsd),
          })
        : t("chat.generationTask.chargeUnverified");
  }
  const results = task.results ?? [];
  const hasResults = task.status === "succeeded" && results.length > 0;
  const MediaIcon = isVideo ? VideoCameraIcon : ImageIcon;
  let activePreview: ReactNode = null;
  if (isActive) {
    if (isSubmissionUnknown) {
      activePreview = (
        <div className="flex min-h-32 w-full items-center justify-center rounded-xl border border-destructive/25 bg-destructive/5 p-4 text-center">
          <div>
            <WarningIcon className="mx-auto h-5 w-5 text-destructive" />
            <p className="mt-2 text-xs leading-5 text-destructive">{t("rail.submissionUnknown")}</p>
          </div>
        </div>
      );
    } else {
      activePreview = (
        <div
          className="max-h-[320px] w-full overflow-hidden rounded-xl"
          style={{ aspectRatio: getAgentTaskFallbackAspectRatio(task) }}
        >
          <MediaPlaceholder
            mediaType={task.mediaType}
            status={isSubmittingRetry || task.status === "queued" ? "queued" : "generating"}
            queuePosition={isSubmittingRetry ? undefined : queuePosition}
            frameWidth="100%"
            frameHeight="100%"
          />
        </div>
      );
    }
  }

  return (
    <div className="w-full max-w-[260px] overflow-hidden rounded-[14px] border border-border/70 bg-muted/[0.28] p-3 text-sm text-foreground shadow-[inset_0_1px_0_hsl(var(--background)/0.35)]">
      <div className="mb-2 flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-background/70 text-muted-foreground shadow-[inset_0_0_0_1px_hsl(var(--border)/0.72)]">
            <MediaIcon className="h-3.5 w-3.5" />
          </span>
          <span className="truncate font-medium">{title}</span>
        </div>
        <span className="flex shrink-0 items-center gap-1.5 rounded-full bg-background/65 px-2 py-1 text-[11px] text-muted-foreground shadow-[inset_0_0_0_1px_hsl(var(--border)/0.56)]">
          {isSubmissionUnknown ? (
            <WarningIcon className="h-3.5 w-3.5 text-destructive" />
          ) : (
            getGenerationTaskStatusIcon(isSubmittingRetry ? "queued" : task.status)
          )}
          <Shimmer active={isActive && !isSubmissionUnknown}>{statusLabel}</Shimmer>
        </span>
      </div>

      {activePreview}

      {hasResults ? (
        <div className={getAgentTaskResultGridClass(results.length)}>
          {results.map((result, index) => (
            <div
              key={result.mediaId}
              className={cn(
                "group relative max-h-[320px] overflow-hidden rounded-[10px] border border-border/50 bg-background/70",
                getAgentTaskResultTileClass(results.length, index),
              )}
              style={{ aspectRatio: getAgentTaskResultAspectRatio(result, task) }}
            >
              {result.mediaType === "video" ? (
                <video
                  controls
                  muted
                  playsInline
                  src={result.url}
                  className="h-full w-full bg-background object-contain"
                  aria-label={t("chat.generationTask.videoLabel")}
                />
              ) : (
                <GenerationTaskResultImage
                  alt={result.layerMetadata?.name ?? task.name ?? t("chat.generationTask.imageAlt")}
                  index={index}
                  result={result}
                  taskId={task.taskId}
                />
              )}
              <div className="absolute right-1.5 top-1.5 z-10 flex gap-1 opacity-100 sm:opacity-0 sm:transition-opacity sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
                {editor ? (
                  <Button
                    type="button"
                    variant="secondary"
                    size="icon"
                    title={t("shortcutsMenus.locateOnCanvas")}
                    aria-label={t("shortcutsMenus.locateOnCanvas")}
                    className="h-8 w-8 rounded-lg border border-border/70 bg-background/85 text-foreground shadow-md backdrop-blur-sm hover:bg-accent"
                    onClick={() => {
                      const found = locateMediaOnCanvas(editor, {
                        url: result.url,
                        taskId: task.taskId,
                        mediaId: result.mediaId,
                        outputIndex: index,
                      });
                      if (!found) {
                        toast.info(t("shortcutsMenus.locateNotFound"));
                      }
                    }}
                  >
                    <CrosshairIcon className="h-4 w-4" />
                  </Button>
                ) : null}
                <Button
                  type="button"
                  variant="secondary"
                  size="icon"
                  title={t("rail.taskCenter.openPreview", { index: index + 1 })}
                  aria-label={t("rail.taskCenter.openPreview", { index: index + 1 })}
                  className="h-8 w-8 rounded-lg border border-border/70 bg-background/85 text-foreground shadow-md backdrop-blur-sm hover:bg-accent"
                  onClick={() => setPreviewMediaId(result.mediaId)}
                >
                  <ArrowsOutSimpleIcon className="h-4 w-4" />
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="icon"
                  title={t("rail.preview.download")}
                  aria-label={t("rail.preview.download")}
                  className="h-8 w-8 rounded-lg border border-border/70 bg-background/85 text-foreground shadow-md backdrop-blur-sm hover:bg-accent"
                  onClick={() => void downloadTaskResult(result, index)}
                >
                  <DownloadSimpleIcon className="h-4 w-4" />
                </Button>
              </div>
            </div>
          ))}
        </div>
      ) : null}

      {task.status === "failed" && !isSubmittingRetry ? (
        <p className="mt-2 rounded-[10px] bg-destructive/8 px-3 py-2 text-xs text-destructive">
          {resolveGenerationTaskSegmentError(task, t)}
        </p>
      ) : null}

      {chargeLabel ? (
        <p className="mt-2 text-xs leading-5 text-muted-foreground">{chargeLabel}</p>
      ) : null}

      {canRetry ? <GenerationTaskRetryButton taskId={task.taskId} /> : null}

      {task.prompt ? <GenerationPromptPopover prompt={task.prompt} /> : null}
      {previewMediaId !== null ? (
        <TaskResultPreviewDialog
          open
          results={results}
          selectedMediaId={previewMediaId}
          onOpenChange={(open) => !open && setPreviewMediaId(null)}
          onSelectMedia={setPreviewMediaId}
          onDownload={(result, index) => void downloadTaskResult(result, index)}
        />
      ) : null}
    </div>
  );
}
export const MessageBubble = memo(function MessageBubble({
  message,
  onRetry,
  assistantDetail,
  isWorking = false,
  onAnswerQuestion,
  onCancelQuestion,
  onRefreshQuestion,
  busyQuestionId,
  questionError,
}: {
  message: ChatMessage;
  onRetry?: () => void;
  assistantDetail?: ReactNode;
  isWorking?: boolean;
  onAnswerQuestion?: (question: AgentQuestion, answer: string | string[]) => void;
  onCancelQuestion?: (question: AgentQuestion) => void;
  onRefreshQuestion?: (question: AgentQuestion) => void;
  busyQuestionId?: string;
  questionError?: { questionId: string; message: string };
}) {
  const { t } = useTranslation("canvas");
  const isUser = message.role === "user";

  if (isUser) {
    const hasVisibleContent = message.segments.some(
      (segment) =>
        (segment.type === "text" && segment.content.trim().length > 0) ||
        (segment.type === "references" && segment.items.length > 0) ||
        segment.type === "pins" ||
        segment.type === "skill",
    );
    if (!hasVisibleContent) return null;

    return (
      <div data-chat-message-role="user" className="flex flex-col items-end gap-1 pt-3 first:pt-0">
        <div className="max-w-[78%] rounded-[14px] bg-accent/90 px-4 py-2.5 text-sm leading-relaxed text-foreground">
          {keyedMessageSegments(message.segments).map(({ item: segment, key }) => {
            if (segment.type === "text") {
              return (
                <span key={key} className="whitespace-pre-wrap wrap-break-word">
                  {segment.content}
                </span>
              );
            }
            if (segment.type === "references") {
              return withOccurrenceKeys(segment.items, (item) => item.id).map(
                ({ item, key: referenceKey }) => (
                  <UserReferenceChip key={`${key}/${referenceKey}`} item={item} />
                ),
              );
            }
            if (segment.type === "pins") {
              return <UserPinList key={key} segment={segment} />;
            }
            if (segment.type === "skill") {
              return (
                <span
                  key={key}
                  data-agent-message-skill
                  className="mr-1 inline-flex max-w-[190px] items-center gap-1 rounded-[9px] border border-border/80 bg-background/70 px-2 py-1 align-middle text-xs font-medium"
                >
                  <PuzzlePieceIcon className="h-3 w-3 shrink-0 text-muted-foreground" />
                  <span className="truncate">@{segment.skill.title}</span>
                </span>
              );
            }
            return null;
          })}
        </div>
        <AgentMessageModeLabel mode={message.mode} />
      </div>
    );
  }

  const visibleSegments = message.segments.filter(isVisibleAssistantSegment);
  const firstLegacyLimitIndex = visibleSegments.findIndex(
    (segment) =>
      segment.type === "action" && isActiveGenerationLimitError(segment.action.errorCode),
  );
  const brandKitSegment = message.segments.find(
    (segment): segment is AgentMessageBrandKitSegment => segment.type === "brand_kit",
  );
  const processActions = message.segments.flatMap((segment) =>
    segment.type === "action" && segment.action.toolCallId ? [segment.action] : [],
  );
  const onlyNeedsKey =
    processActions.length === 0 &&
    message.segments.some((segment) => segment.type === "error" && getApiKeyNeed(segment.code));
  const builtTrace = buildAgentProcessTrace(
    processActions,
    isWorking,
    message.segments.some((segment) => segment.type === "error"),
    t,
    message.run,
  );
  const processTrace = onlyNeedsKey ? null : builtTrace;
  const balanceBlocked = isBalanceBlockedRun(message.run);
  const hasWebToolAction = message.segments.some(
    (segment) =>
      segment.type === "action" &&
      (segment.action.type === "web_search" || segment.action.type === "web_fetch"),
  );
  if (visibleSegments.length === 0 && !isWorking && !processTrace) return null;

  return (
    <div data-chat-message-role="assistant" className="flex w-full flex-col items-start gap-2">
      <AgentMessageRoleLabel working={isWorking} />
      {assistantDetail ?? (processTrace ? <AgentProcessTrace trace={processTrace} /> : null)}
      {processActions.map((action) =>
        action.type === "web_search" &&
        action.status === "success" &&
        action.webSearch?.cards?.length ? (
          <AgentInspiration key={action.toolCallId} search={action.webSearch} />
        ) : null,
      )}
      {isWorking && !processTrace ? (
        <Shimmer className="px-1 text-xs text-muted-foreground">
          {t("agentEvents.process.responding")}
        </Shimmer>
      ) : null}
      {keyedMessageSegments(visibleSegments).map(({ item: seg, key: segKey }, i) => {
        // The balance block below stands in for the failed call and carries its own action.
        if (
          balanceBlocked &&
          seg.type === "action" &&
          seg.action.errorCode === ERROR_CODES.INSUFFICIENT_BALANCE
        )
          return null;
        if (seg.type === "action" && seg.action.toolCallId && seg.action.status !== "error")
          return null;
        if (
          seg.type === "action" &&
          isActiveGenerationLimitError(seg.action.errorCode) &&
          i !== firstLegacyLimitIndex
        ) {
          return null;
        }
        if (seg.type === "text") {
          return (
            <div
              key={segKey}
              data-agent-message-text
              className="w-full px-1 py-0.5 text-sm leading-6 text-foreground"
            >
              <StreamingMarkdown content={seg.content} stripImages={hasWebToolAction} />
            </div>
          );
        }

        if (seg.type === "error") {
          return <AgentMessageErrorCard key={segKey} error={seg} onRetry={onRetry} />;
        }

        if (seg.type === "generation_task") {
          return <GenerationTaskSegmentCard key={segKey} task={seg} />;
        }

        if (seg.type === "question") {
          return (
            <AgentQuestionCard
              key={seg.question.id}
              question={seg.question}
              busy={seg.question.id === busyQuestionId}
              error={
                seg.question.id === questionError?.questionId ? questionError.message : undefined
              }
              onAnswer={onAnswerQuestion}
              onCancel={onCancelQuestion}
              onRefresh={onRefreshQuestion}
            />
          );
        }

        if (seg.type === "skill") {
          return (
            <span
              key={segKey}
              data-agent-message-skill
              className="inline-flex max-w-[190px] items-center gap-1 rounded-[9px] border border-border/80 bg-background/70 px-2 py-1 text-xs font-medium"
            >
              <PuzzlePieceIcon className="h-3 w-3 shrink-0 text-muted-foreground" />
              <span className="truncate">@{seg.skill.title}</span>
            </span>
          );
        }

        return <ActionStatusCard key={segKey} action={seg.action} onRetry={onRetry} />;
      })}
      {balanceBlocked ? <AgentBalanceBlock /> : null}
      {brandKitSegment ? (
        <div
          data-brand-kit-message-meta
          className="flex items-center gap-1 px-1 pt-0.5 text-[10px] text-muted-foreground"
          title={t("chat.brandKitAppliedDetail", {
            brandName: brandKitSegment.brandNameAtGeneration,
          })}
        >
          <CheckCircleIcon className="h-3 w-3 shrink-0" />
          <span>
            {t("chat.brandKitApplied", {
              brandName: brandKitSegment.brandNameAtGeneration,
            })}
          </span>
        </div>
      ) : null}
    </div>
  );
});
