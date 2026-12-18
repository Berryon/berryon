import type { NodeFlowDocument } from "@repo/shared";
import { env } from "@/env";
import { getNodeFlowRun } from "./node-flow";
import { previewNodeFlowRequest } from "./node-flow-quote";
import { getNodeFlowRunLifecycle, type NodeFlowRunLifecycle } from "./node-flow-run-lifecycle";

/**
 * Pure scheduler for a queue stored outside the canvas in localStorage. Decisions use queue
 * state, document runs and caller time. No-op updates preserve identity.
 * Defaults allow 2 concurrent tasks, 5s between submissions and 5/10/20/40s retry delays. The UI records submit outcomes, then reconciliation follows document runs.
 */

export type NodeFlowBatchEntryStatus =
  | "queued"
  | "submitting"
  | "submitted"
  | "succeeded"
  | "failed";

export interface NodeFlowBatchEntry {
  nodeId: string;
  title: string;
  approvedMicroUsd: number;
  work?: { seconds: number; signature: string };
  status: NodeFlowBatchEntryStatus;
  attempts: number;
  lastError: string | null;
  nextAttemptAt: number | null;
  taskId: string | null;
  /** Run UUID owned by this batch entry attempt, preventing adoption of unrelated runs. */
  runId?: string | null;
  recovering?: true;
  /** Run UUID that already existed on this node when the batch started, ignored on queue reconcile. */
  baselineRunId?: string | null;
  /** Last local transition time; used to recover crash-stale `submitting` entries. */
  updatedAt?: number;
}

export interface NodeFlowBatchQueueState {
  entries: NodeFlowBatchEntry[];
  running: boolean;
  maxConcurrent: number;
  retryLimit: number;
  lastSubmitAt: number | null;
}

export interface NodeFlowBatchStepContext {
  activeTaskCount: number;
  now: number;
}

export interface NodeFlowBatchStep {
  nodeIds: string[];
  waitMs: number;
  reason: "paused" | "idle" | "done" | "wait-active" | "wait-capacity" | "wait-rate" | "wait-retry";
}

export interface NodeFlowBatchFailure {
  retryable: boolean;
  error: string;
  unknownRunId?: string;
}

/** A local `submitting` marker older than this with no document run is a crash window. */
export const NODE_FLOW_BATCH_STALE_SUBMIT_MS = 30_000;

export interface NodeFlowBatchQueueOptions {
  museQuoteAtMs?: number;
  maxConcurrent?: number;
  retryLimit?: number;
}

export interface NodeFlowBatchQueueSummary {
  queued: number;
  submitting: number;
  submitted: number;
  succeeded: number;
  failed: number;
  total: number;
}

export const NODE_FLOW_BATCH_DEFAULTS = {
  maxConcurrent: 2,
  retryLimit: 4,
  minSubmitIntervalMs: 5000,
  backoffMs: [5000, 10000, 20000, 40000],
} as const;

/** Capacity/rate/network/timeout failures are worth retrying; content/policy errors are not. */
export const NODE_FLOW_BATCH_RETRYABLE_PATTERN =
  /(concurren|limit|rate|429|too many|network|fetch|timeout|timed out|busy|overload|temporar|unavailable|繁忙|排队|服务不可用)/i;

const WAIT_CAPACITY_MS = 1000;
const ENTRY_STATUSES: ReadonlySet<string> = new Set([
  "queued",
  "submitting",
  "submitted",
  "succeeded",
  "failed",
]);

const RETRYABLE_ERROR_CODES: ReadonlySet<string> = new Set([
  "timeout",
  "provider_timeout",
  "rate_limited",
  "service_unavailable",
  "provider_retryable",
  "provider_max_retries_exceeded",
  "generation_output_moderation_unavailable",
  "output_moderation_unavailable",
  "generation_lane_admission_failed",
  "generation_start_failed",
]);

/** A retryable provider/plan message; empty or unrelated errors are not retried. */
export function isNodeFlowBatchRetryableMessage(message: string | null | undefined): boolean {
  return typeof message === "string" && NODE_FLOW_BATCH_RETRYABLE_PATTERN.test(message);
}

/** Deterministic errorCode check for batch retries so localized run errors do not drift retry logic. */
export function isNodeFlowBatchRetryableErrorCode(errorCode: string | null | undefined): boolean {
  if (typeof errorCode !== "string") return false;
  const normalized = errorCode.trim().toLowerCase();
  return normalized.length > 0 && RETRYABLE_ERROR_CODES.has(normalized);
}

function isPositiveInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value > 0;
}

function isNonNegativeInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0;
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function isQueueState(value: unknown): value is NodeFlowBatchQueueState {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  const record = value as Record<string, unknown>;
  if (!Array.isArray(record.entries)) return false;
  if (typeof record.running !== "boolean") return false;
  if (!isPositiveInteger(record.maxConcurrent)) return false;
  if (!isPositiveInteger(record.retryLimit)) return false;
  if (record.lastSubmitAt !== null && !isFiniteNumber(record.lastSubmitAt)) return false;
  return record.entries.every((entry) => {
    if (typeof entry !== "object" || entry === null || Array.isArray(entry)) return false;
    const record = entry as Record<string, unknown>;
    return (
      typeof record.nodeId === "string" &&
      record.nodeId.length > 0 &&
      typeof record.title === "string" &&
      typeof record.status === "string" &&
      ENTRY_STATUSES.has(record.status) &&
      isNonNegativeInteger(record.approvedMicroUsd) &&
      (env.VITE_SELF_HOST_MODE
        ? record.approvedMicroUsd === 0 &&
          typeof record.work === "object" &&
          record.work !== null &&
          "signature" in record.work &&
          typeof record.work.signature === "string" &&
          "seconds" in record.work &&
          isPositiveInteger(record.work.seconds)
        : record.work === undefined) &&
      isNonNegativeInteger(record.attempts) &&
      (record.lastError === null || typeof record.lastError === "string") &&
      (record.nextAttemptAt === null || isFiniteNumber(record.nextAttemptAt)) &&
      (record.taskId === null || typeof record.taskId === "string") &&
      (record.runId === undefined || record.runId === null || typeof record.runId === "string") &&
      (record.recovering === undefined ||
        (record.recovering === true &&
          typeof record.runId === "string" &&
          record.runId.length > 0)) &&
      (record.baselineRunId === undefined ||
        record.baselineRunId === null ||
        typeof record.baselineRunId === "string") &&
      (record.updatedAt === undefined || isFiniteNumber(record.updatedAt))
    );
  });
}

/**
 * Parse a persisted queue (localStorage JSON string or an already-parsed value). Returns null for
 * any malformed shape so the caller can drop the state instead of resuming a corrupt queue.
 */
export function parseNodeFlowBatchQueueState(value: unknown): NodeFlowBatchQueueState | null {
  let parsed: unknown = value;
  if (typeof parsed === "string") {
    const text = parsed.trim();
    if (!text) return null;
    try {
      parsed = JSON.parse(text);
    } catch {
      return null;
    }
  }
  if (!isQueueState(parsed)) return null;
  return {
    entries: parsed.entries.map((entry) => ({
      nodeId: entry.nodeId,
      title: entry.title,
      status: entry.status,
      attempts: entry.attempts,
      approvedMicroUsd: entry.approvedMicroUsd,
      ...(entry.work && { work: entry.work }),
      lastError: entry.lastError,
      nextAttemptAt: entry.nextAttemptAt,
      taskId: entry.taskId,
      ...(entry.runId !== undefined && { runId: entry.runId }),
      ...(entry.recovering && { recovering: true as const }),
      ...(entry.baselineRunId !== undefined && { baselineRunId: entry.baselineRunId }),
      ...(entry.updatedAt !== undefined && { updatedAt: entry.updatedAt }),
    })),
    running: parsed.running,
    maxConcurrent: parsed.maxConcurrent,
    retryLimit: parsed.retryLimit,
    lastSubmitAt: parsed.lastSubmitAt,
  };
}

function normalizeOption(value: unknown, fallback: number): number {
  return isPositiveInteger(value) ? value : fallback;
}

/**
 * Start a batch over the given video nodes: keeps nodes in the caller's order, ignores non-video
 * nodes, empty prompts, duplicates and nodes with an active generation run. `now` is reserved for
 * future policy (e.g. staggering) and does not seed any entry time today.
 */
export function createNodeFlowBatchQueue(
  document: NodeFlowDocument,
  nodeIds: readonly string[],
  _now: number,
  options: NodeFlowBatchQueueOptions = {},
): NodeFlowBatchQueueState {
  const museQuoteAtMs = options.museQuoteAtMs ?? Date.now();
  const nodesById = new Map(document.nodes.map((node) => [node.id, node]));
  const seen = new Set<string>();
  const entries: NodeFlowBatchEntry[] = [];
  for (const nodeId of nodeIds) {
    if (seen.has(nodeId)) continue;
    seen.add(nodeId);
    const node = nodesById.get(nodeId);
    if (node?.type !== "video") continue;
    if (getNodeFlowRunLifecycle(document, nodeId).active) continue;
    let preview: ReturnType<typeof previewNodeFlowRequest>;
    try {
      preview = previewNodeFlowRequest(document, node, false, museQuoteAtMs);
    } catch {
      continue;
    }
    const baseline = getNodeFlowRun(document, nodeId)?.id;
    entries.push({
      nodeId,
      title: node.title.trim() || "Video",
      approvedMicroUsd: preview.microUsd,
      ...(env.VITE_SELF_HOST_MODE && preview.videoInput && { work: batchWork(preview.videoInput) }),
      status: "queued",
      attempts: 0,
      lastError: null,
      nextAttemptAt: null,
      taskId: null,
      ...(baseline !== undefined && { baselineRunId: baseline }),
      updatedAt: _now,
    });
  }
  return {
    entries,
    running: true,
    maxConcurrent: normalizeOption(options.maxConcurrent, NODE_FLOW_BATCH_DEFAULTS.maxConcurrent),
    retryLimit: normalizeOption(options.retryLimit, NODE_FLOW_BATCH_DEFAULTS.retryLimit),
    lastSubmitAt: null,
  };
}

function batchWork(input: NonNullable<ReturnType<typeof previewNodeFlowRequest>["videoInput"]>) {
  const seconds = input.duration;
  const signature = JSON.stringify([
    input.model,
    input.resolution,
    seconds,
    input.aspectRatio,
    input.audio,
    input.videoInputMode,
    input.referenceImages?.length,
    input.referenceVideoSeconds,
    input.referenceAudioSeconds,
  ]);
  return { seconds, signature };
}

export function checkNodeFlowBatchWork(document: NodeFlowDocument, entry: NodeFlowBatchEntry) {
  const node = document.nodes.find((node) => node.id === entry.nodeId);
  if (node?.type !== "video") return "missing";
  if (entry.recovering) {
    const run = getNodeFlowRun(document, entry.nodeId);
    if (
      !run ||
      run.id !== entry.runId ||
      run.taskId ||
      (run.status !== "unknown" && run.status !== "submitting")
    )
      return "changed";
  }
  if (!env.VITE_SELF_HOST_MODE) return null;
  try {
    const input = previewNodeFlowRequest(document, node, entry.recovering).videoInput;
    return input && batchWork(input).signature === entry.work?.signature ? null : "changed";
  } catch {
    return "changed";
  }
}

export function defaultNodeFlowBatchSelection(
  document: NodeFlowDocument,
  eligible: readonly NodeFlowBatchEntry[],
) {
  return eligible
    .filter((entry) => {
      const { retainedCount, resultCount } = getNodeFlowRunLifecycle(document, entry.nodeId);
      return retainedCount === 0 && resultCount === 0;
    })
    .map((entry) => entry.nodeId);
}

export function nodeFlowBatchTotal(entries: readonly NodeFlowBatchEntry[]) {
  return entries.reduce((sum, entry) => sum + entry.approvedMicroUsd, 0);
}

export function submittedBatchRun(
  document: NodeFlowDocument,
  entry: NodeFlowBatchEntry,
  outcome?: { status: "submitted" | "blocked" | "failed"; runId?: string },
) {
  if (outcome && !outcome.runId && outcome.status !== "submitted") return undefined;
  const run = outcome?.runId
    ? document.runs.find((item) => item.id === outcome.runId && item.nodeId === entry.nodeId)
    : getNodeFlowRun(document, entry.nodeId);
  return run?.id === entry.baselineRunId ? undefined : run;
}

function queuedEntry(entry: NodeFlowBatchEntry): boolean {
  return entry.status === "queued";
}

/**
 * Decide what to submit next.
 *
 * Precedence: paused → done → capacity → rate → retry wait → up to `capacity` due node ids in queue
 * order. Local `submitting` entries already occupy their slot, so they both reduce the effective
 * capacity and are never returned twice.
 */
export function planNodeFlowBatchStep(
  state: NodeFlowBatchQueueState,
  context: NodeFlowBatchStepContext,
): NodeFlowBatchStep {
  if (!state.running) return { nodeIds: [], waitMs: 0, reason: "paused" };

  const activeEntries = state.entries.filter(
    (entry) => entry.status === "queued" || entry.status === "submitting",
  );
  if (activeEntries.length === 0) {
    // Submitted shots are still draining; the queue must stay running so a retryable failure
    // reconciles back to "queued" and is submitted automatically.
    const submittedCount = state.entries.filter((entry) => entry.status === "submitted").length;
    if (submittedCount === 0) return { nodeIds: [], waitMs: 0, reason: "done" };
    return { nodeIds: [], waitMs: WAIT_CAPACITY_MS, reason: "wait-active" };
  }

  const submittingCount = state.entries.filter((entry) => entry.status === "submitting").length;
  const capacity = state.maxConcurrent - context.activeTaskCount - submittingCount;
  if (capacity <= 0) return { nodeIds: [], waitMs: WAIT_CAPACITY_MS, reason: "wait-capacity" };

  const { minSubmitIntervalMs } = NODE_FLOW_BATCH_DEFAULTS;
  if (state.lastSubmitAt !== null) {
    const elapsed = context.now - state.lastSubmitAt;
    if (elapsed < minSubmitIntervalMs) {
      return { nodeIds: [], waitMs: minSubmitIntervalMs - elapsed, reason: "wait-rate" };
    }
  }

  const queued = state.entries.filter(queuedEntry);
  if (queued.length === 0)
    return { nodeIds: [], waitMs: WAIT_CAPACITY_MS, reason: "wait-capacity" };

  const due = queued.filter(
    (entry) => entry.nextAttemptAt === null || context.now >= entry.nextAttemptAt,
  );
  if (due.length === 0) {
    const waits = queued
      .filter((entry) => entry.nextAttemptAt !== null)
      .map((entry) => (entry.nextAttemptAt as number) - context.now);
    const waitMs = waits.length > 0 ? Math.max(0, Math.min(...waits)) : 0;
    return { nodeIds: [], waitMs, reason: "wait-retry" };
  }

  return {
    nodeIds: due.slice(0, capacity).map((entry) => entry.nodeId),
    waitMs: 0,
    reason: "idle",
  };
}

function mapEntry(
  state: NodeFlowBatchQueueState,
  nodeId: string,
  update: (entry: NodeFlowBatchEntry) => NodeFlowBatchEntry | null,
): NodeFlowBatchQueueState {
  const index = state.entries.findIndex((entry) => entry.nodeId === nodeId);
  if (index === -1) return state;
  const current = state.entries[index];
  if (!current) return state;
  const next = update(current);
  if (!next || next === current) return state;
  const entries = [...state.entries];
  entries[index] = next;
  return { ...state, entries };
}

function failureEntry(
  entry: NodeFlowBatchEntry,
  failure: NodeFlowBatchFailure,
  now: number,
  retryLimit: number,
): NodeFlowBatchEntry {
  if (failure.unknownRunId) {
    entry = { ...entry, recovering: true, runId: failure.unknownRunId, taskId: null };
  }
  const attempts = entry.attempts + 1;
  const backoff = NODE_FLOW_BATCH_DEFAULTS.backoffMs;
  if (failure.retryable && attempts < retryLimit) {
    const delay = backoff[Math.min(entry.attempts, backoff.length - 1)] ?? 0;
    return {
      ...entry,
      status: "queued",
      attempts,
      lastError: failure.error,
      nextAttemptAt: now + delay,
      taskId: null,
      updatedAt: now,
    };
  }
  return {
    ...entry,
    status: "failed",
    attempts,
    lastError: failure.error,
    nextAttemptAt: null,
    updatedAt: now,
  };
}

/** Mark a queued entry as in-flight locally (before the generation request resolves). */
export function markNodeFlowBatchSubmitting(
  state: NodeFlowBatchQueueState,
  nodeId: string,
  now = 0,
): NodeFlowBatchQueueState {
  return mapEntry(state, nodeId, (entry) =>
    entry.status === "queued"
      ? { ...entry, status: "submitting", lastError: null, nextAttemptAt: null, updatedAt: now }
      : entry,
  );
}

function acknowledgedEntry({ recovering: _recovering, ...entry }: NodeFlowBatchEntry) {
  return entry;
}

/** Record the accepted server task for an in-flight entry and restart the submit interval. */
export function markNodeFlowBatchSubmitted(
  state: NodeFlowBatchQueueState,
  nodeId: string,
  taskId: string,
  now: number,
  runId?: string | null,
): NodeFlowBatchQueueState {
  const next = mapEntry(state, nodeId, (entry) =>
    entry.status === "submitted" && (runId === undefined || entry.runId === runId)
      ? entry
      : {
          ...acknowledgedEntry(entry),
          status: "submitted",
          taskId,
          ...(runId !== undefined && { runId }),
          nextAttemptAt: null,
          updatedAt: now,
        },
  );
  if (next === state) return state;
  return { ...next, lastSubmitAt: now };
}

/** Apply a failed submit/generation result: retry with backoff, or fail once the limit is hit. */
export function markNodeFlowBatchFailure(
  state: NodeFlowBatchQueueState,
  nodeId: string,
  failure: NodeFlowBatchFailure,
  now: number,
): NodeFlowBatchQueueState {
  return mapEntry(state, nodeId, (entry) => {
    if (entry.status === "succeeded" || entry.status === "failed") return entry;
    return failureEntry(entry, failure, now, state.retryLimit);
  });
}

/** Manually requeue a failed/queued entry so the next scheduler pass can submit it immediately. */
export function markNodeFlowBatchRetryNow(
  state: NodeFlowBatchQueueState,
  nodeId: string,
  now: number,
  confirmedEntry?: NodeFlowBatchEntry,
): NodeFlowBatchQueueState {
  return mapEntry(state, nodeId, (entry) => {
    if (entry.status !== "failed" && entry.status !== "queued") return entry;
    if (entry.status === "queued" && entry.nextAttemptAt === now) return entry;
    return {
      ...(confirmedEntry ?? entry),
      attempts: entry.attempts,
      status: "queued",
      nextAttemptAt: now,
      updatedAt: now,
    };
  });
}

function reconcileEntry(
  entry: NodeFlowBatchEntry,
  document: NodeFlowDocument,
  now: number,
  retryLimit: number,
  restoring: boolean,
): NodeFlowBatchEntry {
  if (entry.status === "succeeded") return entry;
  const targetedRun = entry.runId
    ? (document.runs.find((item) => item.id === entry.runId && item.nodeId === entry.nodeId) ??
      null)
    : (getNodeFlowRun(document, entry.nodeId) ?? null);
  const ignorePreExistingRun =
    entry.baselineRunId !== undefined &&
    targetedRun !== null &&
    targetedRun.id === entry.baselineRunId;
  const run = ignorePreExistingRun ? null : targetedRun;
  if (entry.status === "failed") {
    return restoring &&
      !entry.recovering &&
      entry.attempts > 0 &&
      !entry.taskId &&
      run?.status === "unknown" &&
      !run.taskId
      ? { ...entry, runId: run.id, recovering: true }
      : entry;
  }
  const rawLifecycle = getNodeFlowRunLifecycle(document, entry.nodeId);
  const lifecycle: NodeFlowRunLifecycle =
    run === null
      ? {
          ...rawLifecycle,
          run: null,
          kind: "idle",
          active: false,
          partial: false,
          error: null,
          errorCode: null,
        }
      : rawLifecycle.run?.id === run.id
        ? rawLifecycle
        : {
            ...rawLifecycle,
            run,
            kind:
              run.status === "succeeded"
                ? run.results.length > 0
                  ? "succeeded"
                  : "failed"
                : run.status,
            active: ["submitting", "unknown", "queued", "running"].includes(run.status),
            error: run.error ?? null,
            errorCode: run.errorCode ?? null,
          };

  if (lifecycle.kind === "succeeded" || lifecycle.kind === "partial") {
    return {
      ...acknowledgedEntry(entry),
      status: "succeeded",
      lastError: null,
      nextAttemptAt: null,
      taskId: run?.taskId ?? entry.taskId,
      ...(run?.id ? { runId: run.id } : {}),
    };
  }

  if (run?.status === "unknown" && !run.taskId) {
    if (entry.status === "queued") {
      if (!entry.runId && entry.attempts === 0) {
        return { ...entry, status: "failed", lastError: run.error ?? "" };
      }
      return entry.recovering ? entry : { ...entry, runId: run.id, recovering: true };
    }
    if (entry.status === "submitting" && !restoring) return entry;
    return failureEntry(
      entry,
      {
        unknownRunId: run.id,
        retryable: run.errorCode !== "QUOTE_CHANGED",
        error: run.error ?? entry.lastError ?? "",
      },
      now,
      retryLimit,
    );
  }

  if (entry.status === "queued") {
    if (lifecycle.active) {
      return {
        ...acknowledgedEntry(entry),
        status: "submitted",
        taskId: run?.taskId ?? entry.taskId,
        ...(run?.id ? { runId: run.id } : {}),
        nextAttemptAt: null,
      };
    }
    return entry;
  }

  // Local submitting/submitting-with-server-run entries follow the matched batch run.
  if (run && run.status === "failed") {
    const hasErrorCode = typeof run.errorCode === "string" && run.errorCode.trim().length > 0;
    const retryable =
      run.errorCode !== "QUOTE_CHANGED" &&
      (!run.taskId ||
        (hasErrorCode
          ? isNodeFlowBatchRetryableErrorCode(run.errorCode)
          : isNodeFlowBatchRetryableMessage(run.error)));
    return failureEntry(entry, { retryable, error: run.error ?? "" }, now, retryLimit);
  }
  if (run && run.status === "cancelled") {
    return failureEntry(
      entry,
      { retryable: false, error: run.error ?? "cancelled" },
      now,
      retryLimit,
    );
  }
  if (lifecycle.active) {
    if (entry.status === "submitting" && run?.taskId) {
      return {
        ...acknowledgedEntry(entry),
        status: "submitted",
        taskId: run.taskId,
        ...(run.id ? { runId: run.id } : {}),
      };
    }
    if (run?.taskId && entry.taskId !== run.taskId) {
      return {
        ...entry,
        taskId: run.taskId,
        ...(run.id ? { runId: run.id } : {}),
      };
    }
    return entry;
  }
  // Crash window: a `submitting` marker with no document run means the tab died between the
  // localStorage write and the run persistence. Recover it once the marker is older than the
  // safety threshold; a fresh in-flight submit is left alone to avoid duplicate provider tasks.
  if (
    entry.status === "submitting" &&
    now - (entry.updatedAt ?? 0) > NODE_FLOW_BATCH_STALE_SUBMIT_MS
  ) {
    return failureEntry(
      entry,
      { retryable: true, error: "stale submission recovered" },
      now,
      retryLimit,
    );
  }
  // No run and not active: keep the current status; a later poll or explicit retry resolves it
  // without double-submitting.
  return entry;
}

/**
 * Fold the document's latest runs into the queue: success/failure/active states, client-only submit
 * failures (no task id) and nodes deleted from the canvas. Returns the input by reference when no
 * entry changed.
 */
export function reconcileNodeFlowBatchQueue(
  state: NodeFlowBatchQueueState,
  document: NodeFlowDocument,
  now: number,
  restoring = false,
): NodeFlowBatchQueueState {
  const nodesById = new Map(document.nodes.map((node) => [node.id, node]));
  let changed = false;
  const entries: NodeFlowBatchEntry[] = [];
  for (const entry of state.entries) {
    if (!nodesById.has(entry.nodeId)) {
      changed = true;
      continue;
    }
    const next = reconcileEntry(entry, document, now, state.retryLimit, restoring);
    if (!next) continue;
    if (next !== entry) changed = true;
    entries.push(next);
  }
  return changed ? { ...state, entries } : state;
}

/** True while at least one entry still has work in flight or waiting (queued/submitting/submitted). */
export function hasNodeFlowBatchQueueInFlightWork(state: NodeFlowBatchQueueState): boolean {
  return state.entries.some(
    (entry) =>
      entry.status === "queued" || entry.status === "submitting" || entry.status === "submitted",
  );
}

/**
 * Restore a persisted queue after a page reload. The persisted state is first folded into the
 * current document. Drop terminal queues except those with a frozen request the user
 * can still recover manually.
 */
export function restoreNodeFlowBatchQueue(
  persisted: unknown,
  document: NodeFlowDocument,
  now: number,
): NodeFlowBatchQueueState | null {
  const parsed = parseNodeFlowBatchQueueState(persisted);
  if (!parsed) return null;
  const reconciled = reconcileNodeFlowBatchQueue(parsed, document, now, true);
  if (hasNodeFlowBatchQueueInFlightWork(reconciled)) return reconciled;
  return reconciled.entries.some(
    (entry) => entry.recovering && !checkNodeFlowBatchWork(document, entry),
  )
    ? { ...reconciled, running: false }
    : null;
}

/** Per-status counts for panel badges/progress. */
export function nodeFlowBatchQueueSummary(
  state: NodeFlowBatchQueueState,
): NodeFlowBatchQueueSummary {
  const summary: NodeFlowBatchQueueSummary = {
    queued: 0,
    submitting: 0,
    submitted: 0,
    succeeded: 0,
    failed: 0,
    total: state.entries.length,
  };
  for (const entry of state.entries) summary[entry.status] += 1;
  return summary;
}
