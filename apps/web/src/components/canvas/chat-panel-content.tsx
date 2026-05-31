import { OptimizedCdnImage } from "@/components/common/optimized-cdn-image";
import { agentEventKeys } from "@/hooks/use-agent-events";
import { decideAgentConfirmation } from "@/lib/agent/agent-client";
import { type ChatMessage, useAgentStore } from "@/stores/use-agent-store";
import { useAIStore } from "@/stores/use-ai-store";
import {
  CheckCircleIcon,
  CircleNotchIcon,
  ImageIcon,
  SpinnerGapIcon,
  VideoCameraIcon,
  WarningIcon,
} from "@phosphor-icons/react";
import type {
  ActionStatus,
  AgentConfirmationRequestEvent,
  AgentEvent,
  AgentMessageGenerationTaskSegment,
} from "@repo/shared";
import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { AgentEventCards } from "./agent-event-cards";
import { AgentIcon } from "./agent-icon";
import { AgentSkillPicker } from "./agent-skill-picker";
import { getVisibleAgentEvents } from "./chat-panel-visible-events";

const EMPTY_AGENT_EVENTS: AgentEvent[] = [];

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

function MessageBubble({ message }: { message: ChatMessage }) {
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

  const visibleSegments = message.segments.filter(
    (seg) =>
      seg.type === "action" ||
      seg.type === "generation_task" ||
      (seg.type === "text" && seg.content.trim().length > 0),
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

function StarterPromptButton({
  label,
  onClick,
}: {
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="rounded-full bg-background/80 px-3 py-1.5 text-xs text-foreground shadow-[inset_0_0_0_1px_hsl(var(--border)/0.72)] transition-colors hover:bg-background"
    >
      {label}
    </button>
  );
}

export function ChatPanelContent() {
  const chatHistory = useAgentStore((s) => s.chatHistory);
  const agentEvents = useAgentStore((s) => {
    if (!s.activeRunId) return EMPTY_AGENT_EVENTS;
    return s.agentEventsByRunId[s.activeRunId] ?? EMPTY_AGENT_EVENTS;
  });
  const editorRef = useAgentStore((s) => s.editorRef);
  const isWorking = useAgentStore((s) => s.isWorking);
  const setComposerDraft = useAgentStore((s) => s.setComposerDraft);
  const updateAgentEvent = useAgentStore((s) => s.updateAgentEvent);
  const projectId = useAIStore((s) => s.projectId);
  const queryClient = useQueryClient();
  const scrollRef = useRef<HTMLDivElement>(null);
  const { t } = useTranslation("canvas");
  const visibleAgentEvents = getVisibleAgentEvents(agentEvents, chatHistory.length > 0);

  const scrollToBottom = useCallback(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, []);

  useEffect(() => {
    return useAgentStore.subscribe(scrollToBottom);
  }, [scrollToBottom]);

  const refreshAgentEvents = useCallback(() => {
    if (!projectId) return;
    void queryClient.invalidateQueries({ queryKey: agentEventKeys.detail(projectId) });
  }, [projectId, queryClient]);

  const updateConfirmationStatus = useCallback(
    (event: AgentConfirmationRequestEvent, status: "confirmed" | "cancelled") => {
      updateAgentEvent({ ...event, payload: { ...event.payload, status } });
    },
    [updateAgentEvent],
  );

  const handleConfirmConfirmation = useCallback(
    async (event: AgentConfirmationRequestEvent) => {
      if (!editorRef) return;
      try {
        await decideAgentConfirmation({
          confirmationId: event.payload.confirmationId,
          decision: "confirm",
          editor: editorRef,
        });
        updateConfirmationStatus(event, "confirmed");
        refreshAgentEvents();
      } catch (error) {
        console.warn("[Agent] Failed to confirm action:", error);
      }
    },
    [editorRef, refreshAgentEvents, updateConfirmationStatus],
  );

  const handleCancelConfirmation = useCallback(
    async (event: AgentConfirmationRequestEvent) => {
      try {
        await decideAgentConfirmation({
          confirmationId: event.payload.confirmationId,
          decision: "cancel",
        });
        updateConfirmationStatus(event, "cancelled");
        refreshAgentEvents();
      } catch (error) {
        console.warn("[Agent] Failed to cancel action:", error);
      }
    },
    [refreshAgentEvents, updateConfirmationStatus],
  );

  if (chatHistory.length === 0 && visibleAgentEvents.length === 0) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6 text-center text-muted-foreground">
        <AgentIcon className="h-10 w-10 text-muted-foreground" />
        <div>
          <p className="text-sm font-medium text-foreground">{t("chat.assistantName")}</p>
          <p className="mt-1 text-xs">{t("chat.emptyDescription")}</p>
        </div>
        <AgentSkillPicker />
        <div className="flex flex-wrap justify-center gap-2">
          <StarterPromptButton
            label={t("chat.starterPromptCreate")}
            onClick={() => setComposerDraft(t("chat.starterPromptCreate"))}
          />
          <StarterPromptButton
            label={t("chat.starterPromptSelection")}
            onClick={() => setComposerDraft(t("chat.starterPromptSelection"))}
          />
          <StarterPromptButton
            label={t("chat.starterPromptIdeas")}
            onClick={() => setComposerDraft(t("chat.starterPromptIdeas"))}
          />
        </div>
      </div>
    );
  }

  return (
    <div ref={scrollRef} className="flex-1 space-y-3 overflow-y-auto px-4 py-4">
      {chatHistory.map((msg) => (
        <MessageBubble key={msg.id} message={msg} />
      ))}
      {visibleAgentEvents.length > 0 ? (
        <AgentEventCards
          events={visibleAgentEvents}
          onConfirmConfirmation={handleConfirmConfirmation}
          onCancelConfirmation={handleCancelConfirmation}
        />
      ) : null}
      {isWorking ? (
        <div className="flex items-center gap-2 rounded-[12px] bg-background/45 px-3 py-2 text-xs text-muted-foreground shadow-[inset_0_0_0_1px_hsl(var(--border)/0.56)]">
          <SpinnerGapIcon className="h-3.5 w-3.5 animate-spin" />
          <span>{t("chat.workingLabel")}</span>
        </div>
      ) : null}
    </div>
  );
}
