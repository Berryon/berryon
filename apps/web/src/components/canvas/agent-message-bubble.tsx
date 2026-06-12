import { OptimizedCdnImage } from "@/components/common/optimized-cdn-image";
import { type ChatMessage, useAgentStore } from "@/stores/use-agent-store";
import {
  CheckCircleIcon,
  CircleNotchIcon,
  ImageIcon,
  VideoCameraIcon,
  WarningIcon,
} from "@phosphor-icons/react";
import type { ActionStatus, AgentMessageGenerationTaskSegment } from "@repo/shared";
import { useTranslation } from "react-i18next";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";

const RESOLVED_GENERATION_TASK_STATUSES = new Set<AgentMessageGenerationTaskSegment["status"]>([
  "succeeded",
  "failed",
  "cancelled",
]);

const STALE_GENERATION_PENDING_TEXT_PATTERNS = [
  /^图片正在生成中[，,。.\s]*(请)?稍等(片刻)?[。.!！\s]*$/,
  /^图像正在生成中[，,。.\s]*(请)?稍等(片刻)?[。.!！\s]*$/,
  /^image generation is (still )?(in progress|running)[,.!\s]*(please wait)?[,.!\s]*$/i,
  /^the image is (still )?(being )?generated[,.!\s]*(please wait)?[,.!\s]*$/i,
];

function isStaleGenerationPendingText(content: string) {
  const normalized = content.replace(/\s+/g, " ").trim();
  if (!normalized || normalized.length > 120) return false;
  return STALE_GENERATION_PENDING_TEXT_PATTERNS.some((pattern) => pattern.test(normalized));
}

function ActionStatusCard({ action }: { action: ActionStatus }) {
  const setComposerDraft = useAgentStore((s) => s.setComposerDraft);
  const { t } = useTranslation("canvas");

  return (
    <div className="flex items-center gap-1.5 rounded-[10px] bg-muted/[0.52] px-3 py-2 text-xs text-muted-foreground">
      {action.status === "pending" && (
        <CircleNotchIcon className="h-3.5 w-3.5 shrink-0 animate-spin" />
      )}
      {action.status === "success" && (
        <CheckCircleIcon className="h-3.5 w-3.5 shrink-0 text-[#22C55E]" />
      )}
      {action.status === "error" && (
        <WarningIcon className="h-3.5 w-3.5 shrink-0 text-destructive" />
      )}
      <span className="truncate">
        {action.label}
        {action.attempt && action.attempt > 1 && (
          <span className="ml-1 opacity-60">
            {t("chat.retryAttempt", { count: action.attempt })}
          </span>
        )}
      </span>
      {action.status === "error" && action.error && (
        <>
          <span className="ml-auto truncate text-destructive">
            {t("chat.errorStateLabel")} {action.error}
          </span>
          <button
            type="button"
            onClick={() => setComposerDraft(`${t("chat.retryAction")}: ${action.label}`)}
            className="shrink-0 rounded-full bg-background/80 px-2 py-1 text-[11px] font-medium text-foreground shadow-[inset_0_0_0_1px_hsl(var(--border)/0.72)] transition-colors hover:bg-background"
          >
            {t("chat.retryAction")}
          </button>
        </>
      )}
    </div>
  );
}

function getGenerationTaskStatusIcon(status: AgentMessageGenerationTaskSegment["status"]) {
  if (status === "succeeded") return <CheckCircleIcon className="h-3.5 w-3.5 text-[#22C55E]" />;
  if (status === "failed" || status === "cancelled") {
    return <WarningIcon className="h-3.5 w-3.5 text-destructive" />;
  }
  return <CircleNotchIcon className="h-3.5 w-3.5 animate-spin text-muted-foreground" />;
}

function GenerationTaskSegmentCard({ task }: { task: AgentMessageGenerationTaskSegment }) {
  const { t } = useTranslation("canvas");
  const isVideo = task.mediaType === "video";
  const isActive = task.status === "queued" || task.status === "running";
  const title = t(isVideo ? "chat.generationTask.videoTitle" : "chat.generationTask.imageTitle");
  const statusLabel = t(`chat.generationTask.status.${task.status}`);
  const results = task.results ?? [];
  const hasResults = task.status === "succeeded" && results.length > 0;
  const MediaIcon = isVideo ? VideoCameraIcon : ImageIcon;

  return (
    <div className="w-full max-w-[92%] overflow-hidden rounded-[14px] border border-border/70 bg-muted/[0.28] p-3 text-sm text-foreground shadow-[inset_0_1px_0_hsl(var(--background)/0.35)]">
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
        <div className="flex aspect-[4/3] w-full items-center justify-center overflow-hidden rounded-[10px] bg-background/50">
          <div className="h-full w-full animate-pulse bg-[linear-gradient(110deg,hsl(var(--muted)/0.2),hsl(var(--background)/0.68),hsl(var(--muted)/0.2))]" />
        </div>
      ) : null}

      {hasResults ? (
        <div className={results.length === 1 ? "space-y-2" : "grid grid-cols-2 gap-2"}>
          {results.map((result) =>
            result.mediaType === "video" ? (
              <video
                key={result.mediaId}
                controls
                muted
                playsInline
                src={result.url}
                className="aspect-video w-full rounded-[10px] bg-background object-cover"
                aria-label={t("chat.generationTask.videoLabel")}
              />
            ) : (
              <OptimizedCdnImage
                key={result.mediaId}
                src={result.url}
                preset="preview"
                alt={task.name ?? t("chat.generationTask.imageAlt")}
                className="aspect-[4/3] w-full rounded-[10px] bg-background object-cover"
                loading="lazy"
                decoding="async"
              />
            ),
          )}
        </div>
      ) : null}

      {task.status === "failed" ? (
        <p className="mt-2 rounded-[10px] bg-destructive/[0.08] px-3 py-2 text-xs text-destructive">
          {task.error || t("chat.generationTask.failedFallback")}
        </p>
      ) : null}

      {task.prompt ? (
        <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-muted-foreground">
          {task.prompt}
        </p>
      ) : null}
    </div>
  );
}

export function MessageBubble({ message }: { message: ChatMessage }) {
  const isUser = message.role === "user";

  if (isUser) {
    const content = message.segments[0]?.type === "text" ? message.segments[0].content : "";
    if (!content.trim()) return null;

    return (
      <div className="flex flex-col items-end">
        <div className="max-w-[78%] rounded-[14px] bg-accent/90 px-4 py-2.5 text-sm leading-relaxed text-foreground">
          <p className="whitespace-pre-wrap break-words">{content}</p>
        </div>
      </div>
    );
  }

  const hasResolvedGenerationTask = message.segments.some(
    (seg) => seg.type === "generation_task" && RESOLVED_GENERATION_TASK_STATUSES.has(seg.status),
  );
  const visibleSegments = message.segments.filter(
    (seg) =>
      seg.type === "action" ||
      seg.type === "generation_task" ||
      (seg.type === "text" &&
        seg.content.trim().length > 0 &&
        !(hasResolvedGenerationTask && isStaleGenerationPendingText(seg.content))),
  );
  if (visibleSegments.length === 0) return null;

  return (
    <div className="flex flex-col items-start gap-1.5">
      {visibleSegments.map((seg, i) => {
        const segKey = `${message.id}-seg-${i}`;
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
    </div>
  );
}
