import {
  ArrowsInSimpleIcon,
  ArrowsLeftRightIcon,
  ArrowsOutSimpleIcon,
  SidebarSimpleIcon,
} from "@phosphor-icons/react";
import { type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { BetaBadge } from "@/components/common/beta-badge";
import { OverlayLayer } from "@/components/ui/overlay-layer";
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
  AGENT_PANEL_MAXIMIZED_MAX_WIDTH,
  AGENT_PANEL_MIN_WIDTH,
  useAgentStore,
} from "@/stores/use-agent-store";
import { useAIStore } from "@/stores/use-ai-store";
import { useGenerationTaskStore } from "@/stores/use-generation-task-store";
import { type AppendInspiration, InspirationComposer } from "./agent-inspiration";
import {
  collectCanvasTaskPrompts,
  mergeProjectActivityMessages,
  toDirectGenerationMessages,
} from "./chat-direct-generation-history";
import { ChatPanelComposer } from "./chat-panel-composer";
import { ChatPanelContent } from "./chat-panel-content";

const IS_MAC = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);
const TOGGLE_PANEL_SHORTCUT = IS_MAC ? "⌘/" : "Ctrl+/";

function preventHorizontalSwipe(event: React.WheelEvent) {
  if (event.deltaX > 0) {
    event.preventDefault();
  }
}

function stopPanelEventPropagation(event: React.SyntheticEvent) {
  event.stopPropagation();
}

interface ChatPanelProps {
  canvasReady?: boolean;
  onInitialDraftHandled?: () => void;
  composerAccessory?: ReactNode;
  /** Leading header content; the canvas passes its project menu here. */
  header?: ReactNode;
}

function ChatPanelExpanded({
  canvasReady = true,
  onInitialDraftHandled,
  composerAccessory,
  header,
}: ChatPanelProps) {
  const directionRef = useRef<AppendInspiration | null>(null);
  const addDirection = useCallback<AppendInspiration>(
    (text, intent) => directionRef.current?.(text, intent) ?? false,
    [],
  );
  const closePanel = useAgentStore((state) => state.closePanel);
  const hydrateMessages = useAgentStore((state) => state.hydrateMessages);
  const prependOlderMessages = useAgentStore((state) => state.prependOlderMessages);
  const appendNewerMessages = useAgentStore((state) => state.appendNewerMessages);
  const requestChatScrollToBottom = useAgentStore((state) => state.requestChatScrollToBottom);
  const agentPanelWidth = useAgentStore((state) => state.agentPanelWidth);
  const setAgentPanelWidth = useAgentStore((state) => state.setAgentPanelWidth);
  const agentPanelSide = useAgentStore((state) => state.agentPanelSide);
  const toggleAgentPanelSide = useAgentStore((state) => state.toggleAgentPanelSide);
  const isMaximized = useAgentStore((state) => state.isMaximized);
  const toggleMaximized = useAgentStore((state) => state.toggleMaximized);
  const setMaximized = useAgentStore((state) => state.setMaximized);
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
  const directTasksPrefetchRef = useRef<{
    scope: string;
    promise: ReturnType<typeof browseProjectTasks>;
  } | null>(null);
  const resizeDragRef = useRef<{ startX: number; startWidth: number } | null>(null);
  const [isResizing, setIsResizing] = useState(false);
  const [viewportWidth, setViewportWidth] = useState(() =>
    typeof window !== "undefined" ? window.innerWidth : AGENT_PANEL_MAXIMIZED_MAX_WIDTH + 24,
  );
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
      directTasksPrefetchRef.current = null;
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

  useEffect(() => {
    if (!isActiveOwner || !projectId || !userId || !historyScope || !isCurrentHistoryOwner()) {
      return;
    }
    if (directTasksPrefetchRef.current?.scope === historyScope) return;
    directTasksPrefetchRef.current = {
      scope: historyScope,
      promise: browseProjectTasks(projectId, null, {
        orderBy: "createdAt",
        directGenerationsOnly: true,
      }).catch((error) => {
        console.error("Failed to recover direct generation history", error);
        return { tasks: [], nextCursor: null };
      }),
    };
  }, [browseProjectTasks, historyScope, isActiveOwner, isCurrentHistoryOwner, projectId, userId]);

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

    const taskPagePromise =
      directTasksPrefetchRef.current?.scope === historyScope
        ? directTasksPrefetchRef.current.promise
        : browseProjectTasks(projectId, null, {
            orderBy: "createdAt",
            directGenerationsOnly: true,
          }).catch((error) => {
            console.error("Failed to recover direct generation history", error);
            return { tasks: [], nextCursor: null };
          });

    void taskPagePromise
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
    (event: React.PointerEvent<HTMLHRElement>) => {
      if (event.button !== 0) return;
      event.preventDefault();
      if (isMaximized) setMaximized(false);
      resizeDragRef.current = { startX: event.clientX, startWidth: agentPanelWidth };
      setIsResizing(true);
    },
    [agentPanelWidth, isMaximized, setMaximized],
  );

  const handleResizeKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLHRElement>) => {
      const direction = agentPanelSide === "right" ? -1 : 1;
      if (event.key === "ArrowRight") {
        event.preventDefault();
        if (isMaximized) setMaximized(false);
        setAgentPanelWidth(agentPanelWidth + 24 * direction);
      } else if (event.key === "ArrowLeft") {
        event.preventDefault();
        if (isMaximized) setMaximized(false);
        setAgentPanelWidth(agentPanelWidth - 24 * direction);
      } else if (event.key === "Home") {
        event.preventDefault();
        if (isMaximized) setMaximized(false);
        setAgentPanelWidth(AGENT_PANEL_MIN_WIDTH);
      } else if (event.key === "End") {
        event.preventDefault();
        if (isMaximized) setMaximized(false);
        setAgentPanelWidth(AGENT_PANEL_MAX_WIDTH);
      }
    },
    [agentPanelSide, agentPanelWidth, isMaximized, setAgentPanelWidth, setMaximized],
  );

  useEffect(() => {
    const handleResize = () => setViewportWidth(window.innerWidth);
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  const releaseCanvasFocus = useCallback(() => {
    editorRef?.blur();
  }, [editorRef]);

  useEffect(() => {
    if (!isResizing) return;

    const previousCursor = document.body.style.cursor;
    const previousUserSelect = document.body.style.userSelect;
    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";

    let resizeRafId: number | null = null;
    let pendingWidth: number | null = null;

    const flushWidth = () => {
      resizeRafId = null;
      if (pendingWidth !== null) {
        setAgentPanelWidth(pendingWidth);
        pendingWidth = null;
      }
    };

    const handlePointerMove = (event: PointerEvent) => {
      const drag = resizeDragRef.current;
      if (!drag) return;
      const deltaX = event.clientX - drag.startX;
      pendingWidth = drag.startWidth + (agentPanelSide === "right" ? -deltaX : deltaX);
      if (resizeRafId === null) {
        resizeRafId = requestAnimationFrame(flushWidth);
      }
    };

    const stopResize = () => {
      if (resizeRafId !== null) {
        cancelAnimationFrame(resizeRafId);
        resizeRafId = null;
      }
      if (pendingWidth !== null) {
        setAgentPanelWidth(pendingWidth);
        pendingWidth = null;
      }
      resizeDragRef.current = null;
      setIsResizing(false);
    };

    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", stopResize);
    window.addEventListener("pointercancel", stopResize);

    return () => {
      if (resizeRafId !== null) {
        cancelAnimationFrame(resizeRafId);
      }
      document.body.style.cursor = previousCursor;
      document.body.style.userSelect = previousUserSelect;
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", stopResize);
      window.removeEventListener("pointercancel", stopResize);
    };
  }, [agentPanelSide, isResizing, setAgentPanelWidth]);

  const effectiveWidth = isMaximized
    ? Math.min(AGENT_PANEL_MAXIMIZED_MAX_WIDTH, viewportWidth - 24)
    : agentPanelWidth;
  const isRightSide = agentPanelSide === "right";
  const dockTitle = t(isRightSide ? "shortcutsMenus.dockLeft" : "shortcutsMenus.dockRight");
  const maximizeTitle = t(
    isMaximized ? "shortcutsMenus.restoreChat" : "shortcutsMenus.maximizeChat",
  );
  const collapseTitle = `${t("chat.closePanel")} (${TOGGLE_PANEL_SHORTCUT})`;

  return (
    <OverlayLayer.Provider value={200}>
      <aside
        data-agent-panel={isRightSide ? "right" : "left"}
        onWheelCapture={preventHorizontalSwipe}
        onPointerDownCapture={releaseCanvasFocus}
        onFocusCapture={releaseCanvasFocus}
        onCopy={stopPanelEventPropagation}
        onCut={stopPanelEventPropagation}
        onPaste={stopPanelEventPropagation}
        onDragStart={stopPanelEventPropagation}
        className={cn(
          "pointer-events-auto fixed inset-y-0 z-200 flex w-full max-w-full select-text flex-col border-border/80 bg-popover/82 backdrop-blur-md overscroll-contain md:min-w-[320px]",
          isRightSide
            ? "right-0 border-l shadow-[-18px_0_48px_hsl(var(--background)/0.28)]"
            : "left-0 border-r shadow-[18px_0_48px_hsl(var(--background)/0.28)]",
          isPickingQuestionImage && "invisible md:visible",
        )}
        style={{ width: effectiveWidth }}
      >
        <hr
          aria-label={t("chat.resizePanel")}
          aria-orientation="vertical"
          aria-valuemin={AGENT_PANEL_MIN_WIDTH}
          aria-valuemax={AGENT_PANEL_MAX_WIDTH}
          aria-valuenow={effectiveWidth}
          tabIndex={0}
          onPointerDown={handleResizePointerDown}
          onKeyDown={handleResizeKeyDown}
          className={cn(
            "absolute inset-y-0 z-20 m-0 flex h-auto w-3 border-0 cursor-col-resize justify-center outline-hidden transition-colors before:my-3 before:w-px before:rounded-full before:bg-transparent before:transition-colors hover:bg-foreground/2 hover:before:bg-border focus-visible:before:bg-ring",
            isRightSide ? "-left-1.5" : "-right-1.5",
            isResizing && "bg-foreground/3 before:bg-ring",
          )}
        />
        <div className="flex items-center gap-1 border-border/60 border-b py-1.5 pr-2 pl-1.5">
          <div className="flex min-w-0 flex-1 items-center">{isRightSide ? null : header}</div>
          <BetaBadge label={t("chat.betaLabel")} className="shrink-0" />
          <button
            type="button"
            onClick={toggleAgentPanelSide}
            className="shrink-0 rounded-[10px] p-1.5 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
            aria-label={dockTitle}
            title={dockTitle}
          >
            <ArrowsLeftRightIcon className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={toggleMaximized}
            className="shrink-0 rounded-[10px] p-1.5 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
            aria-label={maximizeTitle}
            title={maximizeTitle}
          >
            {isMaximized ? (
              <ArrowsInSimpleIcon className="h-4 w-4" />
            ) : (
              <ArrowsOutSimpleIcon className="h-4 w-4" />
            )}
          </button>
          <button
            type="button"
            onClick={closePanel}
            className="inline-flex shrink-0 items-center gap-1 rounded-[10px] p-1.5 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
            aria-label={collapseTitle}
            title={collapseTitle}
          >
            <SidebarSimpleIcon className="h-4 w-4" />
            <kbd className="hidden rounded border border-border/70 bg-muted/60 px-1 py-0.5 font-sans text-[10px] leading-none text-muted-foreground sm:inline-block">
              {TOGGLE_PANEL_SHORTCUT}
            </kbd>
          </button>
        </div>

        {isActiveOwner ? (
          <InspirationComposer.Provider value={addDirection} key={historyScope}>
            <ChatPanelContent
              hasOlderMessages={hasMoreOlder || hasMoreOlderTasks}
              hasNewerMessages={hasMoreNewer}
              isLoadingOlder={isLoadingOlder}
              isLoadingNewer={isLoadingNewer}
              onLoadOlder={loadOlderMessages}
              onLoadNewer={loadNewerMessages}
              olderMergeCount={olderMergeCount}
            />
          </InspirationComposer.Provider>
        ) : (
          <div className="flex-1" />
        )}

        <div className="relative border-t border-border/80 bg-[linear-gradient(180deg,hsl(var(--popover)/0.96),hsl(var(--popover)/0.9))]">
          <div className="pointer-events-none absolute inset-x-0 top-0 h-8 bg-[linear-gradient(180deg,hsl(var(--background)/0.12),transparent)]" />
          <div className="relative">
            {isActiveOwner ? (
              <ChatPanelComposer
                directionRef={directionRef}
                key={historyScope}
                disabled={!isMessageHistoryReady || !canvasReady}
                onInitialDraftHandled={onInitialDraftHandled}
                accessory={composerAccessory}
              />
            ) : null}
          </div>
        </div>
      </aside>
    </OverlayLayer.Provider>
  );
}

export function ChatPanel(props: ChatPanelProps) {
  const isOpen = useAgentStore((s) => s.isOpen);

  return isOpen ? <ChatPanelExpanded {...props} /> : null;
}
