import { type ReactNode, useCallback, useEffect, useRef, useState } from "react";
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
import { useAgentStore } from "@/stores/use-agent-store";
import { useAIStore } from "@/stores/use-ai-store";
import { useGenerationTaskStore } from "@/stores/use-generation-task-store";
import { type AppendInspiration, InspirationComposer } from "./agent-inspiration";
import { AgentPanelFrame } from "./agent-panel-frame";
import {
  collectCanvasTaskPrompts,
  mergeProjectActivityMessages,
  toDirectGenerationMessages,
} from "./chat-direct-generation-history";
import { ChatPanelComposer } from "./chat-panel-composer";
import { ChatPanelContent } from "./chat-panel-content";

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
  const agentPanelSide = useAgentStore((state) => state.agentPanelSide);
  const toggleAgentPanelSide = useAgentStore((state) => state.toggleAgentPanelSide);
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

  const releaseCanvasFocus = useCallback(() => {
    editorRef?.blur();
  }, [editorRef]);

  return (
    <AgentPanelFrame
      header={header}
      side={agentPanelSide}
      onToggleSide={toggleAgentPanelSide}
      onClose={closePanel}
      onPointerDownCapture={releaseCanvasFocus}
      onFocusCapture={releaseCanvasFocus}
      className={cn(isPickingQuestionImage && "invisible md:visible")}
      footer={
        isActiveOwner ? (
          <ChatPanelComposer
            directionRef={directionRef}
            key={historyScope}
            disabled={!isMessageHistoryReady || !canvasReady}
            onInitialDraftHandled={onInitialDraftHandled}
            accessory={composerAccessory}
          />
        ) : null
      }
    >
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
    </AgentPanelFrame>
  );
}

export function ChatPanel(props: ChatPanelProps) {
  const isOpen = useAgentStore((s) => s.isOpen);

  return isOpen ? <ChatPanelExpanded {...props} /> : null;
}
