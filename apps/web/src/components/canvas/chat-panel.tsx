import { XIcon } from "@phosphor-icons/react";
import { type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { BetaBadge } from "@/components/common/beta-badge";
import { useAgentEvents } from "@/hooks/use-agent-events";
import {
  type AgentMessagePageCursor,
  fetchAgentMessagePage,
  useAgentMessages,
} from "@/hooks/use-agent-messages";
import { useProject } from "@/hooks/use-projects";
import { getCurrentUserId, useSession } from "@/lib/auth-client";
import { resolveProjectComposerMode } from "@/lib/chat-composer-mode";
import { cn } from "@/lib/utils";
import { useAgentQuestionCanvasPick } from "@/stores/use-agent-question-canvas-pick";
import {
  AGENT_PANEL_MAX_WIDTH,
  AGENT_PANEL_MIN_WIDTH,
  useAgentStore,
} from "@/stores/use-agent-store";
import { useAIStore } from "@/stores/use-ai-store";
import { useGenerationTaskStore } from "@/stores/use-generation-task-store";
import { AgentIcon } from "./agent-icon";
import { AgentSubscriptionNotice } from "./agent-subscription-notice";
import {
  collectCanvasTaskPrompts,
  mergeProjectActivityMessages,
  toDirectGenerationMessages,
} from "./chat-direct-generation-history";
import { ChatPanelComposer } from "./chat-panel-composer";
import { ChatPanelContent } from "./chat-panel-content";

function preventHorizontalSwipe(event: React.WheelEvent) {
  if (event.deltaX > 0) {
    event.preventDefault();
  }
}

function stopPanelEventPropagation(event: React.SyntheticEvent) {
  event.stopPropagation();
}

function ChatTriggerButton() {
  const openPanel = useAgentStore((state) => state.openPanel);
  const { t } = useTranslation("canvas");

  return (
    <button
      type="button"
      onClick={openPanel}
      className="pointer-events-auto fixed bottom-6 right-6 z-200 flex h-12 w-12 items-center justify-center rounded-full bg-popover text-foreground transition-all hover:bg-accent active:scale-95"
      aria-label={t("chat.openAssistant")}
    >
      <AgentIcon className="h-6 w-6" />
    </button>
  );
}

interface ChatPanelProps {
  canvasReady?: boolean;
  onInitialDraftHandled?: () => void;
  composerAccessory?: ReactNode;
}

function ChatPanelExpanded({
  canvasReady = true,
  onInitialDraftHandled,
  composerAccessory,
}: ChatPanelProps) {
  const closePanel = useAgentStore((state) => state.closePanel);
  const hydrateMessages = useAgentStore((state) => state.hydrateMessages);
  const prependOlderMessages = useAgentStore((state) => state.prependOlderMessages);
  const appendNewerMessages = useAgentStore((state) => state.appendNewerMessages);
  const requestChatScrollToBottom = useAgentStore((state) => state.requestChatScrollToBottom);
  const agentPanelWidth = useAgentStore((state) => state.agentPanelWidth);
  const setAgentPanelWidth = useAgentStore((state) => state.setAgentPanelWidth);
  const setActiveProject = useAgentStore((state) => state.setActiveProject);
  const activeUserId = useAgentStore((state) => state.activeUserId);
  const activeProjectId = useAgentStore((state) => state.activeProjectId);
  const editorRef = useAgentStore((s) => s.editorRef);
  const projectId = useAIStore((s) => s.projectId);
  const { data: project } = useProject(projectId ?? "");
  const browseProjectTasks = useGenerationTaskStore((s) => s.browseProjectTasks);
  const setChatComposerMode = useAgentStore((s) => s.setChatComposerMode);
  const hydrateDirectGenerationPreferences = useAgentStore(
    (s) => s.hydrateDirectGenerationPreferences,
  );
  const hydrateAgentModelPreferences = useAgentStore((s) => s.hydrateAgentModelPreferences);
  const isPickingQuestionImage = useAgentQuestionCanvasPick((state) => Boolean(state.pick));
  const { t } = useTranslation("canvas");
  const { data: session, isPending: isSessionPending } = useSession();
  const userId = session?.user.id;
  const ownsProject =
    !!userId && !!projectId && project?.id === projectId && project.userId === userId;
  const isActiveOwner = ownsProject && activeProjectId === projectId && activeUserId === userId;
  const historyScope = projectId && userId ? `${userId}:${projectId}` : null;
  const { data: dbPage, isError: isMessageHistoryError } = useAgentMessages(
    isActiveOwner ? (projectId ?? undefined) : undefined,
    userId,
  );
  useAgentEvents(isActiveOwner ? (projectId ?? undefined) : undefined, userId);
  const activeHistoryScope = useRef<string | null>(null);
  const hydratedScope = useRef<string | null>(null);
  const hydratingScope = useRef<string | null>(null);
  const resizeDragRef = useRef<{ startX: number; startWidth: number } | null>(null);
  const [isResizing, setIsResizing] = useState(false);
  const [isMessageHistoryReady, setIsMessageHistoryReady] = useState(false);
  const [olderCursor, setOlderCursor] = useState<AgentMessagePageCursor | null>(null);
  const [olderTaskCursor, setOlderTaskCursor] = useState<string | null>(null);
  const [newerCursor, setNewerCursor] = useState<AgentMessagePageCursor | null>(null);
  const [hasMoreOlder, setHasMoreOlder] = useState(false);
  const [hasMoreOlderTasks, setHasMoreOlderTasks] = useState(false);
  const [hasMoreNewer, setHasMoreNewer] = useState(false);
  const [isLoadingOlder, setIsLoadingOlder] = useState(false);
  const [isLoadingNewer, setIsLoadingNewer] = useState(false);
  const [olderMergeCount, setOlderMergeCount] = useState(0);
  const loadingOlderRef = useRef(false);
  const loadingNewerRef = useRef(false);

  const isCurrentHistoryOwner = useCallback(() => {
    const state = useAgentStore.getState();
    return (
      !!userId &&
      !!projectId &&
      getCurrentUserId() === userId &&
      useAIStore.getState().projectId === projectId &&
      state.activeProjectId === projectId &&
      state.activeUserId === userId
    );
  }, [projectId, userId]);

  // When projectId changes, clear store so new project's messages can hydrate
  useEffect(() => {
    const previousUserId = useAgentStore.getState().activeUserId;
    if (!isSessionPending && previousUserId && previousUserId !== userId) {
      setActiveProject(null);
      activeHistoryScope.current = null;
    }
    if (
      ownsProject &&
      projectId &&
      userId &&
      project &&
      historyScope !== activeHistoryScope.current
    ) {
      setActiveProject(projectId, userId);
      activeHistoryScope.current = historyScope;
      hydratedScope.current = null;
      hydratingScope.current = null;
      setIsMessageHistoryReady(false);
      setOlderCursor(null);
      setOlderTaskCursor(null);
      setNewerCursor(null);
      setHasMoreOlder(false);
      setHasMoreOlderTasks(false);
      setHasMoreNewer(false);
      setIsLoadingOlder(false);
      setIsLoadingNewer(false);
      loadingOlderRef.current = false;
      loadingNewerRef.current = false;
      let savedMode: string | null = null;
      try {
        savedMode = window.localStorage.getItem("berryon-chat-composer-mode");
      } catch {
        /* Use the project creation default when storage is blocked. */
      }
      setChatComposerMode(
        resolveProjectComposerMode(projectId, savedMode, project.defaultChatComposerMode),
        projectId,
      );
      hydrateDirectGenerationPreferences(projectId);
      hydrateAgentModelPreferences(projectId);
    }
  }, [
    projectId,
    project,
    userId,
    historyScope,
    isSessionPending,
    ownsProject,
    setActiveProject,
    setChatComposerMode,
    hydrateDirectGenerationPreferences,
    hydrateAgentModelPreferences,
  ]);

  useEffect(() => {
    if (!projectId || !userId || !dbPage || !isCurrentHistoryOwner()) return;
    const questions = dbPage.messages.filter((message) =>
      message.content.some((segment) => segment.type === "question"),
    );
    if (questions.length > 0) appendNewerMessages(projectId, questions, userId);
  }, [appendNewerMessages, dbPage, isCurrentHistoryOwner, projectId, userId]);

  // Rebuild the project timeline from durable Agent messages and generation tasks.
  useEffect(() => {
    if (
      !isActiveOwner ||
      !projectId ||
      !userId ||
      !historyScope ||
      !isCurrentHistoryOwner() ||
      (!dbPage && !isMessageHistoryError)
    )
      return;
    if (hydratedScope.current === historyScope || hydratingScope.current === historyScope) {
      return;
    }
    hydratingScope.current = historyScope;

    void browseProjectTasks(projectId, null, {
      orderBy: "createdAt",
      directGenerationsOnly: true,
    })
      .catch((error) => {
        console.error("Failed to recover direct generation history", error);
        return { tasks: [], nextCursor: null };
      })
      .then((taskPage) => {
        if (!isCurrentHistoryOwner()) return;
        const messagePage = dbPage ?? { messages: [], nextCursor: null, hasMore: false };
        const canvasPrompts = collectCanvasTaskPrompts(editorRef?.getCurrentPageShapes() ?? []);
        const directMessages = toDirectGenerationMessages(taskPage.tasks, canvasPrompts);
        hydrateMessages(
          projectId,
          mergeProjectActivityMessages(messagePage.messages, directMessages),
          userId,
        );
        const first = messagePage.messages[0];
        const last = messagePage.messages.at(-1);
        setOlderCursor(first ? { createdAt: first.createdAt, id: first.id } : null);
        setOlderTaskCursor(taskPage.nextCursor);
        setNewerCursor(last ? { createdAt: last.createdAt, id: last.id } : null);
        setHasMoreOlder(messagePage.hasMore);
        setHasMoreOlderTasks(Boolean(taskPage.nextCursor));
        setHasMoreNewer(false);
        hydratedScope.current = historyScope;
        requestChatScrollToBottom();
        setIsMessageHistoryReady(true);
      })
      .finally(() => {
        if (hydratingScope.current === historyScope) {
          hydratingScope.current = null;
        }
      });
  }, [
    browseProjectTasks,
    dbPage,
    editorRef,
    hydrateMessages,
    historyScope,
    isActiveOwner,
    isCurrentHistoryOwner,
    isMessageHistoryError,
    projectId,
    requestChatScrollToBottom,
    userId,
  ]);

  const loadOlderMessages = useCallback(async () => {
    const canLoadMessages = hasMoreOlder && Boolean(olderCursor);
    const canLoadTasks = hasMoreOlderTasks && Boolean(olderTaskCursor);
    if (
      !projectId ||
      !userId ||
      !isCurrentHistoryOwner() ||
      loadingOlderRef.current ||
      (!canLoadMessages && !canLoadTasks)
    )
      return;
    loadingOlderRef.current = true;
    setIsLoadingOlder(true);
    try {
      const [messagePage, taskPage] = await Promise.all([
        canLoadMessages
          ? fetchAgentMessagePage(projectId, { direction: "older", cursor: olderCursor })
          : null,
        canLoadTasks
          ? browseProjectTasks(projectId, olderTaskCursor, {
              orderBy: "createdAt",
              directGenerationsOnly: true,
            })
          : null,
      ]);
      if (!isCurrentHistoryOwner()) return;
      const canvasPrompts = collectCanvasTaskPrompts(editorRef?.getCurrentPageShapes() ?? []);
      prependOlderMessages(
        projectId,
        mergeProjectActivityMessages(
          messagePage?.messages ?? [],
          toDirectGenerationMessages(taskPage?.tasks ?? [], canvasPrompts),
        ),
        userId,
      );
      if (messagePage) {
        setOlderCursor(messagePage.nextCursor);
        setHasMoreOlder(messagePage.hasMore);
      }
      if (taskPage) {
        setOlderTaskCursor(taskPage.nextCursor);
        setHasMoreOlderTasks(Boolean(taskPage.nextCursor));
      }
      setOlderMergeCount((count) => count + 1);
    } finally {
      if (isCurrentHistoryOwner()) {
        loadingOlderRef.current = false;
        setIsLoadingOlder(false);
      }
    }
  }, [
    browseProjectTasks,
    editorRef,
    hasMoreOlder,
    hasMoreOlderTasks,
    isCurrentHistoryOwner,
    olderCursor,
    olderTaskCursor,
    prependOlderMessages,
    projectId,
    userId,
  ]);

  const loadNewerMessages = useCallback(async () => {
    if (
      !projectId ||
      !userId ||
      !isCurrentHistoryOwner() ||
      loadingNewerRef.current ||
      !hasMoreNewer ||
      !newerCursor
    )
      return;
    loadingNewerRef.current = true;
    setIsLoadingNewer(true);
    try {
      const page = await fetchAgentMessagePage(projectId, {
        direction: "newer",
        cursor: newerCursor,
      });
      if (!isCurrentHistoryOwner()) return;
      appendNewerMessages(projectId, page.messages, userId);
      setNewerCursor(page.nextCursor);
      setHasMoreNewer(page.hasMore);
    } finally {
      if (isCurrentHistoryOwner()) {
        loadingNewerRef.current = false;
        setIsLoadingNewer(false);
      }
    }
  }, [appendNewerMessages, hasMoreNewer, isCurrentHistoryOwner, newerCursor, projectId, userId]);

  const handleResizePointerDown = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      if (event.button !== 0) return;
      event.preventDefault();
      resizeDragRef.current = { startX: event.clientX, startWidth: agentPanelWidth };
      setIsResizing(true);
    },
    [agentPanelWidth],
  );

  const handleResizeKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLDivElement>) => {
      if (event.key === "ArrowLeft") {
        event.preventDefault();
        setAgentPanelWidth(agentPanelWidth + 24);
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        setAgentPanelWidth(agentPanelWidth - 24);
      } else if (event.key === "Home") {
        event.preventDefault();
        setAgentPanelWidth(AGENT_PANEL_MIN_WIDTH);
      } else if (event.key === "End") {
        event.preventDefault();
        setAgentPanelWidth(AGENT_PANEL_MAX_WIDTH);
      }
    },
    [agentPanelWidth, setAgentPanelWidth],
  );

  const releaseCanvasFocus = useCallback(() => {
    editorRef?.blur();
  }, [editorRef]);

  useEffect(() => {
    if (!isResizing) return;

    const previousCursor = document.body.style.cursor;
    const previousUserSelect = document.body.style.userSelect;
    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";

    const handlePointerMove = (event: PointerEvent) => {
      const drag = resizeDragRef.current;
      if (!drag) return;
      setAgentPanelWidth(drag.startWidth + drag.startX - event.clientX);
    };

    const stopResize = () => {
      resizeDragRef.current = null;
      setIsResizing(false);
    };

    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", stopResize);
    window.addEventListener("pointercancel", stopResize);

    return () => {
      document.body.style.cursor = previousCursor;
      document.body.style.userSelect = previousUserSelect;
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", stopResize);
      window.removeEventListener("pointercancel", stopResize);
    };
  }, [isResizing, setAgentPanelWidth]);

  return (
    <div
      onWheelCapture={preventHorizontalSwipe}
      onPointerDownCapture={releaseCanvasFocus}
      onFocusCapture={releaseCanvasFocus}
      onCopy={stopPanelEventPropagation}
      onCut={stopPanelEventPropagation}
      onPaste={stopPanelEventPropagation}
      onDragStart={stopPanelEventPropagation}
      className={cn(
        "pointer-events-auto fixed inset-y-0 right-0 z-200 flex w-full max-w-full select-text flex-col border-border/80 border-l bg-popover/82 shadow-[-18px_0_48px_hsl(var(--background)/0.28)] backdrop-blur-md overscroll-contain md:min-w-[320px]",
        isPickingQuestionImage && "invisible md:visible",
      )}
      style={{ width: agentPanelWidth }}
    >
      <div
        role="separator"
        aria-label={t("chat.resizePanel")}
        aria-orientation="vertical"
        aria-valuemin={AGENT_PANEL_MIN_WIDTH}
        aria-valuemax={AGENT_PANEL_MAX_WIDTH}
        aria-valuenow={agentPanelWidth}
        tabIndex={0}
        onPointerDown={handleResizePointerDown}
        onKeyDown={handleResizeKeyDown}
        className={cn(
          "absolute inset-y-0 -left-1.5 z-20 flex w-3 cursor-col-resize justify-center outline-hidden transition-colors before:my-3 before:w-px before:rounded-full before:bg-transparent before:transition-colors hover:bg-foreground/2 hover:before:bg-border focus-visible:before:bg-ring",
          isResizing && "bg-foreground/3 before:bg-ring",
        )}
      />
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3">
        <div className="flex items-center gap-2">
          <AgentIcon className="h-5 w-5 text-foreground" />
          <span className="text-sm font-semibold text-foreground">{t("chat.assistantName")}</span>
          <BetaBadge label={t("chat.betaLabel")} />
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={closePanel}
            className="rounded-[10px] p-1.5 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
            aria-label={t("chat.closePanel")}
          >
            <XIcon className="h-4 w-4" />
          </button>
        </div>
      </div>

      {isActiveOwner ? (
        <ChatPanelContent
          hasOlderMessages={hasMoreOlder || hasMoreOlderTasks}
          hasNewerMessages={hasMoreNewer}
          isLoadingOlder={isLoadingOlder}
          isLoadingNewer={isLoadingNewer}
          onLoadOlder={loadOlderMessages}
          onLoadNewer={loadNewerMessages}
          olderMergeCount={olderMergeCount}
        />
      ) : (
        <div className="flex-1" />
      )}

      {isActiveOwner ? <AgentSubscriptionNotice /> : null}
      <div className="relative border-t border-border/80 bg-[linear-gradient(180deg,hsl(var(--popover)/0.96),hsl(var(--popover)/0.9))]">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-8 bg-[linear-gradient(180deg,hsl(var(--background)/0.12),transparent)]" />
        <div className="relative">
          {isActiveOwner ? (
            <ChatPanelComposer
              key={historyScope}
              disabled={!isMessageHistoryReady || !canvasReady}
              onInitialDraftHandled={onInitialDraftHandled}
              accessory={composerAccessory}
            />
          ) : null}
        </div>
      </div>
    </div>
  );
}

export function ChatPanel(props: ChatPanelProps) {
  const isOpen = useAgentStore((s) => s.isOpen);

  return isOpen ? <ChatPanelExpanded {...props} /> : <ChatTriggerButton />;
}
