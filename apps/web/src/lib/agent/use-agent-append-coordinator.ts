import {
  type AgentSteerInput,
  agentSteerListResponseSchema,
  agentSteerResponseSchema,
} from "@repo/shared";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Editor } from "tldraw";
import {
  hasComposerPins,
  type SerializedComposerDocument,
} from "@/components/canvas/chat-composer-document";
import { env } from "@/env";
import { getCurrentUserId } from "@/lib/auth-client";
import { promptFirstPurchase } from "@/lib/first-purchase";
import {
  discardPendingGenerationDraft,
  readPendingGenerationDraft,
} from "@/lib/pending-generation-draft-storage";
import { fetchWithRequestIntegrity } from "@/lib/request-integrity";
import {
  type AgentAppendOwner,
  type AgentAppendPauseReason,
  type AgentAppendQueueItem,
  type AgentAppendSnapshot,
  type AgentAppendSteer,
  appendSnapshotFingerprint,
  createAppendItem,
  editAppendItem,
  enqueueAppendSnapshot,
  hydrateAppendQueue,
  normalizeAppendSnapshot,
  sameAppendOwner,
  updateAppendQueue,
  useAgentAppendQueue,
} from "@/stores/agent-append-queue";
import { getUnsettledAgentQuestion, useAgentStore } from "@/stores/use-agent-store";
import { useAIStore } from "@/stores/use-ai-store";
import { sendAgentMessageDetailed, toOptimisticMessageSegments } from "./agent-client";
import { buildCanvasContextWithSavedImages } from "./serialize-shapes";

export type { AgentAppendSnapshot } from "@/stores/agent-append-queue";

async function steerPost(path: "submit" | "list", body: object) {
  const response = await fetchWithRequestIntegrity(`${env.VITE_API_URL}/api/agent/steer/${path}`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const json = await response.json();
  if (!response.ok || !json.success) throw new Error(json.error?.message || "Agent request failed");
  return json.data;
}

async function submitSteeringInput(
  owner: AgentAppendOwner,
  item: AgentAppendSteer,
  editor: Editor,
) {
  const canvasContext = await buildCanvasContextWithSavedImages(editor);
  if (getCurrentUserId() !== owner.userId || useAIStore.getState().projectId !== owner.projectId) {
    throw new Error("Agent steering scope changed");
  }
  return agentSteerResponseSchema.parse(
    await steerPost("submit", {
      projectId: owner.projectId,
      runId: item.runId,
      clientSubmissionId: item.clientSubmissionId,
      content: item.snapshot.document.content,
      canvasContext,
      generationOverrides: item.snapshot.generationOverrides,
      ...(item.snapshot.document.skill?.version
        ? { selectedSkillVersion: item.snapshot.document.skill.version }
        : {}),
      ...(item.snapshot.moodboardId ? { moodboardId: item.snapshot.moodboardId } : {}),
    }),
  );
}

export function useAgentAppendCoordinator(options: {
  userId: string | null;
  projectId: string | null;
  editor: Editor | null;
  enabled: boolean;
}) {
  const state = useAgentAppendQueue();
  const isWorking = useAgentStore((current) => current.isWorking);
  const activeRunId = useAgentStore((current) => current.activeRunId);
  const activeRequestId = useAgentStore((current) => current.activeRequestId);
  const [isDispatching, setIsDispatching] = useState(false);
  const latest = useRef(options);
  latest.current = options;
  const mounted = useRef(true);
  const running = useRef(false);
  const steering = useRef(false);
  const editingItem = useRef<string | null>(null);
  const autoDrainReady = useRef(false);
  const owner = useMemo(
    () =>
      options.userId && options.projectId
        ? { userId: options.userId, projectId: options.projectId }
        : null,
    [options.userId, options.projectId],
  );
  const currentOwner = useCallback(
    (expected: AgentAppendOwner) =>
      mounted.current &&
      latest.current.enabled &&
      latest.current.userId === expected.userId &&
      latest.current.projectId === expected.projectId &&
      getCurrentUserId() === expected.userId &&
      useAIStore.getState().projectId === expected.projectId &&
      useAgentAppendQueue.getState().owner === expected,
    [],
  );
  const pause = useCallback((expected: AgentAppendOwner, reason: AgentAppendPauseReason) => {
    autoDrainReady.current = false;
    return updateAppendQueue(expected, (current) => ({
      ...current,
      pauseReason: current.pauseReason ?? reason,
    }));
  }, []);

  useEffect(() => {
    mounted.current = true;
    autoDrainReady.current = false;
    editingItem.current = null;
    hydrateAppendQueue(
      options.userId && options.projectId
        ? { userId: options.userId, projectId: options.projectId }
        : null,
    );
    return () => {
      mounted.current = false;
      const previous = useAgentAppendQueue.getState();
      if (previous.owner)
        updateAppendQueue(previous.owner, (current) => ({
          ...current,
          pauseReason: current.pauseReason ?? "switched",
        }));
    };
  }, [options.userId, options.projectId]);

  useEffect(() => {
    if (!options.enabled && owner) pause(owner, "switched");
  }, [options.enabled, owner, pause]);

  const reconcileInput = useCallback(
    (expected: AgentAppendOwner, runId: string, input: AgentSteerInput, terminal: boolean) => {
      if (!currentOwner(expected)) return;
      updateAppendQueue(expected, (current) => ({
        ...current,
        pendingSteers: current.pendingSteers.map((item) => {
          if (item.runId !== runId || item.clientSubmissionId !== input.clientSubmissionId)
            return item;
          // An SSE application can arrive before its HTTP acceptance response.
          const status = item.status === "applied" ? "applied" : input.status;
          return {
            ...item,
            status,
            inputId: input.id,
            ...(input.userMessageId ? { userMessageId: input.userMessageId } : {}),
            terminal: item.terminal || terminal,
          };
        }),
      }));
    },
    [currentOwner],
  );

  const reconcile = useCallback(
    async (retryMissing = false) => {
      const expected = useAgentAppendQueue.getState().owner;
      if (!expected || !currentOwner(expected)) return;
      const saved = useAgentAppendQueue.getState();
      for (const runId of new Set([
        ...saved.pendingSteers
          .filter((item) => item.status !== "applied" && !item.terminal)
          .map((item) => item.runId),
        ...(saved.activeSubmission?.runId ? [saved.activeSubmission.runId] : []),
      ])) {
        const result = agentSteerListResponseSchema.parse(
          await steerPost("list", { projectId: expected.projectId, runId }),
        );
        if (!currentOwner(expected) || result.runId !== runId) return;
        const terminal = result.status !== "running" && result.status !== "awaiting_input";
        for (const input of result.inputs) {
          reconcileInput(expected, runId, input, terminal);
          if (input.status === "applied" && input.userMessageId) {
            const snapshot = saved.pendingSteers.find(
              (item) => item.clientSubmissionId === input.clientSubmissionId,
            )?.snapshot;
            useAgentStore.getState().appendNewerMessages(expected.projectId, [
              {
                id: input.userMessageId,
                role: "user",
                content: toOptimisticMessageSegments(
                  input.content,
                  snapshot?.document.skill?.title,
                  snapshot?.document.skill?.version,
                ),
                createdAt: input.appliedAt ?? input.createdAt,
              },
            ]);
          }
        }
        if (terminal)
          updateAppendQueue(expected, (current) => ({
            ...current,
            activeSubmission:
              current.activeSubmission?.runId === runId ? null : current.activeSubmission,
          }));
        updateAppendQueue(expected, (current) => ({
          ...current,
          pendingSteers: current.pendingSteers.map((item) =>
            item.runId === runId
              ? {
                  ...item,
                  terminal: item.terminal || terminal,
                  requeueable:
                    item.requeueable ||
                    (terminal &&
                      !result.inputs.some(
                        (input) => input.clientSubmissionId === item.clientSubmissionId,
                      )),
                }
              : item,
          ),
        }));
        if (
          retryMissing &&
          result.acceptsSteering &&
          useAgentStore.getState().activeRunId === runId
        ) {
          for (const item of saved.pendingSteers.filter(
            (entry) =>
              entry.runId === runId &&
              entry.status !== "applied" &&
              !result.inputs.some((input) => input.clientSubmissionId === entry.clientSubmissionId),
          )) {
            if (await promptFirstPurchase(expected.userId)) {
              pause(expected, "gated");
              return;
            }
            if (!currentOwner(expected) || !latest.current.editor) return;
            const accepted = await submitSteeringInput(expected, item, latest.current.editor);
            reconcileInput(expected, runId, accepted.input, false);
          }
        }
      }
    },
    [currentOwner, pause, reconcileInput],
  );

  const executeItem = useCallback(
    async (expected: AgentAppendOwner, item: AgentAppendQueueItem) => {
      if (!currentOwner(expected) || !latest.current.editor) return false;
      updateAppendQueue(expected, (value) => ({
        ...value,
        items: value.items.filter((entry) => entry.id !== item.id),
        activeSubmission: { ...item, status: "sending" },
      }));
      const result = await sendAgentMessageDetailed({
        editor: latest.current.editor,
        projectId: expected.projectId,
        content: item.snapshot.document.content,
        moodboardId: item.snapshot.moodboardId,
        homeSubmission: item.snapshot.homeSubmission,
        skillTitle: item.snapshot.document.skill?.title,
        skillVersion: item.snapshot.document.skill?.version,
        clientSubmissionId: item.clientSubmissionId,
        generationOverrides: item.snapshot.generationOverrides,
        expectedUserId: expected.userId,
        onAccepted: (runId) => {
          if (
            item.snapshot.homeSubmission?.quoteToken &&
            readPendingGenerationDraft(expected.projectId)?.homeSubmission?.clientSubmissionId ===
              item.clientSubmissionId
          )
            discardPendingGenerationDraft(expected.projectId);

          if (!currentOwner(expected)) return;
          updateAppendQueue(expected, (value) => ({
            ...value,
            activeSubmission:
              value.activeSubmission?.id === item.id
                ? { ...value.activeSubmission, accepted: true, runId }
                : value.activeSubmission,
          }));
          setIsDispatching(false);
        },
      }).catch(() => ({ accepted: false, status: "interrupted" as const, runId: undefined }));
      if (!currentOwner(expected)) return false;
      if ("needsApiKey" in result && result.needsApiKey) {
        updateAppendQueue(expected, (value) => ({ ...value, activeSubmission: null }));
        return false;
      }
      if (!result.accepted) {
        updateAppendQueue(expected, (value) => ({
          ...value,
          activeSubmission: null,
          items: [{ ...item, status: "uncertain" }, ...value.items],
          pauseReason: value.pauseReason ?? "uncertain",
        }));
        return false;
      }
      if (!result.status || result.status === "interrupted" || result.status === "running") {
        pause(expected, "disconnected");
        await reconcile();
        return false;
      }
      updateAppendQueue(expected, (value) => ({ ...value, activeSubmission: null }));
      if (result.status === "awaiting_input") return false;
      if (result.status !== "completed") {
        pause(expected, result.status === "cancelled" ? "stopped" : result.status);
        await reconcile();
        return false;
      }
      if (
        useAgentAppendQueue
          .getState()
          .pendingSteers.some((entry) => entry.runId === result.runId && entry.status !== "applied")
      ) {
        await reconcile();
        if (
          useAgentAppendQueue
            .getState()
            .pendingSteers.some(
              (entry) => entry.runId === result.runId && entry.status !== "applied",
            )
        ) {
          pause(expected, "uncertain");
          return false;
        }
      }
      autoDrainReady.current = true;
      return true;
    },
    [currentOwner, pause, reconcile],
  );

  const drain = useCallback(async () => {
    const expected = useAgentAppendQueue.getState().owner;
    if (
      !expected ||
      !currentOwner(expected) ||
      running.current ||
      useAgentStore.getState().isWorking
    )
      return;
    running.current = true;
    try {
      while (currentOwner(expected)) {
        const current = useAgentAppendQueue.getState();
        if (
          current.pauseReason ||
          current.activeSubmission ||
          !current.items.length ||
          useAgentStore.getState().isWorking ||
          useAgentStore.getState().chatHistory.some(getUnsettledAgentQuestion)
        )
          break;
        const item = current.items[0];
        if (editingItem.current === item.id) break;
        setIsDispatching(true);
        if (await promptFirstPurchase(expected.userId)) {
          pause(expected, "gated");
          break;
        }
        if (!currentOwner(expected) || useAgentAppendQueue.getState().pauseReason) break;
        const currentHead = useAgentAppendQueue.getState().items[0];
        if (
          currentHead?.id !== item.id ||
          currentHead.clientSubmissionId !== item.clientSubmissionId
        )
          continue;
        if (!(await executeItem(expected, item))) break;
        // Only this request's explicit completed result advances FIFO.
      }
    } catch {
      pause(expected, "failed");
    } finally {
      running.current = false;
      if (mounted.current) setIsDispatching(false);
    }
  }, [currentOwner, executeItem, pause]);

  const deliverSteer = useCallback(
    async (expected: AgentAppendOwner, item: AgentAppendSteer) => {
      const uncertain = () => {
        if (currentOwner(expected))
          updateAppendQueue(expected, (current) => ({
            ...current,
            pauseReason: current.pauseReason ?? "uncertain",
            pendingSteers: current.pendingSteers.map((entry) =>
              entry.id === item.id && entry.status === "sending"
                ? { ...entry, status: "uncertain" }
                : entry,
            ),
          }));
        return false;
      };
      if (!currentOwner(expected) || !latest.current.editor) return uncertain();
      const agent = useAgentStore.getState();
      if (
        !agent.isWorking ||
        agent.activeProjectId !== expected.projectId ||
        agent.activeRunId !== item.runId ||
        !agent.activeRequestId
      )
        return uncertain();
      try {
        if (await promptFirstPurchase(expected.userId)) {
          pause(expected, "gated");
          return uncertain();
        }
        if (
          !currentOwner(expected) ||
          !latest.current.editor ||
          useAgentStore.getState().activeRunId !== item.runId ||
          !useAgentStore.getState().isWorking
        )
          return uncertain();
        const result = await submitSteeringInput(expected, item, latest.current.editor);
        if (
          !currentOwner(expected) ||
          result.input.runId !== item.runId ||
          result.input.clientSubmissionId !== item.clientSubmissionId
        )
          return uncertain();
        reconcileInput(expected, item.runId, result.input, false);
        return true;
      } catch {
        return uncertain();
      }
    },
    [currentOwner, pause, reconcileInput],
  );

  const steerItems = useCallback(
    async (ids: string[]) => {
      const expected = useAgentAppendQueue.getState().owner;
      if (!expected || !currentOwner(expected) || steering.current) return;
      updateAppendQueue(expected, (current) => ({
        ...current,
        pendingSteers: current.pendingSteers.filter((item) => item.status !== "applied"),
      }));
      const runId = useAgentStore.getState().activeRunId;
      if (!runId || !useAgentStore.getState().isWorking) return;
      steering.current = true;
      setIsDispatching(true);
      try {
        for (const id of ids) {
          const item = useAgentAppendQueue.getState().items.find((entry) => entry.id === id);
          if (item?.status !== "queued") continue;
          // Pins are verified when a run starts, so a pinned message waits for its own turn.
          if (hasComposerPins(item.snapshot.document.content)) continue;
          const pending = useAgentAppendQueue.getState().pendingSteers;
          if (
            pending.length >= 20 ||
            pending.filter((entry) => entry.runId === runId && entry.status !== "applied").length >=
              3
          )
            break;
          const receipt: AgentAppendSteer = { ...item, status: "sending", runId };
          updateAppendQueue(expected, (current) => ({
            ...current,
            items: current.items.filter((entry) => entry.id !== id),
            pendingSteers: [...current.pendingSteers, receipt],
          }));
          if (!(await deliverSteer(expected, receipt))) break;
        }
      } finally {
        steering.current = false;
        if (mounted.current) setIsDispatching(false);
      }
    },
    [currentOwner, deliverSteer],
  );

  const submitDraft = useCallback(
    async ({
      snapshot,
      intent,
      onCaptured,
    }: {
      snapshot: AgentAppendSnapshot;
      intent: "queue" | "steer";
      onCaptured: () => void;
    }) => {
      const expected = useAgentAppendQueue.getState().owner;
      if (!expected || !currentOwner(expected)) return;
      updateAppendQueue(expected, (current) => ({
        ...current,
        pendingSteers: current.pendingSteers.filter((item) => item.status !== "applied"),
      }));
      const normalized = normalizeAppendSnapshot(snapshot);
      if (!normalized) return;
      const retained = useAgentAppendQueue.getState();
      const submissions = retained.activeSubmission
        ? [retained.activeSubmission, ...retained.items]
        : retained.items;
      const unresolved = [
        ...submissions,
        ...retained.pendingSteers.filter((item) => item.status !== "applied"),
      ];
      // Returning before HTTP acceptance can leave the same paid request in the queue.
      // Only the original quoted ID may reclaim its unacknowledged item.
      const replay = normalized.homeSubmission?.quoteToken
        ? submissions.find(
            (item) =>
              item.clientSubmissionId === normalized.homeSubmission?.clientSubmissionId &&
              appendSnapshotFingerprint(item.snapshot) === appendSnapshotFingerprint(normalized),
          )
        : undefined;
      if (
        !replay &&
        unresolved.some(
          (item) =>
            appendSnapshotFingerprint(item.snapshot) === appendSnapshotFingerprint(normalized),
        )
      )
        return;
      const agent = useAgentStore.getState();
      if (
        intent === "steer" &&
        agent.isWorking &&
        !normalized.homeSubmission &&
        !hasComposerPins(normalized.document.content)
      ) {
        if (!agent.activeRunId || agent.activeProjectId !== expected.projectId || steering.current)
          return;
        const pending = useAgentAppendQueue.getState().pendingSteers;
        if (
          pending.filter((entry) => entry.runId === agent.activeRunId && entry.status !== "applied")
            .length >= 3 ||
          pending.length >= 20
        )
          return;
        const receipt: AgentAppendSteer = {
          ...createAppendItem(normalized),
          runId: agent.activeRunId,
          status: "sending",
        };
        updateAppendQueue(expected, (current) => ({
          ...current,
          pendingSteers: [...current.pendingSteers, receipt],
        }));
        onCaptured();
        steering.current = true;
        setIsDispatching(true);
        try {
          await deliverSteer(expected, receipt);
        } finally {
          steering.current = false;
          if (mounted.current) setIsDispatching(false);
        }
        return;
      }
      if (agent.isWorking) {
        if (replay || !enqueueAppendSnapshot(expected, normalized)) return;
        onCaptured();
        return;
      }
      // An explicit idle draft starts its own turn, even when older queued work is paused.
      const active = useAgentAppendQueue.getState().activeSubmission;
      if (running.current || (active && (active.accepted || active.id !== replay?.id))) return;
      running.current = true;
      setIsDispatching(true);
      let completed = false;
      try {
        if (await promptFirstPurchase(expected.userId)) {
          pause(expected, "gated");
          return;
        }
        if (!currentOwner(expected) || useAgentStore.getState().isWorking) return;
        const item = replay ?? createAppendItem(normalized);
        updateAppendQueue(expected, (current) => ({
          ...current,
          items: current.items.filter((entry) => entry.id !== item.id),
          activeSubmission: item,
        }));
        onCaptured();
        completed = await executeItem(expected, item);
      } catch {
        pause(expected, "failed");
      } finally {
        running.current = false;
        if (mounted.current) setIsDispatching(false);
      }
      if (completed) await drain();
    },
    [currentOwner, deliverSteer, drain, executeItem, pause],
  );

  // Runs started outside this hook (retry) may also own the next queued turn.
  const previousRequest = useRef<string | null>(null);
  useEffect(() => {
    if (activeRequestId) {
      previousRequest.current = activeRequestId;
      return;
    }
    const requestId = previousRequest.current;
    previousRequest.current = null;
    if (!requestId || !owner || running.current) return;
    const status = useAgentStore
      .getState()
      .chatHistory.find((message) => message.requestId === requestId)?.run?.status;
    if (status === "completed") {
      autoDrainReady.current = true;
      void drain();
    } else if (status !== "awaiting_input" && status !== "running") {
      pause(owner, status === "cancelled" ? "stopped" : "disconnected");
    }
  }, [activeRequestId, owner, drain, pause]);

  const setEditingItem = useCallback(
    (id: string | null) => {
      editingItem.current = id;
      if (id === null && autoDrainReady.current) void drain();
    },
    [drain],
  );

  const needsTerminalReconciliation =
    state.pendingSteers.some((item) => item.status !== "applied" && !item.terminal) ||
    !!state.activeSubmission?.accepted;
  useEffect(() => {
    if (isWorking || !owner || !options.enabled || !needsTerminalReconciliation) return;
    const refresh = () => {
      void reconcile().catch(() => undefined);
    };
    refresh();
    let attempts = 1;
    const timer = setInterval(() => {
      refresh();
      if (++attempts >= 10) clearInterval(timer);
    }, 1500);
    return () => clearInterval(timer);
  }, [isWorking, owner, options.enabled, needsTerminalReconciliation, reconcile]);

  return {
    setEditingItem,
    items: sameAppendOwner(state.owner, owner) ? state.items : [],
    pendingSteers: sameAppendOwner(state.owner, owner) ? state.pendingSteers : [],
    pendingSubmission:
      !isWorking && sameAppendOwner(state.owner, owner) && state.activeSubmission?.accepted
        ? state.activeSubmission
        : null,
    pauseReason: sameAppendOwner(state.owner, owner) ? state.pauseReason : null,
    isDispatching,
    canSteer:
      options.enabled &&
      isWorking &&
      !!activeRunId &&
      !!activeRequestId &&
      !steering.current &&
      state.pendingSteers.filter((entry) => entry.status !== "applied").length < 20 &&
      state.pendingSteers.filter(
        (entry) => entry.runId === activeRunId && entry.status !== "applied",
      ).length < 3 &&
      sameAppendOwner(state.owner, owner),
    submitDraft,
    steerItem: (id: string) => steerItems([id]),
    steerAll: () => steerItems(useAgentAppendQueue.getState().items.map((item) => item.id)),
    editItem: (id: string, document: SerializedComposerDocument) =>
      !!owner && editAppendItem(owner, id, document),
    deleteItem: (id: string) => {
      if (owner)
        updateAppendQueue(owner, (current) => ({
          ...current,
          items: current.items.filter((item) => item.id !== id || item.status !== "queued"),
        }));
    },
    resume: async () => {
      const expected = useAgentAppendQueue.getState().owner;
      if (!expected || !currentOwner(expected)) return;
      await reconcile(true);
      if (!currentOwner(expected)) return;
      if (useAgentAppendQueue.getState().activeSubmission?.accepted) {
        pause(expected, "uncertain");
        return;
      }
      updateAppendQueue(expected, (current) => {
        const active = current.activeSubmission;
        // A lost acknowledgment retries the original identity, never a fresh paid turn.
        const items = active && !active.accepted ? [active, ...current.items] : current.items;
        return {
          ...current,
          activeSubmission: active?.accepted ? active : null,
          pauseReason: null,
          items: items.map((item) => ({ ...item, status: "queued" as const })),
        };
      });
      await drain();
    },
    stop: () => {
      if (owner) pause(owner, "stopped");
      useAgentStore.getState().interrupt();
    },
    reconcile: () => reconcile(true),
    requeueSteer: (id: string) => {
      if (!owner) return false;
      const item = useAgentAppendQueue.getState().pendingSteers.find((entry) => entry.id === id);
      if (!item?.terminal || (item.status !== "accepted" && !item.requeueable)) return false;
      const queued = enqueueAppendSnapshot(owner, item.snapshot);
      if (!queued) return false;
      updateAppendQueue(owner, (current) => ({
        ...current,
        pendingSteers: current.pendingSteers.filter((entry) => entry.id !== id),
        pauseReason: current.pauseReason ?? "stopped",
      }));
      return true;
    },
    dismissSteer: (id: string) => {
      if (owner)
        updateAppendQueue(owner, (current) => ({
          ...current,
          pendingSteers: current.pendingSteers.filter(
            (entry) => entry.id !== id || entry.status !== "applied",
          ),
        }));
    },
  };
}
