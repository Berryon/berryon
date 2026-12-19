import type { NodeFlowDocument } from "@repo/shared";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { useConfirm } from "@/components/common/dialogs";
import { env } from "@/env";
import { useCostLabel } from "@/lib/billing-display";
import {
  checkNodeFlowBatchWork,
  createNodeFlowBatchQueue,
  defaultNodeFlowBatchSelection,
  isNodeFlowBatchRetryableErrorCode,
  isNodeFlowBatchRetryableMessage,
  markNodeFlowBatchFailure,
  markNodeFlowBatchRetryNow,
  markNodeFlowBatchSubmitted,
  markNodeFlowBatchSubmitting,
  type NodeFlowBatchEntry,
  type NodeFlowBatchQueueState,
  nodeFlowBatchTotal,
  planNodeFlowBatchStep,
  reconcileNodeFlowBatchQueue,
  restoreNodeFlowBatchQueue,
  submittedBatchRun,
} from "@/lib/node-flow-batch-queue";
import { buildNodeFlowTimeline } from "@/lib/node-flow-timeline";
import { usePricingTariffVersion } from "@/lib/pricing-tariffs-client";
import { isVideoModelIdAvailable } from "@/lib/video-model-catalog";
import type { NodeFlowRunApproval, NodeFlowRunOutcome } from "@/pages/node-flow/use-node-flow";
import "./batch-queue.css";

const STORAGE_PREFIX = "node-flow-batch-queue:v2:";
const TICK_MS = 1000;

export interface NodeFlowBatchQueueProps {
  document: NodeFlowDocument;
  readDocument?: () => NodeFlowDocument;
  conflict?: boolean;
  projectId: string;
  /** Submits one shot's generation; the canvas owner wires the real run action. */
  runNode: (
    nodeId: string,
    approval?: NodeFlowRunApproval,
  ) => Promise<NodeFlowRunOutcome | undefined> | Promise<void>;
  /** Whether the queue's panel is shown. The scheduler keeps running while it is hidden. */
  open: boolean;
  /**
   * Where the panel renders (the top-right tasks popover). The component itself stays mounted
   * outside the popover so a closed popover never pauses or drops the queue.
   */
  container: HTMLElement | null;
}

function storage(): Storage | null {
  try {
    return typeof window !== "undefined" && window.localStorage ? window.localStorage : null;
  } catch {
    return null;
  }
}

function activeRunCount(document: NodeFlowDocument): number {
  return document.runs.filter(
    (run) => run.taskId && (run.status === "queued" || run.status === "running"),
  ).length;
}

function countEntries(entries: readonly NodeFlowBatchEntry[]) {
  const counts = { queued: 0, submitting: 0, submitted: 0, succeeded: 0, failed: 0 };
  for (const entry of entries) counts[entry.status] += 1;
  return counts;
}

/**
 * P1 batch generation queue: a floating trigger plus a bottom-right panel that submits eligible
 * video shots through the injected run action, paced by the pure scheduler lib (capacity 2,
 * 5s minimum spacing, retry backoff) and persisted per project so a refresh resumes the queue.
 *
 * Queue state never touches the canvas document; reconciliation reads the runs the canvas stores.
 */
export function NodeFlowBatchQueue({
  document,
  readDocument,
  conflict = false,
  projectId,
  runNode,
  open,
  container,
}: NodeFlowBatchQueueProps) {
  const { t } = useTranslation("nodeFlow");
  const confirm = useConfirm();
  const costLabel = useCostLabel("approval");
  const tariffVersion = usePricingTariffVersion();
  const [state, setState] = useState<NodeFlowBatchQueueState | null>(null);
  const [selected, setSelected] = useState<string[] | null>(null);
  const [restored, setRestored] = useState(false);
  const [tickAt, setTickAt] = useState(0);
  const pending = useRef<AbortController | null>(null);
  const generationRef = useRef(0);
  const documentRef = useRef(document);
  const readDocumentRef = useRef(readDocument);
  const runNodeRef = useRef(runNode);
  const stateRef = useRef<NodeFlowBatchQueueState | null>(null);
  documentRef.current = document;
  readDocumentRef.current = readDocument;
  runNodeRef.current = runNode;
  stateRef.current = state;

  const storageKey = `${STORAGE_PREFIX}${projectId}`;
  const timeline = useMemo(() => buildNodeFlowTimeline(document), [document]);
  const eligible = useMemo(
    () =>
      tariffVersion >= 0
        ? createNodeFlowBatchQueue(
            document,
            timeline.shots.map((shot) => shot.nodeId),
            Date.now(),
          ).entries
        : [],
    [document, tariffVersion, timeline],
  );
  const selectedIds = selected ?? defaultNodeFlowBatchSelection(document, eligible);
  const selection = eligible.filter((entry) => selectedIds.includes(entry.nodeId));
  const selectedCount = selection.length;
  const total = env.VITE_SELF_HOST_MODE ? 0 : nodeFlowBatchTotal(selection);
  const counts = countEntries(state?.entries ?? []);
  const running = state?.running ?? false;

  useEffect(() => {
    const store = storage();
    const legacyKey = `node-flow-batch-queue:v1:${projectId}`;
    try {
      if (!store || store.getItem(legacyKey) === null) return;
      store.removeItem(legacyKey);
    } catch {
      return;
    }
    toast.info(t(env.VITE_SELF_HOST_MODE ? "batch.selectionChanged" : "batch.unconfirmedQueue"));
  }, [projectId, t]);

  // Restore the persisted queue for this project (running queues auto-continue after reload).
  useEffect(() => {
    setRestored(false);
    generationRef.current += 1;
    setSelected(null);
    const store = storage();
    let restoredState: NodeFlowBatchQueueState | null = null;
    if (store) {
      try {
        const raw = store.getItem(storageKey);
        // Finished/failed/orphaned queues are dropped so the panel reopens in selection mode.
        if (raw) restoredState = restoreNodeFlowBatchQueue(raw, documentRef.current, Date.now());
      } catch {
        restoredState = null;
      }
    }
    setState(restoredState);
    setRestored(true);
    return () => {
      generationRef.current += 1;
      pending.current?.abort();
    };
  }, [storageKey]);

  // Persist on every queue change; clearing removes the key so a refresh starts fresh.
  useEffect(() => {
    if (!restored) return;
    const store = storage();
    if (!store) return;
    try {
      if (state) store.setItem(storageKey, JSON.stringify(state));
      else store.removeItem(storageKey);
    } catch {
      // Storage can be unavailable (private mode/quota); the queue still works in memory.
    }
  }, [restored, state, storageKey]);

  // The canvas document is the source of truth for run progress, including while paused.
  useEffect(() => {
    setState((current) => {
      if (!current) return current;
      const next = reconcileNodeFlowBatchQueue(
        current,
        readDocumentRef.current?.() ?? document,
        Date.now(),
      );
      return next === current ? current : next;
    });
  }, [document]);

  // One scheduler tick per second while the queue is running.
  useEffect(() => {
    if (!running || typeof window === "undefined" || typeof window.setInterval !== "function")
      return;
    const timer = window.setInterval(() => setTickAt(Date.now()), TICK_MS);
    return () => window.clearInterval(timer);
  }, [running]);

  const submitBatch = useCallback(
    async (nodeIds: readonly string[]) => {
      if (pending.current || !stateRef.current) return;
      const controller = new AbortController();
      pending.current = controller;
      const generation = generationRef.current;
      try {
        let current = stateRef.current;
        let due = nodeIds.filter(
          (nodeId) => current.entries.find((entry) => entry.nodeId === nodeId)?.status === "queued",
        );
        if (due.length === 0) return;
        const latestDocument = readDocumentRef.current?.() ?? documentRef.current;
        const unavailableNodeIds = due.filter((nodeId) => {
          const node = latestDocument.nodes.find((item) => item.id === nodeId);
          if (node?.type !== "video" || !node.draft.video) return false;
          return !isVideoModelIdAvailable(node.draft.video.model);
        });
        if (unavailableNodeIds.length > 0) {
          const failedAt = Date.now();
          for (const nodeId of unavailableNodeIds) {
            current = markNodeFlowBatchFailure(
              current,
              nodeId,
              { retryable: false, error: t("batch.selectionChanged") },
              failedAt,
            );
          }
          stateRef.current = current;
          setState(current);
          due = due.filter((nodeId) => !unavailableNodeIds.includes(nodeId));
          if (due.length === 0) return;
        }
        // Reserve every slot in this step before awaiting the submissions (capacity = 2).
        const reserveAt = Date.now();
        for (const nodeId of due) current = markNodeFlowBatchSubmitting(current, nodeId, reserveAt);
        stateRef.current = current;
        setState(current);
        // Capture each submission's typed outcome and error so reconciliation never depends on stale render refs.
        const thrownByNode = new Map<string, string>();
        const outcomeByNode = new Map<string, NodeFlowRunOutcome | undefined>();
        await Promise.all(
          due.map(async (nodeId) => {
            try {
              const entry = current.entries.find((item) => item.nodeId === nodeId);
              if (!entry) return;
              const result = await runNodeRef.current(nodeId, {
                ...(!env.VITE_SELF_HOST_MODE && { approvedMicroUsd: entry.approvedMicroUsd }),
                ...((env.VITE_SELF_HOST_MODE || entry.recovering) && {
                  check: () =>
                    checkNodeFlowBatchWork(
                      readDocumentRef.current?.() ?? documentRef.current,
                      entry,
                    ),
                }),
                signal: controller.signal,
              });
              if (result && typeof result === "object") outcomeByNode.set(nodeId, result);
            } catch (error) {
              thrownByNode.set(nodeId, error instanceof Error ? error.message : "");
            }
          }),
        );
        // The queue may have been cleared or restarted while the submissions were in flight.
        if (generation !== generationRef.current || !stateRef.current) return;
        const latest = readDocumentRef.current?.() ?? documentRef.current;
        const now = Date.now();
        let next = stateRef.current ?? current;
        for (const nodeId of due) {
          const outcome = outcomeByNode.get(nodeId);
          const entry = next.entries.find((item) => item.nodeId === nodeId);
          if (!entry) continue;
          const run = thrownByNode.has(nodeId)
            ? undefined
            : submittedBatchRun(latest, entry, outcome);
          const taskId = outcome?.taskId ?? run?.taskId ?? null;
          const active = Boolean(taskId) && (run?.status === "queued" || run?.status === "running");
          if (active && taskId) {
            next = markNodeFlowBatchSubmitted(next, nodeId, taskId, now, run?.id);
            continue;
          }
          if (run?.status === "succeeded" && (!outcome?.runId || run.id === outcome.runId)) {
            next = reconcileNodeFlowBatchQueue(
              markNodeFlowBatchSubmitted(next, nodeId, taskId ?? "", now, run.id),
              latest,
              now,
            );
            continue;
          }
          // A run that never produced a task id is a client-side submission failure: retry it. When
          // the submission itself rejected, classify that error message (there is no run error yet).
          const thrown = thrownByNode.get(nodeId) ?? outcome?.error;
          const errorCode = outcome?.errorCode ?? run?.errorCode;
          const hasErrorCode = typeof errorCode === "string" && errorCode.trim().length > 0;
          const retryable =
            errorCode === "QUOTE_CHANGED" || errorCode === "changed" || errorCode === "missing"
              ? false
              : outcome?.status === "blocked" && !run?.id
                ? isNodeFlowBatchRetryableMessage(thrown ?? "")
                : thrown !== undefined
                  ? isNodeFlowBatchRetryableMessage(thrown) || !taskId
                  : !taskId ||
                    (hasErrorCode
                      ? isNodeFlowBatchRetryableErrorCode(errorCode)
                      : isNodeFlowBatchRetryableMessage(run?.error ?? ""));
          next = markNodeFlowBatchFailure(
            next,
            nodeId,
            {
              retryable,
              unknownRunId: run?.status === "unknown" && !taskId ? run.id : undefined,
              error:
                errorCode === "changed" || errorCode === "missing"
                  ? t("batch.selectionChanged")
                  : (thrown ?? run?.error ?? ""),
            },
            now,
          );
        }
        stateRef.current = next;
        setState(next);
      } finally {
        pending.current = null;
      }
    },
    [t],
  );

  // Scheduler: reconcile first, pause on canvas conflict, then ask the lib which shots may submit now.
  useEffect(() => {
    const current = state;
    if (!current?.running || pending.current) return;
    if (conflict) {
      setState({ ...current, running: false });
      return;
    }
    const now = Math.max(Date.now(), tickAt);
    const latest = readDocumentRef.current?.() ?? document;
    const reconciled = reconcileNodeFlowBatchQueue(current, latest, now);
    if (reconciled !== current) setState(reconciled);
    const step = planNodeFlowBatchStep(reconciled, {
      activeTaskCount: activeRunCount(latest),
      now,
    });
    if (step.reason === "done") {
      setState({ ...reconciled, running: false });
      return;
    }
    if (step.nodeIds.length > 0) {
      stateRef.current = reconciled;
      void submitBatch(step.nodeIds);
    }
  }, [conflict, state, document, submitBatch, tickAt]);

  const start = async () => {
    const generation = generationRef.current;
    let pendingSelection = selection;
    while (pendingSelection.length) {
      const amount = env.VITE_SELF_HOST_MODE ? 0 : nodeFlowBatchTotal(pendingSelection);
      if (
        (env.VITE_SELF_HOST_MODE || amount > 0) &&
        !(await confirm({
          title: t("batch.title"),
          description: env.VITE_SELF_HOST_MODE
            ? t("batch.confirmWork", {
                count: pendingSelection.length,
                seconds: pendingSelection.reduce((sum, item) => sum + (item.work?.seconds ?? 0), 0),
              })
            : t("batch.confirm", {
                count: pendingSelection.length,
                cost: costLabel(amount),
              }),
          confirmText: t("batch.start"),
        }))
      )
        return;
      if (generation !== generationRef.current || stateRef.current) return;
      const queue = createNodeFlowBatchQueue(
        readDocumentRef.current?.() ?? documentRef.current,
        pendingSelection.map((item) => item.nodeId),
        Date.now(),
      );
      if (
        queue.entries.length !== pendingSelection.length ||
        queue.entries.some(
          (item, i) =>
            item.baselineRunId !== pendingSelection[i].baselineRunId ||
            item.work?.signature !== pendingSelection[i].work?.signature,
        )
      ) {
        toast.info(t("batch.selectionChanged"));
        return;
      }
      if (
        !env.VITE_SELF_HOST_MODE &&
        queue.entries.some(
          (item, i) => item.approvedMicroUsd !== pendingSelection[i].approvedMicroUsd,
        )
      ) {
        toast.info(t("priceChanged", { cost: costLabel(nodeFlowBatchTotal(queue.entries)) }));
        pendingSelection = queue.entries;
        continue;
      }
      stateRef.current = queue;
      setState(queue);
      return;
    }
  };

  const toggleRunning = () => {
    setState((current) => (current ? { ...current, running: !current.running } : current));
  };

  const clear = () => {
    generationRef.current += 1;
    // Stop submissions that have not reached the POST, not tasks the server accepted.
    pending.current?.abort();
    stateRef.current = null;
    setState(null);
    setSelected(null);
    const store = storage();
    if (store) {
      try {
        store.removeItem(storageKey);
      } catch {
        // Ignore unavailable storage.
      }
    }
  };

  const retryNow = async (entry: NodeFlowBatchEntry) => {
    const { nodeId } = entry;
    const generation = generationRef.current;
    let replacement: NodeFlowBatchEntry | undefined;
    if (entry.recovering) {
      if (checkNodeFlowBatchWork(readDocumentRef.current?.() ?? documentRef.current, entry)) {
        toast.info(t("batch.selectionChanged"));
        return;
      }
    } else if (env.VITE_SELF_HOST_MODE) {
      const readEntry = () =>
        createNodeFlowBatchQueue(
          readDocumentRef.current?.() ?? documentRef.current,
          [nodeId],
          Date.now(),
        ).entries[0];
      const candidate = readEntry();
      if (!candidate?.work) {
        toast.info(t("batch.selectionChanged"));
        return;
      }
      if (candidate.work.signature !== entry.work?.signature) {
        const accepted = await confirm({
          title: candidate.title,
          description: t("batch.confirmWork", { count: 1, seconds: candidate.work.seconds }),
          confirmText: t("batch.retry"),
        });
        if (!accepted || generation !== generationRef.current) return;
        const latest = readEntry();
        if (
          latest?.work?.signature !== candidate.work.signature ||
          latest.baselineRunId !== candidate.baselineRunId
        ) {
          toast.info(t("batch.selectionChanged"));
          return;
        }
        replacement = latest;
      }
    }
    setState((current) => {
      if (!current?.entries.includes(entry) || generation !== generationRef.current) return current;
      const next = markNodeFlowBatchRetryNow(current, nodeId, Date.now(), replacement);
      const running = { ...next, running: true };
      stateRef.current = running;
      return running;
    });
  };

  const statusLabel = (entry: NodeFlowBatchEntry) => t(`batch.${entry.status}`);

  const documentStatusLabel = (nodeId: string) => {
    const shot = timeline.shots.find((entry) => entry.nodeId === nodeId);
    if (!shot) return t("batch.queued");
    return shot.status === "idle" ? t("storyboard.statusIdle") : t(`status.${shot.status}`);
  };

  const toggleSelected = (nodeId: string, checked: boolean) => {
    setSelected((current) => {
      const base = current ?? selectedIds;
      return checked ? [...new Set([...base, nodeId])] : base.filter((id) => id !== nodeId);
    });
  };

  const toggleAll = (checked: boolean) => {
    setSelected(checked ? eligible.map((entry) => entry.nodeId) : []);
  };

  const rows = state ? state.entries : eligible;

  if (!open || !container) return null;
  return createPortal(
    <div className="nf-batch nodrag nopan nowheel" data-batch-panel="true">
      <header className="nf-batch-header">
        <div className="nf-batch-heading">
          <span className="nf-batch-summary" data-batch-summary="true">
            {t("batch.summary", {
              queued: counts.queued,
              generating: counts.submitting + counts.submitted,
              failed: counts.failed,
              done: counts.succeeded,
            })}
          </span>
        </div>
      </header>
      <div className="nf-batch-toolbar">
        <span className="nf-batch-select-all">
          <input
            type="checkbox"
            data-batch-select-all="true"
            aria-label={t("batch.selectAll")}
            disabled={Boolean(state) || eligible.length === 0}
            checked={eligible.length > 0 && selectedCount === eligible.length}
            onChange={(event) => toggleAll(event.target.checked)}
          />
          <span aria-hidden="true">{t("batch.selectAll")}</span>
        </span>
        <span className="nf-batch-selected" data-batch-selected="true">
          {t("batch.selected", { selected: selectedCount, total: eligible.length })}
        </span>
        <button
          type="button"
          className="nf-batch-action nf-batch-start"
          data-batch-start="true"
          disabled={Boolean(state) || selectedCount === 0}
          onClick={start}
        >
          {state || env.VITE_SELF_HOST_MODE
            ? t("batch.start")
            : t("batch.startWithCost", { cost: costLabel(total) })}
        </button>
        {state && (
          <button
            type="button"
            className="nf-batch-action"
            data-batch-pause="true"
            onClick={toggleRunning}
          >
            {running ? t("batch.pause") : t("batch.resume")}
          </button>
        )}
        {state && (
          <button type="button" className="nf-batch-action" data-batch-clear="true" onClick={clear}>
            {t("batch.clear")}
          </button>
        )}
      </div>
      <p className="nf-batch-hint">{t("batch.hint")}</p>
      {rows.length === 0 ? (
        <p className="nf-batch-empty">{t("batch.empty")}</p>
      ) : (
        <div className="nf-batch-list">
          {rows.map((entry) => {
            const queueEntry = state ? (entry as NodeFlowBatchEntry) : null;
            return (
              <div
                key={entry.nodeId}
                className="nf-batch-shot"
                data-batch-shot="true"
                data-batch-status={queueEntry?.status ?? undefined}
                data-batch-attempts={queueEntry?.attempts ?? undefined}
              >
                {!state && (
                  <input
                    type="checkbox"
                    className="nf-batch-check"
                    data-batch-select="true"
                    aria-label={entry.title || t("batch.title")}
                    checked={selectedIds.includes(entry.nodeId)}
                    onChange={(event) => toggleSelected(entry.nodeId, event.target.checked)}
                  />
                )}
                <span className="nf-batch-shot-body">
                  <span className="nf-batch-shot-title">{entry.title || t("batch.title")}</span>
                  <span className="nf-batch-shot-meta">
                    {queueEntry ? statusLabel(queueEntry) : documentStatusLabel(entry.nodeId)}
                    {queueEntry && queueEntry.attempts > 0
                      ? ` · ${t("batch.attempt", { count: queueEntry.attempts })}`
                      : ""}
                  </span>
                  {queueEntry?.lastError && (
                    <span className="nf-batch-shot-error" title={queueEntry.lastError}>
                      {queueEntry.lastError.slice(0, 160)}
                    </span>
                  )}
                </span>
                {queueEntry?.status === "failed" && (
                  <button
                    type="button"
                    className="nf-batch-retry"
                    data-batch-retry="true"
                    onClick={() => void retryNow(queueEntry)}
                  >
                    {t("batch.retry")}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
      {state &&
        !state.running &&
        counts.queued === 0 &&
        counts.submitting === 0 &&
        counts.submitted === 0 &&
        counts.failed === 0 && (
          <p className="nf-batch-done" data-batch-done="true">
            {t("batch.done")}
          </p>
        )}
    </div>,
    container,
  );
}
