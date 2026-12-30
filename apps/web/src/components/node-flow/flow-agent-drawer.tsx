import {
  type FlowAgentRunReport,
  flowNodeToken,
  flowRunActive,
  type NodeFlowDocument,
} from "@repo/shared";
import { Fragment, type ReactNode, useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import {
  AgentEmptyState,
  AgentStarterCard,
  ScrollToBottomButton,
} from "@/components/canvas/agent-chat-parts";
import { AgentMessageErrorCard } from "@/components/canvas/agent-message-error-card";
import { AgentPanelFrame } from "@/components/canvas/agent-panel-frame";
import { CHAT_MODE_CONTENT } from "@/components/canvas/chat-mode-content";
import { useChatFollow } from "@/components/canvas/use-chat-follow";
import { BerryOrbit } from "@/components/common/berryon-loader";
import { getApiKeyNeed } from "@/lib/api-keys";
import { flowAgentFocus } from "@/lib/flow-agent-steps";
import { flowAgentSuggestions } from "@/lib/flow-agent-suggestions";
import { getNodeFlowNodeSize } from "@/lib/node-flow";
import { selectNodeFlowNodes } from "@/pages/node-flow/node-flow-selection";
import type { FilmRecord, FlowAgentFilmController } from "@/pages/node-flow/use-flow-agent-film";
import type { FlowAgentRunController } from "@/pages/node-flow/use-flow-agent-run";
import type { NodeFlowEditor } from "@/pages/node-flow/use-node-flow-editor";
import { type AgentPanelSide, type ChatMessage, useAgentStore } from "@/stores/use-agent-store";
import { FlowAgentComposer } from "./flow-agent-composer";
import { FlowAgentFilmCard } from "./flow-agent-film-card";
import {
  FlowAgentFilmChanges,
  FlowAgentFilmResult,
  matchFilmRecords,
} from "./flow-agent-film-result";
import { FlowAgentMediaCard } from "./flow-agent-media-card";
import { flowAgentDraftText } from "./flow-agent-mention";
import { FlowAgentMessage, flowAgentMessageText } from "./flow-agent-message";
import { FlowAgentReport } from "./flow-agent-report";
import { FlowAgentRunCard, FlowAgentServerReport, flowAgentRunFailed } from "./flow-agent-run-card";
import { FlowAgentCardButton } from "./flow-agent-steps-card";
import { flowAgentUndoGroup, useFlowAgentChat } from "./use-flow-agent-chat";
import { type FlowAgentDraft, useFlowAgentQueue } from "./use-flow-agent-queue";
import { useFlowAgentUploads } from "./use-flow-agent-uploads";
import { nodeFlowWheelGuard } from "./wheel-guard";

const MAX_MESSAGE_LENGTH = 10_000;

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
    | "commit"
    | "getNewNodeDraft"
    | "graph"
    | "selectedIds"
    | "undo"
    | "undoGroup"
    | "canUndo"
    | "addNode"
    | "nodes"
    | "selectedEdges"
    | "onNodesChange"
    | "onEdgesChange"
  >;
  readDocument: () => NodeFlowDocument;
  run: FlowAgentRunController;
  filmAudio?: FlowAgentFilmController;
  onPlayFilm?: () => void;
  open: boolean;
  locked?: boolean;
  onClose: () => void;
  header?: ReactNode;
  intro?: ReactNode;
  summarizedIds?: string[];
  side?: AgentPanelSide;
  onToggleSide?: () => void;
  film?: { selectedShotId?: string; onLocate?: (shotId: string) => void };
}

function reportOf(message: ChatMessage): FlowAgentRunReport | undefined {
  return message.segments.find((segment) => segment.type === "flow_run");
}

function covers(report: FlowAgentRunReport | undefined, nodeIds: readonly string[] | undefined) {
  return !!report && !!nodeIds && report.nodes.every(({ nodeId }) => nodeIds.includes(nodeId));
}

export function NodeFlowAgentDrawer(props: NodeFlowAgentDrawerProps) {
  const { projectId, ownerId, editor, readDocument, run, film, filmAudio, open } = props;
  const storedSide = useAgentStore((state) => state.agentPanelSide);
  const side = props.side ?? storedSide;
  const chat = useFlowAgentChat({
    projectId,
    ownerId,
    editor,
    readDocument,
    run,
    film: filmAudio,
    inFilm: !!film,
    selectedShotId: film?.selectedShotId,
    open,
  });
  const { t } = useTranslation(["canvas", "nodeFlow"]);
  const uploads = useFlowAgentUploads({
    scope: props.locked ? null : `${ownerId}:${projectId}`,
    addNode: editor.addNode,
  });
  const sendDraft = ({ document: draft, withoutSelection }: FlowAgentDraft) => {
    const message = flowAgentDraftText(draft, flowNodeToken);
    if (message.length > MAX_MESSAGE_LENGTH) {
      toast.error(t("nodeFlow:flowAgent.tooLong"));
      return false;
    }
    useAgentStore.getState().requestChatScrollToBottom();
    return chat.send(message, { withoutSelection });
  };
  const mediaPhase = run.media?.batch?.phase;
  const queue = useFlowAgentQueue({
    scope: projectId,
    working: chat.working,
    lastStatus: chat.messages.at(-1)?.run?.status,
    automatic: chat.automatic,
    approvalWaiting:
      (!!run.request && !run.running && !flowAgentRunFailed(run)) ||
      (!!filmAudio?.proposal && !filmAudio.starting) ||
      mediaPhase === "pending" ||
      mediaPhase === "changed" ||
      mediaPhase === "checking",
    send: async (draft) => sendDraft(draft),
  });
  const submit = (draft: FlowAgentDraft) => {
    if (!chat.working) return sendDraft(draft);
    if (queue.enqueue(draft)) return true;
    toast.info(t("canvas:chat.append.full"));
    return false;
  };

  return open ? (
    <OpenDrawer
      {...props}
      side={side}
      chat={chat}
      uploads={uploads}
      queue={queue}
      onSend={submit}
    />
  ) : null;
}

function OpenDrawer({
  projectId,
  editor,
  readDocument,
  run,
  filmAudio,
  onPlayFilm,
  locked = false,
  onClose,
  header,
  intro,
  summarizedIds,
  side,
  onToggleSide,
  film,
  chat,
  uploads,
  queue,
  onSend,
}: NodeFlowAgentDrawerProps & {
  side: AgentPanelSide;
  chat: ReturnType<typeof useFlowAgentChat>;
  uploads: ReturnType<typeof useFlowAgentUploads>;
  queue: ReturnType<typeof useFlowAgentQueue>;
  onSend: (draft: FlowAgentDraft) => boolean | Promise<boolean>;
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
  const requestShown =
    !!run.request ||
    !!run.media?.batch ||
    !!filmAudio?.proposal ||
    !!filmAudio?.busy ||
    !!run.serverRuns?.some(flowRunActive);
  const filmId = filmAudio?.proposal?.id;
  const settledFilm = useRef<string | undefined>(working ? undefined : filmId);
  if (!working) settledFilm.current = filmId;
  const filmReady = !working || settledFilm.current === filmId;

  const hasContent = !!intro || messages.length > 0 || !!error || requestShown;
  const { scrollRef, contentRef, isFollowEnabled, followScroll, jumpToBottom } = useChatFollow(
    hasContent,
    scrollRequest,
  );
  useEffect(() => {
    if (!loadingHistory) requestScroll();
  }, [loadingHistory, requestScroll]);

  const locate = (nodeId: string) => {
    if (film) {
      const shot = flow.timeline?.shots.find(
        (item) => item.nodeId === nodeId || item.voiceoverNodeId === nodeId,
      );
      if (shot) film.onLocate?.(shot.nodeId);
      return;
    }
    const node = flow.nodes.find((item) => item.id === nodeId);
    const area = document.querySelector(".react-flow")?.getBoundingClientRect();
    const panel = document.querySelector("[data-flow-agent-drawer]");
    if (!node || !area || !panel) return;
    selectNodeFlowNodes(editor, [nodeId]);
    const width = panel.getBoundingClientRect().width;
    if (width >= window.innerWidth) onClose();
    const target = flowAgentFocus(
      { ...node.position, ...getNodeFlowNodeSize(node) },
      { width: area.width, height: area.height, zoom: editor.graph.getZoom() },
      {
        left: 0,
        right: 0,
        top: 64,
        bottom: 72,
      },
    );
    void editor.graph.setCenter(target.x, target.y, {
      zoom: target.zoom,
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

  const filmReports = messages.flatMap((message) => {
    const report = serverRuns.has(message.id) ? undefined : reportOf(message);
    return report ? [{ id: message.id, report }] : [];
  });
  const filmResults = filmAudio
    ? matchFilmRecords(filmReports, filmAudio.records, flow, filmAudio.renewed)
    : new Map<string, FilmRecord>();
  const looseResults = filmAudio?.records.filter(
    (record) => !record.quiet && ![...filmResults.values()].includes(record),
  );
  const latestFilm = looseResults?.at(-1) ?? [...filmResults.values()].at(-1);
  const filmBusy = !!filmAudio?.busy;
  const summarizedAudio =
    intro && filmAudio?.activeRun && summarizedIds?.includes(filmAudio.activeRun.id);
  const renderFilm = (record: FilmRecord, key: string) =>
    filmAudio && !(intro && summarizedIds?.includes(record.id)) ? (
      <FlowAgentFilmResult
        key={key}
        record={record}
        film={filmAudio}
        document={flow}
        latest={record === latestFilm && !filmAudio.proposal && !filmBusy}
        disabled={locked || working || filmBusy || run.running || !!run.media?.busy}
        onPlay={onPlayFilm}
        onSuggest={pickStarter}
        onAsk={(prompt) => void chat.send(prompt, { withoutSelection: true })}
      />
    ) : null;

  const hasFilmResult = (runId: string) =>
    !!filmAudio?.records.some(
      ({ key, undone }) => !undone && key.startsWith(`${flowAgentUndoGroup(runId)}:`),
    );

  let request: ChatMessage | undefined;
  const requests = messages.map((message) => {
    const previous = request;
    if (message.role === "user" && !reportOf(message)) request = message;
    return previous;
  });

  const pickStarter = (prompt: string) => {
    setDraft(prompt);
    requestAnimationFrame(() => {
      document.querySelector<HTMLElement>("[data-agent-composer-input]")?.focus();
    });
  };

  const renderReport = (message: ChatMessage, report: FlowAgentRunReport) => {
    if (intro && summarizedIds?.includes(message.id)) return null;
    const result = filmResults.get(message.id);
    if (result) return renderFilm(result, message.id);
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
  else if (!hasContent && flow.nodes.length > 0)
    body = (
      <AgentEmptyState title={t("flowAgent.continueTitle")}>
        <ul className="mt-4 space-y-2">
          {flowAgentSuggestions(flow, !!film).map(({ key, node }) => {
            const title =
              node?.title || (node ? t(`media.${node.type === "video" ? "video" : "image"}`) : "");
            return (
              <li key={key}>
                <button
                  type="button"
                  disabled={locked}
                  onClick={() =>
                    pickStarter(
                      t(`flowAgent.suggestions.${key}`, {
                        node: node ? flowNodeToken(node.id, title) : "",
                      }),
                    )
                  }
                  className="w-full rounded-xl border border-border/75 bg-card/60 px-3.5 py-2.5 text-left text-[13px] leading-5 text-foreground transition-colors wrap-anywhere hover:border-border hover:bg-accent focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
                >
                  {t(`flowAgent.suggestions.${key}`, { node: `“${title}”` })}
                </button>
              </li>
            );
          })}
        </ul>
      </AgentEmptyState>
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
          onScroll={(event) => followScroll(event.currentTarget)}
          className="h-full overflow-y-auto px-4 py-4"
        >
          <div ref={contentRef} aria-live="polite" className="space-y-3">
            {intro}
            {messages.map((message, index) => {
              const report = reportOf(message);
              if (report) return renderReport(message, report);
              const runId = message.run?.runId;
              const request = requests[index];
              const undoable =
                !working && !locked && !!runId && editor.undoGroup === flowAgentUndoGroup(runId);
              const filmEdit =
                message.role === "assistant"
                  ? chat.filmEdits.find((edit) => edit.runId === runId && !hasFilmResult(runId))
                  : undefined;
              const bubble = (
                <FlowAgentMessage
                  key={message.id}
                  message={message}
                  document={message.role === "user" ? flow : undefined}
                  onLocate={locate}
                  working={working && index === messages.length - 1 && message.role === "assistant"}
                  onRetry={
                    request && !locked
                      ? () => void chat.send(flowAgentMessageText(request))
                      : undefined
                  }
                  onUndo={undoable && !filmEdit?.changes.length ? editor.undo : undefined}
                />
              );
              if (!filmEdit) return bubble;
              return (
                <Fragment key={message.id}>
                  {bubble}
                  <FlowAgentFilmChanges
                    edit={filmEdit}
                    onUndo={
                      undoable
                        ? () => {
                            editor.undo();
                            chat.forgetFilmEdit(filmEdit.runId);
                          }
                        : undefined
                    }
                  />
                </Fragment>
              );
            })}
            {looseResults?.map((record) => renderFilm(record, record.id))}
            {requestReady ? (
              <FlowAgentRunCard
                run={run}
                document={flow}
                disabled={locked || !!run.media?.busy || filmBusy}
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
                disabled={locked || run.running || filmBusy}
                onLocate={locate}
              />
            ) : null}
            {filmAudio && !summarizedAudio ? (
              <FlowAgentFilmCard
                film={filmAudio}
                document={flow}
                disabled={locked || working || run.running || !!run.media?.busy}
                ready={filmReady}
              />
            ) : null}
            {error ? (
              <div role="alert">
                <AgentMessageErrorCard
                  error={{
                    type: "error",
                    code: getApiKeyNeed(error.code) ? error.code : "AGENT_REQUEST_FAILED",
                    message: (error.kind === "error" && error.message) || t("flowAgent.failed"),
                  }}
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
          run={filmAudio?.held ? { ...run, held: true } : run}
          document={flow}
          selectedIds={film ? [film.selectedShotId ?? ""] : editor.selectedIds}
          inFilm={!!film}
          working={working}
          disabled={locked || loadingHistory}
          projectId={projectId}
          uploads={uploads}
          queue={queue.controller}
          queueNote={queue.waitingForApproval ? t("flowAgent.queueWaiting") : undefined}
          onSend={onSend}
          onStop={chat.stop}
        />
      }
    >
      {body}
    </AgentPanelFrame>
  );
}
