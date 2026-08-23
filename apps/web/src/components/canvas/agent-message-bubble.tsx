import { OptimizedCdnImage } from "@/components/common/optimized-cdn-image";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { isActiveGenerationLimitError } from "@/lib/active-generation-limit";
import { cn } from "@/lib/utils";
import { type ChatMessage, useAgentStore } from "@/stores/use-agent-store";
import {
  ArrowsOutIcon,
  CaretRightIcon,
  CheckCircleIcon,
  CircleNotchIcon,
  ClockIcon,
  CopyIcon,
  DownloadSimpleIcon,
  FileTextIcon,
  ImageIcon,
  VideoCameraIcon,
  WarningIcon,
} from "@phosphor-icons/react";
import type {
  ActionStatus,
  AgentMessageGenerationTaskSegment,
  AgentMessageSegment,
} from "@repo/shared";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { toast } from "sonner";
import { AgentAwaitingGenerationCard } from "./agent-awaiting-generation-card";
import { AgentGenerationLimitNotice } from "./agent-generation-limit-notice";
import {
  getAgentTaskFallbackAspectRatio,
  getAgentTaskResultAspectRatio,
  getAgentTaskResultGridClass,
  getAgentTaskResultTileClass,
} from "./agent-generation-task-layout";
import { MediaPlaceholder } from "./media-placeholder";
import { downloadTaskResult } from "./task-center/task-media-actions";
import { TaskResultPreviewDialog } from "./task-center/task-result-preview-dialog";
type AgentMessageReferencesSegment = Extract<AgentMessageSegment, { type: "references" }>;
type AgentMessageReferenceItem = AgentMessageReferencesSegment["items"][number];
type AgentMessageBrandKitSegment = Extract<AgentMessageSegment, { type: "brand_kit" }>;
type VisibleAssistantSegment =
  | Extract<AgentMessageSegment, { type: "action" }>
  | Extract<AgentMessageSegment, { type: "generation_task" }>
  | Extract<AgentMessageSegment, { type: "text" }>;
function isVisibleAssistantSegment(
  segment: AgentMessageSegment,
): segment is VisibleAssistantSegment {
  return (
    segment.type === "action" ||
    segment.type === "generation_task" ||
    (segment.type === "text" && segment.content.trim().length > 0)
  );
}
function UserReferenceChip({ item }: { item: AgentMessageReferenceItem }) {
  const { t } = useTranslation("canvas");
  const label = item.label || t("chat.referenceImageLabel");
  const isVideo = item.mediaType === "video";
  const FallbackIcon = isVideo
    ? VideoCameraIcon
    : item.mediaType === "image"
      ? ImageIcon
      : FileTextIcon;

  return (
    <span
      data-user-reference-chip={item.id}
      className="mx-0.5 inline-flex h-7 max-w-[156px] items-center gap-1 rounded-[9px] border border-border/80 bg-background/[0.86] py-0.5 pr-2 pl-0.5 align-middle text-foreground text-sm"
    >
      <span className="relative flex h-6 w-6 shrink-0 items-center justify-center overflow-hidden rounded-[6px] bg-muted">
        {item.url && item.mediaType === "image" ? (
          <OptimizedCdnImage
            src={item.url}
            preset="tiny"
            alt={label}
            className="h-full w-full object-cover"
            loading="lazy"
            decoding="async"
          />
        ) : (
          <FallbackIcon className="h-3.5 w-3.5 text-muted-foreground" />
        )}
      </span>
      <span className="min-w-0 truncate font-medium">{label}</span>
    </span>
  );
}
function ActionStatusCard({ action }: { action: ActionStatus }) {
  const setComposerDraft = useAgentStore((s) => s.setComposerDraft);
  const { t } = useTranslation("canvas");

  if (isActiveGenerationLimitError(action.errorCode)) {
    return (
      <div className="flex w-full max-w-[320px] items-start gap-2.5 rounded-[12px] border border-border/70 bg-muted/[0.42] p-3 text-sm text-foreground">
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-background/70 text-muted-foreground shadow-[inset_0_0_0_1px_hsl(var(--border)/0.64)]">
          <WarningIcon className="h-3.5 w-3.5" />
        </span>
        <AgentGenerationLimitNotice details={action.errorDetails} />
      </div>
    );
  }

  return (
    <div className="flex min-w-0 items-start gap-1.5 rounded-[10px] bg-muted/[0.52] px-3 py-2 text-xs text-muted-foreground">
      {action.status === "pending" && (
        <CircleNotchIcon className="h-3.5 w-3.5 shrink-0 animate-spin" />
      )}
      {action.status === "success" && (
        <CheckCircleIcon className="h-3.5 w-3.5 shrink-0 text-[#22C55E]" />
      )}
      {action.status === "error" && (
        <WarningIcon className="h-3.5 w-3.5 shrink-0 text-destructive" />
      )}
      <span className="min-w-0 flex-1 whitespace-normal break-words leading-5">
        <span>{action.label}</span>
        {action.attempt && action.attempt > 1 ? (
          <span className="ml-1 opacity-60">
            {t("chat.retryAttempt", { count: action.attempt })}
          </span>
        ) : null}
        {action.status === "error" && action.error ? (
          <span className="mt-0.5 block text-destructive">
            {t("chat.errorStateLabel")} {action.error}
          </span>
        ) : null}
      </span>
      {action.status === "error" && action.error ? (
        <button
          type="button"
          onClick={() => setComposerDraft(`${t("chat.retryAction")}: ${action.label}`)}
          className="ml-auto shrink-0 rounded-full bg-background/80 px-2 py-1 text-[11px] font-medium text-foreground shadow-[inset_0_0_0_1px_hsl(var(--border)/0.72)] transition-colors hover:bg-background"
        >
          {t("chat.retryAction")}
        </button>
      ) : null}
    </div>
  );
}

function getGenerationTaskStatusIcon(status: AgentMessageGenerationTaskSegment["status"]) {
  if (status === "awaiting_submission") {
    return <ClockIcon className="h-3.5 w-3.5 text-muted-foreground" />;
  }
  if (status === "succeeded") return <CheckCircleIcon className="h-3.5 w-3.5 text-[#22C55E]" />;
  if (status === "failed" || status === "cancelled") {
    return <WarningIcon className="h-3.5 w-3.5 text-destructive" />;
  }
  return <CircleNotchIcon className="h-3.5 w-3.5 animate-spin text-muted-foreground" />;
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
        className="z-[330] flex max-h-[min(320px,var(--radix-popover-content-available-height))] w-[min(360px,calc(100vw-24px))] flex-col overflow-hidden rounded-[14px] border-border/80 p-0 shadow-[0_18px_38px_rgba(0,0,0,0.32)]"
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
          <p className="whitespace-pre-wrap break-words pr-1 text-xs leading-5 text-foreground">
            {trimmedPrompt}
          </p>
        </div>
      </PopoverContent>
    </Popover>
  );
}
function GenerationTaskSegmentCard({ task }: { task: AgentMessageGenerationTaskSegment }) {
  const { t } = useTranslation("canvas");
  const [previewMediaId, setPreviewMediaId] = useState<string | null>(null);
  const isVideo = task.mediaType === "video";
  const isActive = task.status === "queued" || task.status === "running";
  const title = t(isVideo ? "chat.generationTask.videoTitle" : "chat.generationTask.imageTitle");
  const statusLabel = t(`chat.generationTask.status.${task.status}`);
  const results = task.results ?? [];
  const hasResults = task.status === "succeeded" && results.length > 0;
  const MediaIcon = isVideo ? VideoCameraIcon : ImageIcon;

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
          {getGenerationTaskStatusIcon(task.status)}
          {statusLabel}
        </span>
      </div>

      {isActive ? (
        <div
          className="max-h-[320px] w-full overflow-hidden rounded-xl"
          style={{ aspectRatio: getAgentTaskFallbackAspectRatio(task) }}
        >
          <MediaPlaceholder
            mediaType={task.mediaType}
            status="generating"
            frameWidth="100%"
            frameHeight="100%"
          />
        </div>
      ) : null}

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
                <OptimizedCdnImage
                  src={result.url}
                  preset="preview"
                  alt={task.name ?? t("chat.generationTask.imageAlt")}
                  className="h-full w-full bg-background object-contain"
                  loading="lazy"
                  decoding="async"
                />
              )}
              <div className="absolute right-1.5 top-1.5 z-10 flex gap-1 opacity-100 sm:opacity-0 sm:transition-opacity sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
                <Button
                  type="button"
                  variant="secondary"
                  size="icon"
                  title={t("rail.taskCenter.openPreview", { index: index + 1 })}
                  aria-label={t("rail.taskCenter.openPreview", { index: index + 1 })}
                  className="h-8 w-8 rounded-lg border border-border/70 bg-background/85 text-foreground shadow-md backdrop-blur hover:bg-accent"
                  onClick={() => setPreviewMediaId(result.mediaId)}
                >
                  <ArrowsOutIcon className="h-4 w-4" />
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="icon"
                  title={t("rail.preview.download")}
                  aria-label={t("rail.preview.download")}
                  className="h-8 w-8 rounded-lg border border-border/70 bg-background/85 text-foreground shadow-md backdrop-blur hover:bg-accent"
                  onClick={() => void downloadTaskResult(result, index)}
                >
                  <DownloadSimpleIcon className="h-4 w-4" />
                </Button>
              </div>
            </div>
          ))}
        </div>
      ) : null}

      {task.status === "failed" ? (
        <p className="mt-2 rounded-[10px] bg-destructive/[0.08] px-3 py-2 text-xs text-destructive">
          {task.error || t("chat.generationTask.failedFallback")}
        </p>
      ) : null}

      {task.prompt ? <GenerationPromptPopover prompt={task.prompt} /> : null}
      <TaskResultPreviewDialog
        open={previewMediaId !== null}
        results={results}
        selectedMediaId={previewMediaId}
        onOpenChange={(open) => !open && setPreviewMediaId(null)}
        onSelectMedia={setPreviewMediaId}
        onDownload={(result, index) => void downloadTaskResult(result, index)}
      />
    </div>
  );
}
export function MessageBubble({ message }: { message: ChatMessage }) {
  const { t } = useTranslation("canvas");
  const isUser = message.role === "user";

  if (isUser) {
    const hasVisibleContent = message.segments.some(
      (segment) =>
        (segment.type === "text" && segment.content.trim().length > 0) ||
        (segment.type === "references" && segment.items.length > 0),
    );
    if (!hasVisibleContent) return null;

    return (
      <div className="flex justify-end">
        <div className="max-w-[78%] rounded-[14px] bg-accent/90 px-4 py-2.5 text-sm leading-relaxed text-foreground">
          {message.segments.map((segment, segmentIndex) => {
            if (segment.type === "text") {
              return (
                <span
                  key={`${message.id}-text-${segmentIndex}`}
                  className="whitespace-pre-wrap break-words"
                >
                  {segment.content}
                </span>
              );
            }
            if (segment.type === "references") {
              return segment.items.map((item, itemIndex) => (
                <UserReferenceChip
                  key={`${message.id}-reference-${segmentIndex}-${itemIndex}-${item.id}`}
                  item={item}
                />
              ));
            }
            return null;
          })}
        </div>
      </div>
    );
  }

  const visibleSegments = message.segments.filter(isVisibleAssistantSegment);
  const awaitingTasks = visibleSegments.filter(
    (segment): segment is AgentMessageGenerationTaskSegment =>
      segment.type === "generation_task" && segment.status === "awaiting_submission",
  );
  const firstAwaitingTaskIndex = visibleSegments.findIndex(
    (segment) => segment.type === "generation_task" && segment.status === "awaiting_submission",
  );
  const firstLegacyLimitIndex = visibleSegments.findIndex(
    (segment) =>
      segment.type === "action" && isActiveGenerationLimitError(segment.action.errorCode),
  );
  const brandKitSegment = message.segments.find(
    (segment): segment is AgentMessageBrandKitSegment => segment.type === "brand_kit",
  );
  if (visibleSegments.length === 0) return null;

  return (
    <div className="flex flex-col items-start gap-1.5">
      {visibleSegments.map((seg, i) => {
        const segKey = `${message.id}-seg-${i}`;
        if (seg.type === "generation_task" && seg.status === "awaiting_submission") {
          return i === firstAwaitingTaskIndex ? (
            <AgentAwaitingGenerationCard key={segKey} tasks={awaitingTasks} />
          ) : null;
        }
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
              className="max-w-[82%] rounded-[14px] bg-muted/[0.48] px-4 py-3 text-sm leading-relaxed text-foreground"
            >
              <Markdown
                remarkPlugins={[remarkGfm]}
                components={{
                  p: ({ children }) => <p className="mb-2 last:mb-0 break-words">{children}</p>,
                  strong: ({ children }) => <strong className="font-semibold">{children}</strong>,
                  ul: ({ children }) => (
                    <ul className="mb-2 list-disc pl-4 last:mb-0">{children}</ul>
                  ),
                  ol: ({ children }) => (
                    <ol className="mb-2 list-decimal pl-4 last:mb-0">{children}</ol>
                  ),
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
                  thead: ({ children }) => (
                    <thead className="border-b border-border">{children}</thead>
                  ),
                  th: ({ children }) => (
                    <th className="px-2 py-1 text-left font-semibold text-muted-foreground">
                      {children}
                    </th>
                  ),
                  td: ({ children }) => (
                    <td className="border-t border-border/50 px-2 py-1">{children}</td>
                  ),
                  del: ({ children }) => (
                    <del className="text-muted-foreground line-through">{children}</del>
                  ),
                  input: ({ checked, ...props }) => (
                    <input
                      type="checkbox"
                      checked={checked}
                      disabled
                      className="mr-1.5 align-middle"
                      {...props}
                    />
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
                }}
              >
                {seg.content}
              </Markdown>
            </div>
          );
        }

        if (seg.type === "generation_task") {
          return <GenerationTaskSegmentCard key={segKey} task={seg} />;
        }

        return <ActionStatusCard key={segKey} action={seg.action} />;
      })}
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
}
