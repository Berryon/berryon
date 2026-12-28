import type { NodeFlowDocument } from "@repo/shared";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { agentMessageKeys, useAgentMessages } from "@/hooks/use-agent-messages";
import type { FlowAgentHost } from "@/lib/agent/agent-sse-events";
import { FlowAgentRequestError, sendFlowAgentMessage } from "@/lib/agent/flow-agent-client";
import { commitFlowAgentEdit, snapshotFlowAgentGraph } from "@/lib/node-flow-agent-graph";
import type { NodeFlowEditor } from "@/pages/node-flow/use-node-flow-editor";
import { useAgentStore } from "@/stores/use-agent-store";

export function flowAgentUndoGroup(runId: string) {
  return `flow-agent:${runId}`;
}

export interface FlowAgentChatError {
  kind: "not-configured" | "error";
  message: string;
}

export function useFlowAgentChat({
  projectId,
  ownerId,
  editor,
  readDocument,
  open,
}: {
  projectId: string;
  ownerId: string;
  editor: Pick<NodeFlowEditor, "commit" | "graph" | "selectedIds">;
  readDocument: () => NodeFlowDocument;
  open: boolean;
}) {
  const { t } = useTranslation("nodeFlow");
  const queryClient = useQueryClient();
  const [error, setError] = useState<FlowAgentChatError | null>(null);
  const [opened, setOpened] = useState(open);
  if (open && !opened) setOpened(true);
  const live = useRef({ editor, readDocument, t });
  live.current = { editor, readDocument, t };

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

  const host: FlowAgentHost = {
    projectId,
    execute: (action) => {
      const outcome = commitFlowAgentEdit(live.current.editor.commit, action, {
        group: flowAgentUndoGroup(action.runId),
        defaultTitle: (type) => live.current.t(`media.${type}`),
      });
      const created = outcome.success ? outcome.created : {};
      const createdIds = Object.values(created);
      if (createdIds.length > 0) {
        const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        setTimeout(() => {
          void live.current.editor.graph.fitView({
            nodes: createdIds.map((id) => ({ id })),
            padding: { top: "90px", bottom: "90px", left: "90px", right: "460px" },
            maxZoom: 1,
            duration: reduced ? 0 : 300,
          });
        }, 60);
      }
      return {
        success: outcome.success,
        ...(outcome.success ? {} : { error: outcome.error }),
        result: {
          graph: snapshotFlowAgentGraph(
            live.current.readDocument(),
            live.current.editor.selectedIds,
          ),
          created,
        },
      };
    },
  };

  const send = async (message: string): Promise<boolean> => {
    setError(null);
    try {
      const outcome = await sendFlowAgentMessage({
        userId: ownerId,
        message,
        graph: snapshotFlowAgentGraph(readDocument(), editor.selectedIds),
        host,
      });
      if (outcome === "duplicate")
        await queryClient.invalidateQueries({ queryKey: agentMessageKeys.detail(projectId) });
      return true;
    } catch (caught) {
      if (caught instanceof DOMException && caught.name === "AbortError") return false;
      const status = caught instanceof FlowAgentRequestError ? caught.status : 0;
      setError({
        kind: status === 503 ? "not-configured" : "error",
        message: caught instanceof FlowAgentRequestError && status > 0 ? caught.message : "",
      });
      return false;
    }
  };

  return {
    messages: owned ? messages : [],
    working: owned && working,
    loadingHistory: history.isPending && opened,
    error,
    send,
    stop: () => useAgentStore.getState().interrupt(),
  };
}
