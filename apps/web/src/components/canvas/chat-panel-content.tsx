import { ArrowDownIcon, ArrowUpRightIcon, ImageIcon, VideoCameraIcon } from "@phosphor-icons/react";
import type { AgentComposerSegment, AgentEvent, AgentQuestion } from "@repo/shared";
import { useQueryClient } from "@tanstack/react-query";
import { memo, useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { BerryOrbit } from "@/components/common/berryon-loader";
import { CdnImage } from "@/components/common/cdn-image";
import { agentEventKeys } from "@/hooks/use-agent-events";
import { agentMessageKeys } from "@/hooks/use-agent-messages";
import { useAgentQuestions } from "@/hooks/use-agent-questions";
import { useSkillCatalog } from "@/hooks/use-skill-catalog";
import { sendAgentMessage } from "@/lib/agent/agent-client";
import { useSession } from "@/lib/auth-client";
import { promptFirstPurchase } from "@/lib/first-purchase";
import { skillPreviewMedia } from "@/lib/skill-preview-media";
import { hasUnresolvedAppendInput } from "@/stores/agent-append-queue";
import { type ChatMessage, useAgentStore } from "@/stores/use-agent-store";
import { AgentEventCards } from "./agent-event-cards";
import { MessageBubble } from "./agent-message-bubble";
import { getAgentRetryContent } from "./agent-message-retry";
import { CHAT_MODE_CONTENT } from "./chat-mode-content";
import { getVisibleAgentEvents } from "./chat-panel-visible-events";
import { deliveryProgressText } from "./deliverable/delivery-state";
import { useDeliveryStatus } from "./deliverable/ledger-adapter";

const EMPTY_AGENT_EVENTS: AgentEvent[] = [];
const SCROLL_FOLLOW_THRESHOLD = 48;
const LOAD_OLDER_THRESHOLD = 80;

const MODE_BADGE_ICONS = {
  image: ImageIcon,
  video: VideoCameraIcon,
} as const;

const EMPTY_RETRY_CONTENT: AgentComposerSegment[] = [];

type RetrySkill = { title: string; version: string };

const ChatMessageRow = memo(function ChatMessageRow({
  message,
  isWorking,
  retryContent,
  retrySkill,
  onRetryMessage,
  onAnswerQuestion,
  onCancelQuestion,
  onRefreshQuestion,
  busyQuestionId,
  questionError,
}: {
  message: ChatMessage;
  isWorking: boolean;
  retryContent: AgentComposerSegment[];
  retrySkill?: RetrySkill;
  onRetryMessage: (content: AgentComposerSegment[], skill?: RetrySkill) => Promise<void>;
  onAnswerQuestion?: (question: AgentQuestion, answer: string | string[]) => void;
  onCancelQuestion?: (question: AgentQuestion) => void;
  onRefreshQuestion?: (question: AgentQuestion) => void;
  busyQuestionId?: string;
  questionError?: { questionId: string; message: string };
}) {
  const handleRetry = useCallback(() => {
    void onRetryMessage(retryContent, retrySkill);
  }, [onRetryMessage, retryContent, retrySkill]);

  return (
    <MessageBubble
      message={message}
      isWorking={isWorking}
      onAnswerQuestion={onAnswerQuestion}
      onCancelQuestion={onCancelQuestion}
      onRefreshQuestion={onRefreshQuestion}
      busyQuestionId={busyQuestionId}
      questionError={questionError}
      onRetry={retryContent.length > 0 ? handleRetry : undefined}
    />
  );
});

interface ChatPanelContentProps {
  hasOlderMessages: boolean;
  hasNewerMessages: boolean;
  isLoadingOlder: boolean;
  isLoadingNewer: boolean;
  onLoadOlder: () => void;
  onLoadNewer: () => void;
  olderMergeCount: number;
}

export function ChatPanelContent({
  hasOlderMessages,
  hasNewerMessages,
  isLoadingOlder,
  isLoadingNewer,
  onLoadOlder,
  onLoadNewer,
  olderMergeCount,
}: ChatPanelContentProps) {
  const { data: session, isPending: isSessionPending } = useSession();
  const questionActions = useAgentQuestions();
  const retrySubmittingRef = useRef(false);
  const chatHistory = useAgentStore((s) => s.chatHistory);
  const agentEvents = useAgentStore((s) => {
    if (!s.activeRunId) return EMPTY_AGENT_EVENTS;
    return s.agentEventsByRunId[s.activeRunId] ?? EMPTY_AGENT_EVENTS;
  });
  const isWorking = useAgentStore((s) => s.isWorking);
  const activeRequestId = useAgentStore((s) => s.activeRequestId);
  const editorRef = useAgentStore((s) => s.editorRef);
  const projectId = useAgentStore((s) => s.activeProjectId);
  const requestChatScrollToBottom = useAgentStore((s) => s.requestChatScrollToBottom);
  const setComposerDraft = useAgentStore((s) => s.setComposerDraft);
  const requestComposerSkill = useAgentStore((s) => s.requestComposerSkill);
  const chatComposerMode = useAgentStore((s) => s.chatComposerMode);
  const chatScrollRequest = useAgentStore((s) => s.chatScrollRequest);
  const scrollRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const lastScrollRequestRef = useRef(chatScrollRequest);
  const lastOlderMergeRef = useRef(olderMergeCount);
  const pendingOlderAnchorRef = useRef<{ scrollHeight: number; scrollTop: number } | null>(null);
  const followRef = useRef(false);
  const [isFollowEnabled, setIsFollowEnabled] = useState(false);
  const { t, i18n } = useTranslation("canvas");
  const ledger = useDeliveryStatus(projectId);
  const queryClient = useQueryClient();
  const visibleAgentEvents = getVisibleAgentEvents(agentEvents, chatHistory.length > 0);
  const modeContent = CHAT_MODE_CONTENT[chatComposerMode];
  const hasChatContent = chatHistory.length > 0 || visibleAgentEvents.length > 0;

  const catalog = useSkillCatalog(!hasChatContent && chatComposerMode === "agent");
  const starterKeys = modeContent.starterPromptKeys.filter((key) => {
    const id = modeContent.starterSkillIds?.[key];
    return !id || catalog.data?.some((skill) => skill.id === id);
  });

  const ledgerByRunId = useMemo(() => {
    const map = new Map<string, NonNullable<typeof ledger.data>[number]>();
    if (!ledger.data) return map;
    for (const pack of ledger.data) {
      if (pack.runId) map.set(pack.runId, pack);
    }
    return map;
  }, [ledger.data]);

  // O(N) precomputation of preceding user retry payload + skill so streaming
  // tokens never trigger O(N²) slice().reverse().find() per message.
  const retryByIndex = useMemo(() => {
    let lastUserIndex = -1;
    let lastUserSkill: RetrySkill | undefined;
    let lastUserRetryContent: AgentComposerSegment[] = EMPTY_RETRY_CONTENT;

    return chatHistory.map((msg, index) => {
      const hasQuestion = msg.segments.some((segment) => segment.type === "question");
      const entry = {
        retryContent: hasQuestion || lastUserIndex < 0 ? EMPTY_RETRY_CONTENT : lastUserRetryContent,
        retrySkill: lastUserSkill,
      };
      if (msg.role === "user") {
        lastUserIndex = index;
        lastUserSkill = msg.segments.find((segment) => segment.type === "skill")?.skill;
        lastUserRetryContent = getAgentRetryContent(chatHistory, index + 1);
      }
      return entry;
    });
  }, [chatHistory]);

  const updateFollowEnabled = useCallback((enabled: boolean) => {
    followRef.current = enabled;
    setIsFollowEnabled(enabled);
  }, []);

  const handleScroll = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    const isAtBottom = el.scrollHeight - el.scrollTop - el.clientHeight <= SCROLL_FOLLOW_THRESHOLD;
    updateFollowEnabled(isAtBottom);

    if (el.scrollTop <= LOAD_OLDER_THRESHOLD) {
      pendingOlderAnchorRef.current = { scrollHeight: el.scrollHeight, scrollTop: el.scrollTop };
      if (hasOlderMessages && !isLoadingOlder) {
        onLoadOlder();
      }
    }
    if (isAtBottom && hasNewerMessages && !isLoadingNewer) {
      onLoadNewer();
    }
  }, [
    hasNewerMessages,
    hasOlderMessages,
    isLoadingNewer,
    isLoadingOlder,
    onLoadNewer,
    onLoadOlder,
    updateFollowEnabled,
  ]);

  const handleJumpToBottom = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
    updateFollowEnabled(true);
  }, [updateFollowEnabled]);

  const handleStarterPrompt = (prompt: string) => {
    const activeElement = document.activeElement;
    setComposerDraft(prompt);
    window.requestAnimationFrame(() => {
      if (document.activeElement !== activeElement) return;
      document.querySelector<HTMLElement>("[data-agent-composer-input]")?.focus();
    });
  };

  const handleStarterSelect = (prompt: string, skill?: { skillId: string; title: string }) => {
    if (skill) {
      requestComposerSkill(skill);
      return;
    }
    handleStarterPrompt(prompt);
  };

  const handleRetry = useCallback(
    async (content: AgentComposerSegment[], skill?: { title: string; version: string }) => {
      if (!editorRef || !projectId || isWorking || content.length === 0) return;
      if (isSessionPending || !session?.user.id || retrySubmittingRef.current) return;
      if (hasUnresolvedAppendInput({ userId: session.user.id, projectId }, content)) {
        toast.info(t("chat.append.unavailable"));
        return;
      }
      retrySubmittingRef.current = true;
      try {
        if (await promptFirstPurchase(session.user.id)) return;
        if (useAgentStore.getState().activeProjectId !== projectId) return;
        requestChatScrollToBottom();
        const sent = await sendAgentMessage({
          editor: editorRef,
          projectId,
          content,
          skillTitle: skill?.title,
          skillVersion: skill?.version,
          expectedUserId: session.user.id,
        });
        if (!sent) return;
        queryClient.invalidateQueries({ queryKey: agentMessageKeys.detail(projectId) });
        queryClient.invalidateQueries({ queryKey: agentEventKeys.detail(projectId) });
      } catch (error) {
        toast.error(error instanceof Error ? error.message : t("common:errors.operationFailed"));
      } finally {
        retrySubmittingRef.current = false;
      }
    },
    [
      editorRef,
      isWorking,
      isSessionPending,
      projectId,
      queryClient,
      requestChatScrollToBottom,
      session?.user.id,
      t,
    ],
  );

  // Follow content growth only after an explicit scroll request or when the user
  // is already at the bottom. Observe the content element, not the scroll
  // container: the container keeps a fixed height, so its own size never changes
  // when messages grow; only the inner content box does.
  useLayoutEffect(() => {
    const el = scrollRef.current;
    const content = contentRef.current;
    if (!el || !content || !hasChatContent) return;
    const observer = new ResizeObserver(() => {
      if (followRef.current) {
        el.scrollTop = el.scrollHeight;
      }
    });
    observer.observe(content);
    return () => observer.disconnect();
  }, [hasChatContent]);

  useLayoutEffect(() => {
    if (chatScrollRequest === lastScrollRequestRef.current) return;
    const el = scrollRef.current;
    if (!el || !hasChatContent) return;
    lastScrollRequestRef.current = chatScrollRequest;
    el.scrollTop = el.scrollHeight;
    updateFollowEnabled(true);
  }, [chatScrollRequest, hasChatContent, updateFollowEnabled]);

  // Keep the user's reading position stable when an older page is prepended:
  // the scroll container's content grows above the current viewport, so
  // compensate scrollTop by the height added since the load was triggered.
  useLayoutEffect(() => {
    if (olderMergeCount === lastOlderMergeRef.current) return;
    lastOlderMergeRef.current = olderMergeCount;
    const el = scrollRef.current;
    const pending = pendingOlderAnchorRef.current;
    if (!el || !pending) return;
    pendingOlderAnchorRef.current = null;
    el.scrollTop = pending.scrollTop + (el.scrollHeight - pending.scrollHeight);
  }, [olderMergeCount]);

  if (chatHistory.length === 0 && visibleAgentEvents.length === 0) {
    const ModeBadgeIcon =
      modeContent.contentKey === "agent" ? null : MODE_BADGE_ICONS[modeContent.contentKey];

    return (
      <div className="relative flex flex-1 overflow-x-hidden overflow-y-auto px-3.5 py-5 text-muted-foreground">
        {/* Whisper-quiet top warmth to lift the Void empty state without competing with covers */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-10 top-6 h-24 rounded-full bg-primary/8 blur-3xl"
        />

        <div className="relative m-auto w-full max-w-sm">
          {/* Editorial compact Brand Header */}
          <div className="flex items-center gap-3 px-0.5">
            <div className="relative grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-border/80 bg-accent/60 shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]">
              {ModeBadgeIcon ? (
                <ModeBadgeIcon className="h-5 w-5 text-primary" weight="duotone" />
              ) : (
                <img
                  src="/assets/logo.webp"
                  alt=""
                  aria-hidden="true"
                  className="h-7 w-7 object-contain drop-shadow-[0_3px_8px_rgba(0,0,0,0.4)]"
                />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[15px] font-semibold tracking-[-0.015em] text-foreground">
                {t(`chat.modeContent.${modeContent.contentKey}.emptyTitle`)}
              </p>
              <p className="mt-0.5 text-[11.5px] leading-4 text-muted-foreground">
                {t(`chat.modeContent.${modeContent.contentKey}.emptyDescription`)}
              </p>
            </div>
          </div>

          {/* 2x2 Visual Cover Gallery */}
          {starterKeys.length > 0 ? (
            <div className="mt-5 grid grid-cols-2 gap-2.5">
              {starterKeys.map((promptKey) => {
                const badge = t(
                  `chat.modeContent.${modeContent.contentKey}.starterPrompts.${promptKey}.badge`,
                );
                const title = t(
                  `chat.modeContent.${modeContent.contentKey}.starterPrompts.${promptKey}.title`,
                );
                const hint = t(
                  `chat.modeContent.${modeContent.contentKey}.starterPrompts.${promptKey}.hint`,
                );
                const prompt = t(
                  `chat.modeContent.${modeContent.contentKey}.starterPrompts.${promptKey}.prompt`,
                );
                const skillId = modeContent.starterSkillIds?.[promptKey];
                const skill = skillId && catalog.data?.find((item) => item.id === skillId);
                const coverSrc =
                  (skill && skillPreviewMedia(skill)[0]?.src) ??
                  modeContent.starterCovers[promptKey];
                const skillTitle = skillId
                  ? t(`agent.skills.${skillId}`, { defaultValue: title })
                  : undefined;

                return (
                  <button
                    type="button"
                    key={promptKey}
                    disabled={isWorking || !editorRef}
                    onClick={() =>
                      handleStarterSelect(
                        prompt,
                        skillId && skillTitle ? { skillId, title: skillTitle } : undefined,
                      )
                    }
                    className="group relative aspect-[4/4.35] w-full cursor-pointer overflow-hidden rounded-xl border border-border/75 bg-card text-left transition-[border-color,transform,box-shadow] duration-200 hover:-translate-y-0.5 hover:border-primary/55 hover:shadow-[0_14px_30px_rgba(0,0,0,0.45)] focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50 motion-reduce:transform-none motion-reduce:transition-none"
                  >
                    {coverSrc ? (
                      <CdnImage
                        src={coverSrc}
                        alt={title}
                        loading="lazy"
                        decoding="async"
                        className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.07] motion-reduce:transform-none motion-reduce:transition-none"
                      />
                    ) : null}

                    {/* Multi-stop dark editorial scrim for guaranteed high-contrast legibility */}
                    <div
                      aria-hidden="true"
                      className="absolute inset-0 bg-gradient-to-t from-background/95 via-background/35 to-background/10"
                    />

                    {/* Top metadata row: frosted category pill + hover action cue */}
                    <div className="absolute inset-x-2 top-2 flex items-center justify-between gap-1">
                      <span className="inline-flex max-w-[78%] truncate rounded-full border border-foreground/15 bg-background/65 px-2 py-0.5 text-[10px] font-medium text-foreground backdrop-blur-md">
                        {badge}
                      </span>
                      <span
                        aria-hidden="true"
                        className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground opacity-0 shadow-sm transition-[opacity,transform] duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:opacity-100 motion-reduce:transform-none motion-reduce:transition-none"
                      >
                        <ArrowUpRightIcon className="h-3 w-3" weight="bold" />
                      </span>
                    </div>

                    {/* Bottom editorial cover caption */}
                    <div className="absolute inset-x-2.5 bottom-2.5">
                      <span className="block truncate text-xs font-semibold leading-tight text-foreground">
                        {title}
                      </span>
                      <span className="mt-0.5 block truncate text-[10.5px] leading-tight text-foreground/75">
                        {hint}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          ) : null}
        </div>
      </div>
    );
  }

  return (
    <div className="relative min-h-0 flex-1">
      {isLoadingOlder ? (
        <div className="pointer-events-none absolute inset-x-0 top-2 z-10 flex justify-center">
          <output
            aria-live="polite"
            className="flex items-center gap-1.5 rounded-full border border-border/80 bg-popover/95 px-3 py-1 text-[11px] text-muted-foreground shadow-[0_8px_24px_hsl(var(--background)/0.25)]"
          >
            <BerryOrbit className="size-3" />
            {t("chat.loadingOlderMessages")}
          </output>
        </div>
      ) : null}
      <div ref={scrollRef} onScroll={handleScroll} className="h-full overflow-y-auto px-4 py-4">
        <div ref={contentRef} className="space-y-3">
          {chatHistory.map((msg, index) => {
            const { retryContent, retrySkill } = retryByIndex[index] ?? {
              retryContent: EMPTY_RETRY_CONTENT,
              retrySkill: undefined,
            };
            const pack =
              msg.role === "assistant" && msg.run?.runId
                ? ledgerByRunId.get(msg.run.runId)
                : undefined;
            const message = pack
              ? {
                  ...msg,
                  segments: [
                    {
                      type: "text" as const,
                      content: deliveryProgressText(pack, i18n.languages, t),
                    },
                  ],
                }
              : msg;
            const hasQuestionSegment = msg.segments.some((segment) => segment.type === "question");
            const msgBusyQuestionId = hasQuestionSegment
              ? questionActions.busyQuestionId
              : undefined;
            const msgQuestionError = hasQuestionSegment ? questionActions.questionError : undefined;
            return (
              <ChatMessageRow
                key={msg.id}
                message={message}
                retryContent={retryContent}
                retrySkill={retrySkill}
                onRetryMessage={handleRetry}
                onAnswerQuestion={questionActions.onAnswerQuestion}
                onCancelQuestion={questionActions.onCancelQuestion}
                onRefreshQuestion={questionActions.onRefreshQuestion}
                busyQuestionId={msgBusyQuestionId}
                questionError={msgQuestionError}
                isWorking={
                  isWorking &&
                  msg.role === "assistant" &&
                  (activeRequestId
                    ? msg.requestId === activeRequestId
                    : index === chatHistory.length - 1)
                }
              />
            );
          })}
          {visibleAgentEvents.length > 0 ? <AgentEventCards events={visibleAgentEvents} /> : null}
        </div>
      </div>
      {!isFollowEnabled ? (
        <button
          type="button"
          onClick={handleJumpToBottom}
          aria-label={t("chat.scrollToBottom")}
          title={t("chat.scrollToBottom")}
          className="absolute bottom-3 left-1/2 z-20 flex h-9 w-9 -translate-x-1/2 items-center justify-center rounded-full border border-border/80 bg-popover text-foreground shadow-[0_8px_24px_hsl(var(--background)/0.35)] transition-all hover:bg-accent active:scale-95 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
        >
          <ArrowDownIcon className="h-4 w-4" />
        </button>
      ) : null}
    </div>
  );
}
