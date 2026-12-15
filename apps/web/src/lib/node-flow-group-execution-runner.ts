import type {
  NodeFlowGroupExecutionPlan,
  NodeFlowGroupExecutionRunStatus,
  NodeFlowGroupExecutionStep,
  NodeFlowRequotes,
} from "./node-flow-group-execution";

/**
 * Pure async orchestration for a confirmed group execution (matrix OR06).
 *
 * The runner owns no React state and no network access: the page injects `run` (the existing
 * paid-submission path), `getStatus` (document polling), `sleep`, `isCancelled` and `onStep`, so
 * every branch here is testable with fake dependencies and can never submit work by itself.
 *
 * Semantics:
 * - Steps run in dependency order with bounded concurrency: a step starts only when every in-group
 *   generating upstream has finished successfully (or was already complete), and at most
 *   `concurrency` steps are in flight at once. A limiter can be shared so several groups running at
 *   the same time stay under one global cap.
 * - Steps that are already complete are skipped, which keeps the preflight cost total equal to what
 *   is actually spent.
 * - A step that fails, stays unknown, or times out never blocks independent siblings; only its
 *   dependants are reported as `blocked` and not started, so a partial failure never escalates
 *   spending. `retryNodeId` names the first failed step; a retry runs the plan again, which reruns
 *   every failed step and skips the completed ones.
 * - A submission that resolves without ever leaving "idle" is reported as a failed `notStarted`
 *   step instead of polling until the timeout (e.g. the user dismissed the first-purchase prompt).
 */

export type NodeFlowGroupExecutionRunnerOutcome =
  | "changed"
  | "stopped"
  | "completed"
  | "failed"
  | "timedOut"
  | "cancelled";

export type NodeFlowGroupExecutionStepResult =
  | "succeeded"
  | "skipped"
  | "changed"
  | "cancelUnavailable"
  | "cancelRequested"
  | "failed"
  | "unknown"
  | "timedOut"
  | "cancelled"
  /** Not started because an upstream step in the group did not succeed. */
  | "blocked";

export interface NodeFlowGroupExecutionStepOutcome {
  nodeId: string;
  result: NodeFlowGroupExecutionStepResult;
  runStatus: NodeFlowGroupExecutionRunStatus;
  /** Raw failure message or internal reason key ("notStarted"/"nodeRunning"/"nodeUnknown"/"upstreamFailed"). */
  error?: string;
}

export interface NodeFlowGroupExecutionRunnerResult {
  outcome: NodeFlowGroupExecutionRunnerOutcome;
  /** Outcomes observed so far, in completion order. Steps never reached (cancel) are absent. */
  steps: NodeFlowGroupExecutionStepOutcome[];
  /** First step (plan order) that failed/stayed unknown/timed out; null for completion/cancel. */
  failedNodeId: string | null;
  /** Every step that failed/stayed unknown/timed out, in plan order. */
  failedNodeIds: string[];
  /** Single step a retry should rerun, or null when there is nothing to retry. */
  retryNodeId: string | null;
}

/** UI-facing phase for the preflight dialog: runner outcomes plus running/idle bookends. */
export type NodeFlowGroupExecutionPhase = "idle" | "running" | NodeFlowGroupExecutionRunnerOutcome;

/** Immutable view the page hands to the dialog to render progress/failure/retry affordances. */
export interface NodeFlowGroupExecutionView {
  phase: NodeFlowGroupExecutionPhase;
  requotes?: NodeFlowRequotes;
  /** Steps whose submission is currently in flight. */
  activeNodeIds: readonly string[];
  /** First step that failed and can be retried on its own. */
  failedNodeId: string | null;
  /** Every step that failed, stayed unknown or timed out in the last run. */
  failedNodeIds: readonly string[];
  /** Steps that did not start because an upstream step did not succeed. */
  blockedNodeIds: readonly string[];
  cancelUnavailableNodeIds?: readonly string[];
  cancelRequestedNodeIds?: readonly string[];
  /** Steps finished so far (succeeded or skipped) out of all planned steps, for progress badges. */
  completedCount: number;
  totalCount: number;
  /**
   * Cost total frozen when the user confirmed. The live plan total shrinks as steps succeed, so
   * the dialog keeps showing the confirmed amount for the rest of the run.
   */
  confirmedTotalMicroUsd: number | null;
}

export type NodeFlowGroupExecutionStepUpdate = NodeFlowGroupExecutionStepOutcome;

/** What the guarded run path reports back: only `submitted` means a new run was really started. */
export interface NodeFlowGroupRunSubmission {
  runId?: string;
  status: "submitted" | "blocked" | "failed";
  errorCode?: string | null;
  error?: string;
}

export interface NodeFlowGroupExecutionRunnerDeps {
  /** Submits one node through the regular guarded run path. May be called concurrently. */
  run(nodeId: string, step: NodeFlowGroupExecutionStep): Promise<NodeFlowGroupRunSubmission>;
  checkStep?(step: NodeFlowGroupExecutionStep): "changed" | "missing" | null;
  stopResult?(nodeId: string): Promise<"cancelled" | "cancelUnavailable" | "cancelRequested">;
  /**
   * Id of the node's latest run record. Read before and after `run` so a `succeeded` status that
   * still belongs to the previous run is never mistaken for the result of this submission.
   */
  getRunId?(nodeId: string): string | null;
  /** Reads the current run status of one node from the live document. */
  getStatus(nodeId: string): NodeFlowGroupExecutionRunStatus;
  /**
   * Whether a node needs no run (succeeded and still holds result media). Defaults to
   * `getStatus(nodeId) === "succeeded"`; the page overrides it so cleared media runs again.
   */
  isComplete?(nodeId: string): boolean;
  sleep(ms: number): Promise<void>;
  isCancelled(): boolean;
  onStep?(update: NodeFlowGroupExecutionStepUpdate): void;
  /** Injectable clock for timeout tests; defaults to Date.now. */
  now?(): number;
}

export interface NodeFlowGroupExecutionRunnerOptions {
  /** Delay between status polls. Defaults to 2000ms. */
  pollIntervalMs?: number;
  /** Deadline for one node to reach a terminal status. Defaults to 15 minutes. */
  stepTimeoutMs?: number;
  /** Max steps in flight for this run. Ignored when `limiter` is given. Defaults to 4. */
  concurrency?: number;
  /** Shared limiter so several group runs stay under one global in-flight cap. */
  limiter?: NodeFlowConcurrencyLimiter;
  /** Aborted on cancel so steps still waiting for a slot stop waiting immediately. */
  signal?: AbortSignal;
  /**
   * Nodes the user explicitly chose to retry. Only for these may an `unknown` submission be
   * recovered through the regular run path, which reuses the frozen request and key instead of
   * starting a second paid task.
   */
  recoverUnknownNodeIds?: ReadonlySet<string>;
}

/**
 * Per-user budget on the API is 8 active (queued + running) generation tasks and 12 submissions per
 * minute (`maxActiveGenerationTasks`, `AI_GENERATION_LIMIT`). 4 in flight leaves headroom for
 * manual runs and stays well under both: typical image/video tasks last far longer than 5 s.
 */
export const NODE_FLOW_GROUP_EXECUTION_CONCURRENCY = 4;

export interface NodeFlowConcurrencyLimiter {
  /**
   * Resolves with a release function once a slot is free (release is idempotent). Rejects when the
   * signal aborts while still waiting, so a cancelled group never holds a queue place.
   */
  acquire(signal?: AbortSignal): Promise<() => void>;
}

export function createNodeFlowConcurrencyLimiter(max: number): NodeFlowConcurrencyLimiter {
  const limit = Math.max(1, Math.floor(max));
  let active = 0;
  const waiting: Array<() => void> = [];
  const grant = () => {
    active += 1;
    let released = false;
    return () => {
      if (released) return;
      released = true;
      active -= 1;
      waiting.shift()?.();
    };
  };
  return {
    acquire: (signal) =>
      new Promise<() => void>((resolve, reject) => {
        if (signal?.aborted) return reject(new Error("aborted"));
        if (active < limit) return resolve(grant());
        const entry = () => {
          signal?.removeEventListener("abort", onAbort);
          resolve(grant());
        };
        const onAbort = () => {
          const index = waiting.indexOf(entry);
          if (index >= 0) waiting.splice(index, 1);
          reject(new Error("aborted"));
        };
        signal?.addEventListener("abort", onAbort, { once: true });
        waiting.push(entry);
      }),
  };
}

const DEFAULT_POLL_INTERVAL_MS = 2_000;
const DEFAULT_STEP_TIMEOUT_MS = 15 * 60 * 1_000;

type StepResolution =
  | { kind: "succeeded" }
  | { kind: "skipped" }
  | { kind: "failed"; error: string }
  | { kind: "unknown" }
  | { kind: "timedOut" }
  | { kind: "cancelled" | "cancelUnavailable" | "cancelRequested" | "changed" }
  | { kind: "blocked" };

interface RunnerConfig {
  pollIntervalMs: number;
  stepTimeoutMs: number;
  now: () => number;
  limiter: NodeFlowConcurrencyLimiter;
  signal?: AbortSignal;
  recoverUnknownNodeIds?: ReadonlySet<string>;
}

/**
 * Runs the pending steps of one group plan in dependency order with bounded concurrency. The caller
 * has already confirmed the plan; this function never re-plans, reorders or mutates it.
 */
export async function runNodeFlowGroupExecution(
  plan: NodeFlowGroupExecutionPlan,
  deps: NodeFlowGroupExecutionRunnerDeps,
  options: NodeFlowGroupExecutionRunnerOptions = {},
): Promise<NodeFlowGroupExecutionRunnerResult> {
  const config = resolveConfig(deps, options);
  const result = createRunnerResult();
  const planIds = new Set(plan.steps.map((step) => step.nodeId));
  const finished = new Map<string, StepResolution>();
  const started = new Set<string>();
  const inFlight = new Map<string, Promise<void>>();

  let paused = false;
  const finish = (step: NodeFlowGroupExecutionStep, resolution: StepResolution) => {
    if (resolution.kind === "changed") paused = true;
    finished.set(step.nodeId, resolution);
    record(result, step, resolution, deps);
  };

  const launch = (step: NodeFlowGroupExecutionStep) => {
    started.add(step.nodeId);
    const task = (async () => {
      const validate = (): StepResolution | null => {
        const issue = paused ? "changed" : deps.checkStep?.(step);
        if (issue === "missing") return { kind: "failed", error: "missingReference" };
        return issue === "changed" ? { kind: "changed" } : null;
      };
      const issue = validate();
      if (issue) return finish(step, issue);
      // Skipping needs no slot: a complete step must never wait behind running ones.
      if (isStepComplete(step, deps)) return finish(step, { kind: "skipped" });
      let release: () => void;
      try {
        release = await config.limiter.acquire(config.signal);
      } catch {
        return finish(step, { kind: "cancelled" });
      }
      try {
        if (deps.isCancelled()) return finish(step, { kind: "cancelled" });
        const afterWait = validate();
        if (afterWait) return finish(step, afterWait);
        const allowUnknownRecovery = config.recoverUnknownNodeIds?.has(step.nodeId) ?? false;
        const resolution = await runStep(step, deps, config, { allowUnknownRecovery });
        if (resolution.kind === "cancelled" && deps.stopResult) {
          return finish(step, { kind: await deps.stopResult(step.nodeId) });
        }
        finish(step, resolution);
      } finally {
        release();
      }
    })()
      .catch((error: unknown) => {
        if (!finished.has(step.nodeId)) {
          finish(step, { kind: "failed", error: errorMessage(error) });
        }
      })
      .finally(() => {
        inFlight.delete(step.nodeId);
      });
    inFlight.set(step.nodeId, task);
  };

  const scheduleReady = () => {
    let progressed = true;
    while (progressed && !paused && !deps.isCancelled()) {
      progressed = false;
      for (const step of plan.steps) {
        if (paused) return;
        if (started.has(step.nodeId)) continue;
        const upstream = step.upstreamNodeIds.filter((nodeId) => planIds.has(nodeId));
        if (upstream.some((nodeId) => !finished.has(nodeId))) continue;
        const stopped = upstream.some((nodeId) => !isSatisfied(finished.get(nodeId)));
        if (stopped) {
          // Mark synchronously so dependants of this step cascade in the same pass.
          started.add(step.nodeId);
          finish(step, { kind: "blocked" });
          progressed = true;
          continue;
        }
        launch(step);
      }
    }
  };

  scheduleReady();
  while (inFlight.size > 0) {
    await Promise.race(inFlight.values());
    scheduleReady();
  }
  // Nothing is in flight and nothing is schedulable, yet steps remain (e.g. a cyclic plan handed in
  // directly): that is a failure, never a completed run.
  if (!paused && !deps.isCancelled()) {
    for (const step of plan.steps) {
      if (!finished.has(step.nodeId)) finish(step, { kind: "failed", error: "unschedulable" });
    }
  }
  return classifyRun(plan, result, finished, deps);
}

function isSatisfied(resolution: StepResolution | undefined): boolean {
  return resolution?.kind === "succeeded" || resolution?.kind === "skipped";
}

function isStepComplete(
  step: NodeFlowGroupExecutionStep,
  deps: NodeFlowGroupExecutionRunnerDeps,
): boolean {
  if (step.type !== "image" && step.type !== "video") return false;
  return deps.isComplete
    ? deps.isComplete(step.nodeId)
    : deps.getStatus(step.nodeId) === "succeeded";
}

function resolveConfig(
  deps: NodeFlowGroupExecutionRunnerDeps,
  options: NodeFlowGroupExecutionRunnerOptions,
): RunnerConfig {
  return {
    pollIntervalMs: Math.max(0, options.pollIntervalMs ?? DEFAULT_POLL_INTERVAL_MS),
    stepTimeoutMs: Math.max(0, options.stepTimeoutMs ?? DEFAULT_STEP_TIMEOUT_MS),
    now: deps.now ?? Date.now,
    signal: options.signal,
    recoverUnknownNodeIds: options.recoverUnknownNodeIds,
    limiter:
      options.limiter ??
      createNodeFlowConcurrencyLimiter(
        options.concurrency ?? NODE_FLOW_GROUP_EXECUTION_CONCURRENCY,
      ),
  };
}

function createRunnerResult(): NodeFlowGroupExecutionRunnerResult {
  return {
    outcome: "completed",
    steps: [],
    failedNodeId: null,
    failedNodeIds: [],
    retryNodeId: null,
  };
}

async function runStep(
  step: NodeFlowGroupExecutionStep,
  deps: NodeFlowGroupExecutionRunnerDeps,
  config: RunnerConfig,
  { allowUnknownRecovery }: { allowUnknownRecovery: boolean },
): Promise<StepResolution> {
  // The planner already blocks non-media members, so this is only a defensive guard: never hand a
  // text/audio node to the paid run path.
  if (step.type !== "image" && step.type !== "video") {
    return { kind: "failed", error: "unsupported" };
  }
  if (isStepComplete(step, deps)) return { kind: "skipped" };
  const initial = deps.getStatus(step.nodeId);
  // Do not compete with a run that is already in flight, and never let the group start a second
  // paid task over an unconfirmed submission; both need the user's explicit single-node retry.
  if (initial === "active") return { kind: "failed", error: "nodeRunning" };
  if (initial === "unknown" && !allowUnknownRecovery) {
    return { kind: "failed", error: "nodeUnknown" };
  }

  const baselineRunId = deps.getRunId?.(step.nodeId) ?? null;
  let submittedRunId: string | undefined;
  try {
    const submission = await deps.run(step.nodeId, step);
    submittedRunId = submission.runId;
    if (deps.isCancelled()) return { kind: "cancelled" };
    if (submission.errorCode === "changed" || submission.errorCode === "QUOTE_CHANGED")
      return { kind: "changed" };
    if (submission.errorCode === "missing") return { kind: "failed", error: "missingReference" };
    // A blocked/failed submission (dismissed purchase prompt, save conflict, validation error...)
    // started no new run, so whatever status the node shows is stale: never trust it.
    if (submission.status === "blocked") return { kind: "failed", error: "notStarted" };
    if (submission.status === "failed") {
      return { kind: "failed", error: submission.error ?? "runFailed" };
    }
  } catch (error) {
    return { kind: "failed", error: errorMessage(error) };
  }

  // The guarded run path applies the submitted task to the document before resolving, so an idle
  // status here means the submission never started (blocked prompt, conflict, early return...).
  let status = deps.getStatus(step.nodeId);
  if (status === "idle") {
    await deps.sleep(config.pollIntervalMs);
    if (deps.isCancelled()) return { kind: "cancelled" };
    status = deps.getStatus(step.nodeId);
    if (status === "idle") return { kind: "failed", error: "notStarted" };
  }

  const deadline = config.now() + config.stepTimeoutMs;
  while (status === "active") {
    if (deps.isCancelled()) return { kind: "cancelled" };
    if (config.now() >= deadline) return { kind: "timedOut" };
    await deps.sleep(config.pollIntervalMs);
    status = deps.getStatus(step.nodeId);
  }

  // A user cancellation may also surface as the run leaving the active status; never report the
  // stopped group as a fresh failure in that case.
  if (deps.isCancelled()) return { kind: "cancelled" };
  if (status === "succeeded") {
    // Recovery and an explicitly reconfirmed price both reuse the original run.
    // Require the accepted submission itself to match the rejected quote's key.
    const reconfirmed =
      initial === "failed" &&
      baselineRunId !== null &&
      step.requoteRunId === baselineRunId &&
      submittedRunId === baselineRunId;
    const sameRun = deps.getRunId !== undefined && deps.getRunId(step.nodeId) === baselineRunId;
    if (sameRun && initial !== "unknown" && !reconfirmed)
      return { kind: "failed", error: "notStarted" };
    // Succeeded without result media (e.g. cleared) is not a finished step for its dependants.
    if (!isStepComplete(step, deps)) return { kind: "failed", error: "noResult" };
    return { kind: "succeeded" };
  }
  if (status === "unknown") return { kind: "unknown" };
  if (status === "failed") return { kind: "failed", error: "runFailed" };
  return { kind: "failed", error: "notStarted" };
}

function record(
  result: NodeFlowGroupExecutionRunnerResult,
  step: NodeFlowGroupExecutionStep,
  resolution: StepResolution,
  deps: NodeFlowGroupExecutionRunnerDeps,
): void {
  const outcome = toStepOutcome(step, resolution, deps);
  result.steps.push(outcome);
  deps.onStep?.(outcome);
}

function toStepOutcome(
  step: NodeFlowGroupExecutionStep,
  resolution: StepResolution,
  deps: NodeFlowGroupExecutionRunnerDeps,
): NodeFlowGroupExecutionStepOutcome {
  switch (resolution.kind) {
    case "succeeded":
      return { nodeId: step.nodeId, result: "succeeded", runStatus: "succeeded" };
    case "skipped":
      return { nodeId: step.nodeId, result: "skipped", runStatus: "succeeded" };
    case "blocked":
      return {
        nodeId: step.nodeId,
        result: "blocked",
        runStatus: deps.getStatus(step.nodeId),
        error: "upstreamFailed",
      };
    case "unknown":
      return { nodeId: step.nodeId, result: "unknown", runStatus: "unknown" };
    case "timedOut":
      return { nodeId: step.nodeId, result: "timedOut", runStatus: deps.getStatus(step.nodeId) };
    case "changed":
    case "cancelUnavailable":
    case "cancelRequested":
    case "cancelled":
      return {
        nodeId: step.nodeId,
        result: resolution.kind,
        runStatus: deps.getStatus(step.nodeId),
      };
    case "failed":
      return {
        nodeId: step.nodeId,
        result: "failed",
        runStatus: deps.getStatus(step.nodeId),
        error: resolution.error,
      };
  }
}

/** Final classification of a full run: cancel wins, then any failure, then a timeout. */
function classifyRun(
  plan: NodeFlowGroupExecutionPlan,
  result: NodeFlowGroupExecutionRunnerResult,
  finished: ReadonlyMap<string, StepResolution>,
  deps: NodeFlowGroupExecutionRunnerDeps,
): NodeFlowGroupExecutionRunnerResult {
  const kinds = [...finished.values()].map((resolution) => resolution.kind);
  if (kinds.includes("cancelUnavailable") || kinds.includes("cancelRequested")) {
    result.outcome = "stopped";
    return result;
  }
  if (deps.isCancelled() || kinds.includes("cancelled")) {
    result.outcome = "cancelled";
    return result;
  }
  if (kinds.includes("changed")) {
    result.outcome = "changed";
    return result;
  }
  const failedIds = plan.steps
    .filter((step) => {
      const kind = finished.get(step.nodeId)?.kind;
      return kind === "failed" || kind === "unknown" || kind === "timedOut";
    })
    .map((step) => step.nodeId);
  if (failedIds.length === 0) return result;
  const onlyTimeouts = failedIds.every((nodeId) => finished.get(nodeId)?.kind === "timedOut");
  result.outcome = onlyTimeouts ? "timedOut" : "failed";
  result.failedNodeIds = failedIds;
  result.failedNodeId = failedIds[0] ?? null;
  result.retryNodeId = failedIds[0] ?? null;
  return result;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "runFailed";
}
