import {
  type EditFilmAction,
  type FlowAgentFilm,
  type FlowAgentRunReport,
  flowRunCanContinue,
  type NodeFlowDocument,
} from "@repo/shared";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { env } from "@/env";
import { agentMessageKeys, useAgentMessages } from "@/hooks/use-agent-messages";
import type { FlowAgentHost } from "@/lib/agent/agent-sse-events";
import { FlowAgentRequestError, sendFlowAgentMessage } from "@/lib/agent/flow-agent-client";
import { getApiKeyNeed } from "@/lib/api-keys";
import { applyFlowFilmEdit, snapshotFlowFilm } from "@/lib/flow-agent-film";
import { type FilmChange, filmChanges, filmSeconds } from "@/lib/flow-agent-film-summary";
import {
  commitFlowAgentEdit,
  flowAgentUndoGroup,
  snapshotFlowAgentGraph,
} from "@/lib/node-flow-agent-graph";
import type { FlowAgentFilmController } from "@/pages/node-flow/use-flow-agent-film";
import type { FlowAgentRunController } from "@/pages/node-flow/use-flow-agent-run";
import type { NodeFlowEditor } from "@/pages/node-flow/use-node-flow-editor";
import { useAgentStore } from "@/stores/use-agent-store";
import { NODE_FLOW_FIT_PADDING } from "./chrome-insets";

const MAX_AUTOMATIC_TURNS = 6;

export { flowAgentUndoGroup };

export interface FilmEditRecord {
  runId: string;
  before: FlowAgentFilm | undefined;
  changes: FilmChange[];
  titles: Record<string, string>;
  from: number;
  to: number;
}

export interface FlowAgentChatError {
  kind: "not-configured" | "error";
  code?: string;
  message: string;
}

export function useFlowAgentChat({
  projectId,
  ownerId,
  editor,
  readDocument,
  run,
  film,
  selectedShotId,
  inFilm = false,
  open,
}: {
  projectId: string;
  ownerId: string;
  editor: Pick<NodeFlowEditor, "commit" | "graph" | "selectedIds" | "getNewNodeDraft">;
  readDocument: () => NodeFlowDocument;
  run: Pick<FlowAgentRunController, "submit" | "report" | "takeReport" | "awaitingNodeIds"> &
    Partial<
      Pick<
        FlowAgentRunController,
        | "serverRuns"
        | "startedHere"
        | "waiting"
        | "refresh"
        | "media"
        | "running"
        | "finished"
        | "takeFinished"
      >
    >;
  film?: Pick<
    FlowAgentFilmController,
    "submit" | "busy" | "continuable" | "startedHere" | "records"
  >;
  selectedShotId?: string;
  inFilm?: boolean;
  open: boolean;
}) {
  const { t } = useTranslation("nodeFlow");
  const queryClient = useQueryClient();
  const [error, setError] = useState<FlowAgentChatError | null>(null);
  const [opened, setOpened] = useState(open);
  if (open && !opened) setOpened(true);
  const [filmEdits, setFilmEdits] = useState<FilmEditRecord[]>([]);
  const live = useRef({ editor, readDocument, run, film, selectedShotId, inFilm, t });
  live.current = { editor, readDocument, run, film, selectedShotId, inFilm, t };
  const automaticTurns = useRef(0);
  const withoutSelection = useRef(false);
  const [continuing, setContinuing] = useState(false);
  const selection = () =>
    withoutSelection.current || live.current.inFilm ? [] : live.current.editor.selectedIds;
  const shot = () => (withoutSelection.current ? undefined : live.current.selectedShotId);
  const agentRuns = [...(run.serverRuns ?? []), ...(film?.continuable ?? [])];

  const owned = useAgentStore(
    (state) => state.activeProjectId === projectId && state.activeUserId === ownerId,
  );
  const messages = useAgentStore((state) => state.chatHistory);
  const working = useAgentStore((state) => state.isWorking);

  useEffect(() => {
    useAgentStore.getState().setActiveProject(projectId, ownerId);
    return () => {
      const store = useAgentStore.getState();
      if (store.activeProjectId === projectId) store.interrupt();
    };
  }, [projectId, ownerId]);

  const history = useAgentMessages(opened ? projectId : undefined, ownerId);
  useEffect(() => {
    if (owned && history.data)
      useAgentStore.getState().hydrateMessages(projectId, history.data.messages, ownerId);
  }, [history.data, owned, ownerId, projectId]);

  const finished = [
    ...agentRuns
      .filter((r) => r.status !== "active" && r.status !== "stopping")
      .map((r) => `${r.id}:${r.agent?.continued}`),
    ...(film?.records.map(({ id }) => id) ?? []),
  ].join(",");
  useEffect(() => {
    if (open && finished && !working)
      void queryClient.invalidateQueries({ queryKey: agentMessageKeys.detail(projectId) });
  }, [finished, open, working, queryClient, projectId]);

  const editFilm = (action: EditFilmAction) => {
    let outcome: ReturnType<typeof applyFlowFilmEdit> = {
      error: "The canvas is read-only right now. Nothing changed.",
    };
    const { editor, readDocument } = live.current;
    const before = readDocument();
    const committed = editor.commit((document) => {
      outcome = applyFlowFilmEdit(document, action.edit, action.expectedRevision);
      return "error" in outcome ? document : outcome.document;
    }, flowAgentUndoGroup(action.runId));
    if ("error" in outcome) return outcome.error;
    if (!committed) return "The canvas rejected the edit. Nothing changed.";
    const document = readDocument();
    const after = snapshotFlowFilm(document);
    if (after)
      setFilmEdits((current) => {
        const earlier = current.find(({ runId }) => runId === action.runId);
        const first = earlier ? earlier.before : snapshotFlowFilm(before);
        return [
          ...current.filter((item) => item !== earlier),
          {
            runId: action.runId,
            before: first,
            changes: filmChanges(first, after),
            titles: Object.fromEntries(
              [...before.nodes, ...document.nodes].map(({ id, title }) => [id, title]),
            ),
            from: filmSeconds(first),
            to: filmSeconds(after),
          },
        ];
      });
    return null;
  };

  const host: FlowAgentHost = {
    projectId,
    execute: async (action, isActive) => {
      const graph = () =>
        snapshotFlowAgentGraph(live.current.readDocument(), selection(), undefined, shot());
      if (action._type === "edit_film") {
        const error = editFilm(action);
        return {
          success: !error,
          ...(error && { error }),
          result: { graph: graph(), created: {} },
        };
      }
      if (action._type === "request_film_audio") {
        const outcome = live.current.film?.submit(action) ?? {
          error: "Voice and music are unavailable.",
        };
        return "error" in outcome
          ? { success: false, error: outcome.error, result: { graph: graph(), created: {} } }
          : { success: true, result: { graph: graph(), created: {}, run: outcome.receipt } };
      }
      if (action._type === "request_flow_run" || action._type === "request_flow_media") {
        const { run } = live.current;
        const outcome =
          run.running || run.media?.busy || live.current.film?.busy
            ? { error: "An earlier request is still running." }
            : action._type === "request_flow_run"
              ? run.submit(action)
              : ((await run.media?.submit(action, isActive)) ?? {
                  error: "Media edits are unavailable.",
                });
        return "error" in outcome
          ? { success: false, error: outcome.error, result: { graph: graph(), created: {} } }
          : { success: true, result: { graph: graph(), created: {}, run: outcome.receipt } };
      }
      const outcome = commitFlowAgentEdit(live.current.editor.commit, action, {
        group: flowAgentUndoGroup(action.runId),
        newDraft: live.current.editor.getNewNodeDraft,
        defaultTitle: (type) => live.current.t(`media.${type}`),
      });
      const created = outcome.success ? outcome.created : {};
      const createdIds = Object.values(created);
      if (createdIds.length > 0) {
        const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        setTimeout(() => {
          void live.current.editor.graph.fitView({
            nodes: createdIds.map((id) => ({ id })),
            padding: NODE_FLOW_FIT_PADDING,
            maxZoom: 1,
            duration: reduced ? 0 : 300,
          });
        }, 60);
      }
      return {
        success: outcome.success,
        ...(outcome.success ? {} : { error: outcome.error }),
        result: { graph: graph(), created },
      };
    },
  };

  const deliver = async (
    message: string | FlowAgentRunReport | { continueRunId: string },
  ): Promise<boolean> => {
    setError(null);
    try {
      const outcome = await sendFlowAgentMessage({
        userId: ownerId,
        message,
        graph: snapshotFlowAgentGraph(
          readDocument(),
          selection(),
          new Set([...run.awaitingNodeIds(), ...(run.media?.awaitingNodeIds ?? [])]),
          shot(),
        ),
        host,
      });
      const saved = queryClient.invalidateQueries({ queryKey: agentMessageKeys.detail(projectId) });
      if (outcome === "duplicate") await saved;
      return true;
    } catch (caught) {
      if (caught instanceof DOMException && caught.name === "AbortError") return false;
      const status = caught instanceof FlowAgentRequestError ? caught.status : 0;
      const code = caught instanceof FlowAgentRequestError ? caught.code : undefined;
      const missingKey =
        getApiKeyNeed(code) === "chat" || (!env.VITE_SELF_HOST_MODE && status === 503);
      setError({
        kind: missingKey ? "not-configured" : "error",
        code,
        message: caught instanceof FlowAgentRequestError && status > 0 ? caught.message : "",
      });
      return false;
    }
  };

  const deliverReport = useRef(deliver);
  deliverReport.current = deliver;
  const { report, takeReport } = run;
  useEffect(() => {
    if (!report || !owned || working) return;
    takeReport();
    if (automaticTurns.current >= MAX_AUTOMATIC_TURNS) return;
    automaticTurns.current += 1;
    withoutSelection.current = false;
    void deliverReport.current(report);
  }, [owned, report, takeReport, working]);

  const { finished: result, takeFinished } = run;
  useEffect(() => {
    if (!result || !owned || !takeFinished) return;
    takeFinished();
    useAgentStore.getState().addMessageSegments("user", [result]);
  }, [owned, result, takeFinished]);

  const continueRun = async (continueRunId: string) => {
    if (!owned || useAgentStore.getState().isWorking) return;
    withoutSelection.current = false;
    setContinuing(true);
    const { data } = await history.refetch();
    setContinuing(false);
    const store = useAgentStore.getState();
    if (store.isWorking || store.activeProjectId !== projectId) return;
    if (data) store.hydrateMessages(projectId, data.messages, ownerId);
    await deliver({ continueRunId });
    await run.refresh?.();
  };
  const continueHere = useRef(continueRun);
  continueHere.current = continueRun;
  const continued = useRef(new Set<string>());
  const next = run.waiting
    ? undefined
    : agentRuns.find(
        ({ id, groupId, agent, status }) =>
          (run.startedHere?.(groupId) || film?.startedHere(groupId)) &&
          !agent?.continued &&
          !continued.current.has(id) &&
          flowRunCanContinue(status, agent?.followUp),
      )?.id;
  useEffect(() => {
    if (!next || !owned || working || automaticTurns.current >= MAX_AUTOMATIC_TURNS) return;
    continued.current.add(next);
    automaticTurns.current += 1;
    void continueHere.current(next);
  }, [next, owned, working]);

  return {
    messages: owned ? messages : [],
    working: owned && working,
    loadingHistory: history.isPending && opened,
    error,
    filmEdits,
    forgetFilmEdit: (runId: string) =>
      setFilmEdits((current) => current.filter((item) => item.runId !== runId)),
    continueRun,
    automatic:
      continuing ||
      !!report ||
      (!!next && !continued.current.has(next) && automaticTurns.current < MAX_AUTOMATIC_TURNS),
    send: (message: string, options: { withoutSelection?: boolean } = {}) => {
      automaticTurns.current = 0;
      withoutSelection.current = options.withoutSelection ?? false;
      return deliver(message);
    },
    stop: () => useAgentStore.getState().interrupt(),
  };
}
