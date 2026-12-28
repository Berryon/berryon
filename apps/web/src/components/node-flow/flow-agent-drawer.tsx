import { type FlowAgentRunReport, flowRunActive, type NodeFlowDocument } from "@repo/shared";
import { type ReactNode, useEffect, useLayoutEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import {
  AgentEmptyState,
  AgentStarterCard,
  ScrollToBottomButton,
} from "@/components/canvas/agent-chat-parts";
import { AgentMessageErrorCard } from "@/components/canvas/agent-message-error-card";
import { AgentPanelFrame, useAgentPanelWidth } from "@/components/canvas/agent-panel-frame";
import { CHAT_MODE_CONTENT } from "@/components/canvas/chat-mode-content";
import { isChatAtBottom, useChatFollow } from "@/components/canvas/use-chat-follow";
import { BerryOrbit } from "@/components/common/berryon-loader";
import { openSettingsModal } from "@/components/settings/settings-context";
import { env } from "@/env";
import { flowAgentDockPadding } from "@/lib/flow-agent-steps";
import type { FlowAgentRunController } from "@/pages/node-flow/use-flow-agent-run";
import type { NodeFlowEditor } from "@/pages/node-flow/use-node-flow-editor";
import { type AgentPanelSide, type ChatMessage, useAgentStore } from "@/stores/use-agent-store";
import { FlowAgentComposer } from "./flow-agent-composer";
import { FlowAgentMediaCard } from "./flow-agent-media-card";
import { FlowAgentMessage, flowAgentMessageText } from "./flow-agent-message";
import { FlowAgentReport } from "./flow-agent-report";
import { FlowAgentRunCard, FlowAgentServerReport, flowAgentRunFailed } from "./flow-agent-run-card";
import { FlowAgentCardButton } from "./flow-agent-steps-card";
import { flowAgentUndoGroup, useFlowAgentChat } from "./use-flow-agent-chat";
import { nodeFlowWheelGuard } from "./wheel-guard";

const STARTERS = [
  {
    key: "foodAd",
    cover: CHAT_MODE_CONTENT["generate-video"].starterCovers.productCamera,
    className: "col-span-2 aspect-[16/9]",
  },
  {
    key: "characterScenes",
    cover: CHAT_MODE_CONTENT["generate-video"].starterCovers.cinematicScene,
    className: undefined,
  },
  {
    key: "productReel",
    cover: CHAT_MODE_CONTENT["generate-image"].starterCovers.productVisual,
    className: undefined,
  },
] as const;

export interface NodeFlowAgentDrawerProps {
  projectId: string;
  ownerId: string;
  nodeCount: number;
  editor: Pick<
    NodeFlowEditor,
    "commit" | "getNewNodeDraft" | "graph" | "selectedIds" | "undo" | "undoGroup" | "canUndo"
  >;
  readDocument: () => NodeFlowDocument;
  run: FlowAgentRunController;
  open: boolean;
  locked?: boolean;
  onClose: () => void;
  header?: ReactNode;
  side?: AgentPanelSide;
  onToggleSide?: () => void;
  onLocate?: (nodeId: string) => void;
}

function reportOf(message: ChatMessage): FlowAgentRunReport | undefined {
  return message.segments.find((segment) => segment.type === "flow_run");
}

function covers(report: FlowAgentRunReport | undefined, nodeIds: readonly string[] | undefined) {
  return !!report && !!nodeIds && report.nodes.every(({ nodeId }) => nodeIds.includes(nodeId));
}

export function NodeFlowAgentDrawer(props: NodeFlowAgentDrawerProps) {
  const { projectId, ownerId, editor, readDocument, run, open } = props;
  const storedSide = useAgentStore((state) => state.agentPanelSide);
  const side = props.side ?? storedSide;
  const chat = useFlowAgentChat({ projectId, ownerId, editor, readDocument, run, open, side });
  const width = useAgentPanelWidth();

  useLayoutEffect(() => {
    const { style } = document.documentElement;
    style.setProperty("--agent-dock-inset", `${open && side === "left" ? width : 0}px`);
    style.setProperty("--agent-right-dock-inset", `${open && side === "right" ? width : 0}px`);
    return () => {
      style.removeProperty("--agent-dock-inset");
      style.removeProperty("--agent-right-dock-inset");
    };
  }, [open, side, width]);

  return open ? <OpenDrawer {...props} side={side} chat={chat} /> : null;
}

function OpenDrawer({
  projectId,
  editor,
  readDocument,
  run,
  locked = false,
  onClose,
  header,
  side,
  onToggleSide,
  onLocate,
  chat,
}: NodeFlowAgentDrawerProps & {
  side: AgentPanelSide;
  chat: ReturnType<typeof useFlowAgentChat>;
}) {
  const { t } = useTranslation("nodeFlow");
  const { t: canvas } = useTranslation("canvas");
  const { messages, working, loadingHistory, error } = chat;
  const flow = readDocument();
  const toggleStoredSide = useAgentStore((state) => state.toggleAgentPanelSide);
  const scrollRequest = useAgentStore((state) => state.chatScrollRequest);
  const requestScroll = useAgentStore((state) => state.requestChatScrollToBottom);
  const setDraft = useAgentStore((state) => state.setComposerDraft);

  const requestId = run.request?.id;
  const settledRequest = useRef<string | undefined>(working ? undefined : requestId);
  if (!working) settledRequest.current = requestId;
  const requestReady = !working || run.running || settledRequest.current === requestId;
  const requestShown = !!run.request || !!run.media?.batch || !!run.serverRuns?.some(flowRunActive);

  const hasContent = messages.length > 0 || !!error || requestShown;
  const { scrollRef, contentRef, isFollowEnabled, updateFollowEnabled, jumpToBottom } =
    useChatFollow(hasContent, scrollRequest);
  useEffect(() => {
    if (!loadingHistory) requestScroll();
  }, [loadingHistory, requestScroll]);

  const submit = async (message: string) => {
    if (!message.trim() || working || locked || loadingHistory) return;
    setDraft("");
    requestScroll();
    const sent = await chat.send(message.trim());
    const store = useAgentStore.getState();
    if (!sent && store.activeProjectId === projectId && !store.composerDraft.trim())
      setDraft(message);
  };

  const locate = (nodeId: string) => {
    const panel = document.querySelector("[data-flow-agent-drawer]")?.getBoundingClientRect();
    if (panel && panel.width >= window.innerWidth) onClose();
    if (onLocate) return onLocate(nodeId);
    void editor.graph.fitView({
      nodes: [{ id: nodeId }],
      padding: flowAgentDockPadding(side, panel?.width ?? 0, window.innerWidth),
      maxZoom: 1,
      duration: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 300,
    });
  };

  const serverRuns = new Map(run.serverRuns?.map((item) => [item.id, item]));
  const reported = new Set(messages.filter(reportOf).map(({ id }) => id));
  const lastReport = messages.filter(reportOf).at(-1);
  const lastNodes = lastReport && reportOf(lastReport);
  const failedHere =
    !run.running && flowAgentRunFailed(run) && covers(lastNodes, run.request?.nodeIds);
  const mediaFailedHere =
    run.media?.batch?.phase === "failed" &&
    lastNodes?.nodes.every(({ operation }) => operation) === true;

  let request: ChatMessage | undefined;
  const requests = messages.map((message) => {
    const previous = request;
    if (message.role === "user" && !reportOf(message)) request = message;
    return previous;
  });

  const pickStarter = (prompt: string) => {
    setDraft(prompt);
    requestAnimationFrame(() => {
      const input = document.querySelector<HTMLTextAreaElement>("[data-agent-composer-input]");
      input?.focus();
      input?.setSelectionRange(prompt.length, prompt.length);
    });
  };

  const renderReport = (message: ChatMessage, report: FlowAgentRunReport) => {
    const server = serverRuns.get(message.id);
    if (server)
      return (
        <FlowAgentServerReport
          key={message.id}
          item={server}
          document={flow}
          busy={locked || working || run.waiting || run.running}
          onContinue={chat.continueRun}
          onLocate={locate}
        />
      );
    const retry = failedHere && message === lastReport && !locked && !working && !run.waiting;
    return (
      <FlowAgentReport
        key={message.id}
        document={flow}
        nodes={report.nodes}
        onLocate={locate}
        action={
          retry ? (
            <FlowAgentCardButton primary onClick={() => void run.retry()}>
              {t("flowAgent.run.retry")}
            </FlowAgentCardButton>
          ) : null
        }
      />
    );
  };

  let body: ReactNode;
  if (!hasContent && loadingHistory)
    body = (
      <output className="grid flex-1 place-items-center" aria-label={t("loading")}>
        <BerryOrbit className="size-5" />
      </output>
    );
  else if (!hasContent)
    body = (
      <AgentEmptyState
        title={t("flowAgent.emptyTitle")}
        description={t("flowAgent.emptyDescription")}
      >
        <div className="mt-5 grid grid-cols-2 gap-2.5">
          {STARTERS.map(({ key, cover, className }) => (
            <AgentStarterCard
              key={key}
              badge={t(`flowAgent.starters.${key}.badge`)}
              title={t(`flowAgent.starters.${key}.title`)}
              hint={t(`flowAgent.starters.${key}.hint`)}
              coverSrc={cover}
              className={className}
              disabled={locked}
              onClick={() => pickStarter(t(`flowAgent.starters.${key}.prompt`))}
            />
          ))}
        </div>
      </AgentEmptyState>
    );
  else
    body = (
      <div className="relative min-h-0 flex-1">
        <div
          ref={scrollRef}
          onScroll={(event) => updateFollowEnabled(isChatAtBottom(event.currentTarget))}
          className="h-full overflow-y-auto px-4 py-4"
        >
          <div ref={contentRef} aria-live="polite" className="space-y-3">
            {messages.map((message, index) => {
              const report = reportOf(message);
              if (report) return renderReport(message, report);
              const runId = message.run?.runId;
              const request = requests[index];
              const undoable =
                !working && !locked && !!runId && editor.undoGroup === flowAgentUndoGroup(runId);
              return (
                <FlowAgentMessage
                  key={message.id}
                  message={message}
                  working={working && index === messages.length - 1 && message.role === "assistant"}
                  onRetry={
                    request && !locked
                      ? () => void submit(flowAgentMessageText(request))
                      : undefined
                  }
                  onUndo={undoable ? editor.undo : undefined}
                />
              );
            })}
            {requestReady ? (
              <FlowAgentRunCard
                run={run}
                document={flow}
                disabled={locked || !!run.media?.busy}
                working={working}
                reported={reported}
                failureShown={failedHere}
                onContinue={chat.continueRun}
                onLocate={locate}
              />
            ) : null}
            {run.media && !mediaFailedHere && (!working || run.media.busy) ? (
              <FlowAgentMediaCard
                media={run.media}
                document={flow}
                disabled={locked || run.running}
                onLocate={locate}
              />
            ) : null}
            {error ? (
              <div role="alert">
                <AgentMessageErrorCard
                  error={{
                    type: "error",
                    code: "AGENT_REQUEST_FAILED",
                    message:
                      error.kind === "not-configured"
                        ? t(
                            env.VITE_SELF_HOST_MODE
                              ? "flowAgent.missingKeyCallout"
                              : "flowAgent.failed",
                          )
                        : error.message || t("flowAgent.failed"),
                  }}
                  action={
                    env.VITE_SELF_HOST_MODE && error.kind === "not-configured" ? (
                      <div className="mt-3">
                        <FlowAgentCardButton primary onClick={() => openSettingsModal("byok")}>
                          {t("flowAgent.openSettings")}
                        </FlowAgentCardButton>
                      </div>
                    ) : null
                  }
                />
              </div>
            ) : null}
          </div>
        </div>
        {isFollowEnabled ? null : <ScrollToBottomButton onClick={jumpToBottom} />}
      </div>
    );

  return (
    <AgentPanelFrame
      ref={nodeFlowWheelGuard}
      className="nodrag nopan nowheel"
      data-flow-agent-drawer="true"
      data-canvas-shortcuts="off"
      aria-label={canvas("chat.assistantName")}
      onPointerDown={(event) => event.stopPropagation()}
      header={
        header ?? (
          <span className="truncate px-2.5 text-sm font-medium leading-10 text-foreground">
            {canvas("chat.assistantName")}
          </span>
        )
      }
      side={side}
      onToggleSide={onToggleSide ?? toggleStoredSide}
      onClose={onClose}
      footer={
        <FlowAgentComposer
          run={run}
          document={flow}
          selectedIds={editor.selectedIds}
          working={working}
          disabled={locked || loadingHistory}
          onSend={(message) => void submit(message)}
          onStop={chat.stop}
        />
      }
    >
      {body}
    </AgentPanelFrame>
  );
}
