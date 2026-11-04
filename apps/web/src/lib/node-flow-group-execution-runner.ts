import type {
  NodeFlowGroupExecutionPlan,
  NodeFlowGroupExecutionRunStatus,
  NodeFlowGroupExecutionStep,
} from "./node-flow-group-execution";

/**
 * Pure async orchestration for a confirmed group execution (matrix OR06).
 *
 * The runner owns no React state and no network access: the page injects `run` (the existing
 * paid-submission path), `getStatus` (document polling), `sleep`, `isCancelled` and `onStep`, so
 * every branch here is testable with fake dependencies and can never submit work by itself.
 *
 * Semantics:
 * - Steps run in the planner's dependency order; members that already succeeded are skipped, which
 *   keeps the preflight credit total equal to what is actually spent.
 * - A step that fails, stays unknown, or times out stops the group; later steps do not start so a
 *   partial failure never escalates spending. `retryNodeId` names the single step a retry action
 *   should rerun (see {@link retryNodeFlowGroupExecutionStep}).
 * - A submission that resolves without ever leaving "idle" is reported as a failed `notStarted`
 *   step instead of polling until the timeout (e.g. the user dismissed the first-purchase prompt).
 */

export type NodeFlowGroupExecutionRunnerOutcome = "completed" | "failed" | "timedOut" | "cancelled";

export type NodeFlowGroupExecutionStepResult =
  | "succeeded"
  | "skipped"
  | "failed"
  | "unknown"
  | "timedOut"
  | "cancelled";

export interface NodeFlowGroupExecutionStepOutcome {
  nodeId: string;
  result: NodeFlowGroupExecutionStepResult;
  runStatus: NodeFlowGroupExecutionRunStatus;
  /** Raw failure message or internal reason key ("notStarted"/"nodeRunning"/"nodeUnknown"). */
  error?: string;
}

export interface NodeFlowGroupExecutionRunnerResult {
  outcome: NodeFlowGroupExecutionRunnerOutcome;
  /** Outcomes observed so far, in execution order. Steps after a stop are absent. */
  steps: NodeFlowGroupExecutionStepOutcome[];
  /** Step that stopped the group (failure/unknown/timeout), never set for completion/cancel. */
  failedNodeId: string | null;
  /** Single step a retry should rerun, or null when there is nothing to retry. */
  retryNodeId: string | null;
}

/** UI-facing phase for the preflight dialog: runner outcomes plus running/idle bookends. */
export type NodeFlowGroupExecutionPhase = "idle" | "running" | NodeFlowGroupExecutionRunnerOutcome;

/** Immutable view the page hands to the dialog to render progress/failure/retry affordances. */
export interface NodeFlowGroupExecutionView {
  phase: NodeFlowGroupExecutionPhase;
  /** Step whose submission is currently in flight. */
  activeNodeId: string | null;
  /** Step that stopped the group and can be retried on its own. */
  failedNodeId: string | null;
  /**
   * Credit total frozen when the user confirmed. The live plan total shrinks as steps succeed, so
   * the dialog keeps showing the confirmed amount for the rest of the run.
   */
  confirmedTotalCredits: number | null;
}

export type NodeFlowGroupExecutionStepUpdate = NodeFlowGroupExecutionStepOutcome;

export interface NodeFlowGroupExecutionRunnerDeps {
  /** Submits one node through the regular guarded run path. Must not be called concurrently. */
  run(nodeId: string): Promise<void>;
  /** Reads the current run status of one node from the live document. */
  getStatus(nodeId: string): NodeFlowGroupExecutionRunStatus;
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
}

const DEFAULT_POLL_INTERVAL_MS = 2_000;
const DEFAULT_STEP_TIMEOUT_MS = 15 * 60 * 1_000;

type StepResolution =
  | { kind: "succeeded" }
  | { kind: "skipped" }
  | { kind: "failed"; error: string }
  | { kind: "unknown" }
  | { kind: "timedOut" }
  | { kind: "cancelled" };

interface RunnerConfig {
  pollIntervalMs: number;
  stepTimeoutMs: number;
  now: () => number;
}

/**
 * Runs the pending steps of one group plan in dependency order. The caller has already confirmed
 * the plan; this function never re-plans, reorders or mutates it.
 */
export async function runNodeFlowGroupExecution(
  plan: NodeFlowGroupExecutionPlan,
  deps: NodeFlowGroupExecutionRunnerDeps,
  options: NodeFlowGroupExecutionRunnerOptions = {},
): Promise<NodeFlowGroupExecutionRunnerResult> {
  const config = resolveConfig(deps, options);
  const result = createRunnerResult();
  for (const step of plan.steps) {
    if (deps.isCancelled()) return classifyCancellation(result);
    const resolution = await runStep(step, deps, config, { allowUnknownRecovery: false });
    record(result, step, resolution, deps);
    if (resolution.kind !== "succeeded" && resolution.kind !== "skipped") {
      return classifyStop(result, resolution);
    }
  }
  return result;
}

/**
 * Reruns exactly one step after a failed group run, without continuing with the remaining steps.
 * The caller decides whether to resume the rest of the group afterwards. Unlike the full runner,
 * this explicit user action may recover an `unknown` submission through the regular run path,
 * which reuses the frozen request and key instead of starting a second paid task.
 */
export async function retryNodeFlowGroupExecutionStep(
  plan: NodeFlowGroupExecutionPlan,
  nodeId: string,
  deps: NodeFlowGroupExecutionRunnerDeps,
  options: NodeFlowGroupExecutionRunnerOptions = {},
): Promise<NodeFlowGroupExecutionRunnerResult> {
  const step = plan.steps.find((item) => item.nodeId === nodeId);
  if (!step) throw new Error("groupExecutionUnknownStep");
  const config = resolveConfig(deps, options);
  const result = createRunnerResult();
  if (deps.isCancelled()) return classifyCancellation(result);
  const resolution = await runStep(step, deps, config, { allowUnknownRecovery: true });
  record(result, step, resolution, deps);
  if (resolution.kind === "succeeded" || resolution.kind === "skipped") return result;
  return classifyStop(result, resolution);
}

function resolveConfig(
  deps: NodeFlowGroupExecutionRunnerDeps,
  options: NodeFlowGroupExecutionRunnerOptions,
): RunnerConfig {
  return {
    pollIntervalMs: Math.max(0, options.pollIntervalMs ?? DEFAULT_POLL_INTERVAL_MS),
    stepTimeoutMs: Math.max(0, options.stepTimeoutMs ?? DEFAULT_STEP_TIMEOUT_MS),
    now: deps.now ?? Date.now,
  };
}

function createRunnerResult(): NodeFlowGroupExecutionRunnerResult {
  return { outcome: "completed", steps: [], failedNodeId: null, retryNodeId: null };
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
  const initial = deps.getStatus(step.nodeId);
  if (initial === "succeeded") return { kind: "skipped" };
  // Do not compete with a run that is already in flight, and never let the group start a second
  // paid task over an unconfirmed submission; both need the user's explicit single-node retry.
  if (initial === "active") return { kind: "failed", error: "nodeRunning" };
  if (initial === "unknown" && !allowUnknownRecovery) {
    return { kind: "failed", error: "nodeUnknown" };
  }

  try {
    await deps.run(step.nodeId);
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
  if (status === "succeeded") return { kind: "succeeded" };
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
    case "unknown":
      return { nodeId: step.nodeId, result: "unknown", runStatus: "unknown" };
    case "timedOut":
      return { nodeId: step.nodeId, result: "timedOut", runStatus: deps.getStatus(step.nodeId) };
    case "cancelled":
      return { nodeId: step.nodeId, result: "cancelled", runStatus: deps.getStatus(step.nodeId) };
    case "failed":
      return {
        nodeId: step.nodeId,
        result: "failed",
        runStatus: deps.getStatus(step.nodeId),
        error: resolution.error,
      };
  }
}

function classifyStop(
  result: NodeFlowGroupExecutionRunnerResult,
  resolution: Exclude<StepResolution, { kind: "succeeded" } | { kind: "skipped" }>,
): NodeFlowGroupExecutionRunnerResult {
  const nodeId = result.steps.at(-1)?.nodeId ?? null;
  if (resolution.kind === "cancelled") {
    result.outcome = "cancelled";
    return result;
  }
  result.outcome = resolution.kind === "timedOut" ? "timedOut" : "failed";
  result.failedNodeId = nodeId;
  result.retryNodeId = nodeId;
  return result;
}

function classifyCancellation(
  result: NodeFlowGroupExecutionRunnerResult,
): NodeFlowGroupExecutionRunnerResult {
  result.outcome = "cancelled";
  return result;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "runFailed";
}
