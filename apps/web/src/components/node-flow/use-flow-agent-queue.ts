import { useEffect, useState } from "react";
import type { AgentQueueDockController } from "@/components/canvas/agent-append-queue-dock";
import {
  hasComposerContent,
  type SerializedComposerDocument,
} from "@/components/canvas/chat-composer-document";
import type { AgentAppendPauseReason, AgentAppendQueueItem } from "@/stores/agent-append-queue";
import type { MessageRunState } from "@/stores/agent-store-types";

const MAX_QUEUED = 3;

export interface FlowAgentDraft {
  document: SerializedComposerDocument;
  withoutSelection: boolean;
}

type Item = AgentAppendQueueItem & { withoutSelection: boolean };

function pauseAfter(status: MessageRunState["status"] | undefined): AgentAppendPauseReason | null {
  if (status === undefined || status === "completed") return null;
  if (status === "cancelled") return "stopped";
  if (status === "blocked" || status === "limit_reached") return status;
  return "failed";
}

export function useFlowAgentQueue({
  scope,
  working,
  lastStatus,
  automatic,
  approvalWaiting,
  send,
}: {
  scope: string;
  working: boolean;
  lastStatus: MessageRunState["status"] | undefined;
  automatic: boolean;
  approvalWaiting: boolean;
  send: (draft: FlowAgentDraft) => Promise<boolean>;
}) {
  const [state, setState] = useState({ scope, items: [] as Item[] });
  const [pauseReason, setPauseReason] = useState<AgentAppendPauseReason | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [isDispatching, setDispatching] = useState(false);
  const [released, setReleased] = useState(false);
  const [wasWorking, setWasWorking] = useState(working);
  if (state.scope !== scope) {
    setState({ scope, items: [] });
    setPauseReason(null);
    setReleased(false);
  }
  if (wasWorking !== working) {
    setWasWorking(working);
    if (!working && state.items.length > 0) setPauseReason(pauseAfter(lastStatus));
  }
  const items = state.scope === scope ? state.items : [];
  const update = (change: (items: Item[]) => Item[]) =>
    setState((current) =>
      current.scope === scope ? { scope, items: change(current.items) } : current,
    );
  const held = approvalWaiting && !released;

  useEffect(() => {
    const [next] = items;
    if (!next || working || wasWorking || automatic || held || pauseReason || editing) return;
    if (isDispatching) return;
    setDispatching(true);
    setReleased(false);
    update((current) => current.filter((item) => item.id !== next.id));
    void send({ document: next.snapshot.document, withoutSelection: next.withoutSelection }).then(
      (sent) => {
        if (!sent) {
          update((current) => [next, ...current]);
          setPauseReason("failed");
        }
        setDispatching(false);
      },
    );
  });

  const controller: AgentQueueDockController = {
    items,
    pauseReason,
    isDispatching: false,
    canSteer: false,
    setEditingItem: setEditing,
    pendingSteers: [],
    pendingSubmission: null,
    editItem: (id, document) => {
      if (!hasComposerContent(document.content)) return false;
      update((current) =>
        current.map((item) =>
          item.id === id ? { ...item, snapshot: { ...item.snapshot, document } } : item,
        ),
      );
      return true;
    },
    deleteItem: (id) => {
      update((current) => current.filter((item) => item.id !== id));
    },
    steerItem: async () => undefined,
    reconcile: async () => undefined,
    requeueSteer: () => false,
    resume: async () => {
      setPauseReason(null);
      setReleased(true);
    },
  };

  return {
    controller,
    waitingForApproval: held && !working && items.length > 0,
    enqueue: ({ document, withoutSelection }: FlowAgentDraft) => {
      if (items.length >= MAX_QUEUED) return false;
      const id = crypto.randomUUID();
      update((current) => [
        ...current,
        {
          id,
          clientSubmissionId: id,
          snapshot: { document, moodboardId: null },
          createdAt: new Date().toISOString(),
          status: "queued",
          withoutSelection,
        },
      ]);
      return true;
    },
  };
}
