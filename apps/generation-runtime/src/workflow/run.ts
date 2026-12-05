import { ApimartTransportError } from "../adapters/apimart/http";
import { needsInputPreparation } from "../adapters/media/input-preparer";
import { taskDeliverableRender, taskExactLogo } from "../adapters/media/materializer";
import {
  OUTPUT_BLOCKED_ERROR_CODE,
  OUTPUT_BLOCKED_ERROR_MESSAGE,
  type OutputModerationResult,
} from "../adapters/moderation/output-moderation";
import type {
  GenerationWorkflowPorts,
  LaneLease,
  MaterializedArtifact,
  PreparedAttempt,
  PreSubmissionFence,
  ProviderOutput,
  ProviderStatusObservation,
  WorkflowOutcome,
  WorkflowTaskRecord,
} from "./contracts";
import {
  decideAfterTaskLoad,
  decideProviderPoll,
  decideSubmission,
  MAX_PROVIDER_POLLS,
  PROVIDER_POLL_WAIT_MS,
  shouldCancelTask,
  WORKFLOW_STEP_NAMES,
} from "./decisions";
import {
  GENERATION_RECOVERY_WINDOW_MS,
  getGenerationDeliveryDeadline,
  isRecoverableDeliveryTimeout,
} from "./delivery-policy";
import type { GenerationWorkflowParams } from "./payload";
import {
  IDEMPOTENT_DATABASE_WRITE,
  IDEMPOTENT_EXTERNAL_WRITE,
  NO_RETRY_SIDE_EFFECT,
  RETRY_SAFE_DATABASE_READ,
  RETRY_SAFE_PROVIDER_READ,
} from "./step-policy";

export interface WorkflowStepRunner {
  do<T>(name: string, options: object, callback: () => Promise<T>): Promise<T>;
  recordFailureStage?(stage: "poll-provider" | "reconciliation" | "moderate-output"): void;
  sleep(name: string, duration: string | number): Promise<void>;
}

const MAX_LANE_WAITS = 120;

function classifyWorkflowError(error: unknown): string {
  if (
    error instanceof Error &&
    error.name === "GenerationRuntimeStoreError" &&
    /^[a-z0-9_]{1,120}$/.test(error.message)
  ) {
    return error.message;
  }
  if (error instanceof Error && error.message.includes("lane_lease_lost")) {
    return "lane_lease_lost";
  }
  if (
    error instanceof Error &&
    (UNVERIFIED_PROVIDER_FAILURES.has(error.message) ||
      error.message === "output_moderation_unavailable")
  )
    return error.message;
  return "unexpected_workflow_error";
}

const UNVERIFIED_PROVIDER_FAILURES = new Set([
  "provider_status_invalid",
  "provider_status_unknown",
  "provider_result_invalid",
]);

function requireVerifiedObservation(
  observation: ProviderStatusObservation,
  step: WorkflowStepRunner,
  stage: "poll-provider" | "reconciliation",
): void {
  if (observation.kind === "failed" && UNVERIFIED_PROVIDER_FAILURES.has(observation.errorCode)) {
    step.recordFailureStage?.(stage);
    throw new Error(observation.errorCode);
  }
}

async function releaseLane(
  step: WorkflowStepRunner,
  ports: GenerationWorkflowPorts,
  lease: LaneLease,
): Promise<void> {
  await step.do(WORKFLOW_STEP_NAMES.releaseLane, IDEMPOTENT_DATABASE_WRITE, () =>
    ports.store.releaseLane(lease),
  );
}

async function discardUncommittedArtifacts(
  step: WorkflowStepRunner,
  ports: GenerationWorkflowPorts,
  input: { taskId: string; attemptId: string; indexes: readonly number[] },
): Promise<void> {
  try {
    await step.do(WORKFLOW_STEP_NAMES.discardArtifacts, IDEMPOTENT_EXTERNAL_WRITE, () =>
      ports.materializer.discard(input),
    );
  } catch (error) {
    console.error(
      JSON.stringify({
        event: "generation_artifact_discard_failed",
        taskId: input.taskId,
        attemptId: input.attemptId,
        errorClass: error instanceof Error ? error.name : "UnknownError",
      }),
    );
  }
}

async function resolveOutputReview(
  step: WorkflowStepRunner,
  ports: GenerationWorkflowPorts,
  task: WorkflowTaskRecord,
  attempt: PreparedAttempt,
  moderation: OutputModerationResult,
  requireVerdict = false,
): Promise<WorkflowOutcome | undefined> {
  if (moderation.kind === "blocked") {
    // Alert for human review. The prompt is deliberately absent: the audit trail does not need to
    // copy offending material around, and this category has no minors signal to act on alone.
    console.error(
      JSON.stringify({
        event: "generation_output_blocked",
        taskId: task.taskId,
        attemptId: attempt.attemptId,
        verdict: moderation.verdict,
      }),
    );
    const outcome = await step.do(
      WORKFLOW_STEP_NAMES.settleFailure,
      IDEMPOTENT_DATABASE_WRITE,
      () =>
        ports.settlement.fail({
          task,
          attempt,
          errorCode: OUTPUT_BLOCKED_ERROR_CODE,
          errorMessage: OUTPUT_BLOCKED_ERROR_MESSAGE,
        }),
    );
    return outcome;
  }
  // A moderation outage must not silently serve unmoderated media, and must not stop every
  // generation either. Default is to continue (availability) and alert; set
  // GENERATION_OUTPUT_MODERATION_FAIL_CLOSED=1 to retain the result for a safe retry instead.
  if (moderation.kind === "unavailable" && moderation.reason !== "not_configured") {
    console.error(
      JSON.stringify({
        event: "generation_output_moderation_unavailable",
        taskId: task.taskId,
        reason: moderation.reason,
      }),
    );
    if (requireVerdict || process.env.GENERATION_OUTPUT_MODERATION_FAIL_CLOSED === "1") {
      step.recordFailureStage?.("moderate-output");
      throw new Error("output_moderation_unavailable");
    }
  }
}
function shouldDiscardArtifacts(outcome: WorkflowOutcome): boolean {
  return (
    outcome.status === "cancelled" ||
    (outcome.status === "failed" && outcome.errorCode !== "generation_delivery_timeout")
  );
}

function isLateRecovery(task: WorkflowTaskRecord): boolean {
  return (
    isRecoverableDeliveryTimeout(task) &&
    Boolean(task.createdAt) &&
    Date.now() < Date.parse(task.createdAt!) + GENERATION_RECOVERY_WINDOW_MS
  );
}

function isDeliveryExpired(task: WorkflowTaskRecord): boolean {
  return (
    !isLateRecovery(task) &&
    Boolean(task.createdAt) &&
    Date.now() >=
      getGenerationDeliveryDeadline(
        new Date(task.createdAt!),
        task.type ?? "image_generate",
        task.providerModel,
      ).getTime()
  );
}

function hasSubmissionStarted(attempt: PreparedAttempt): boolean {
  return Boolean(
    attempt.startedAt ||
      attempt.providerRequestId ||
      attempt.callbackRequestId ||
      attempt.providerOutputs ||
      (attempt.status && attempt.status !== "prepared"),
  );
}

async function settleCancellation(
  step: WorkflowStepRunner,
  ports: GenerationWorkflowPorts,
  task: Parameters<GenerationWorkflowPorts["settlement"]["cancel"]>[0]["task"],
  attempt: Parameters<GenerationWorkflowPorts["settlement"]["cancel"]>[0]["attempt"],
): Promise<WorkflowOutcome> {
  if (attempt.providerRequestId) {
    await step.do(WORKFLOW_STEP_NAMES.cancelProvider, RETRY_SAFE_PROVIDER_READ, async () => {
      await ports.provider.cancel({ task, attempt });
    });
  }
  const outcome = await step.do(
    WORKFLOW_STEP_NAMES.settleCancellation,
    IDEMPOTENT_DATABASE_WRITE,
    () => ports.settlement.cancel({ task, attempt }),
  );
  return outcome;
}

export async function runGenerationWorkflow(
  payload: unknown,
  instanceId: string,
  step: WorkflowStepRunner,
  ports: GenerationWorkflowPorts,
  parsePayload: (input: unknown) => GenerationWorkflowParams,
): Promise<WorkflowOutcome> {
  const params = parsePayload(payload);
  if (params.taskId !== instanceId) {
    throw new Error("workflow instance id must equal task id");
  }

  let cleanupCandidate:
    | { taskId: string; attemptId: string; indexes: readonly number[] }
    | undefined;
  let activeLease: LaneLease | undefined;
  const timeout = () =>
    step.do("10-finalize-delivery-timeout", IDEMPOTENT_DATABASE_WRITE, () =>
      ports.settlement.timeout(params.taskId),
    );

  // Capture the failed durable step only after its own retries have been exhausted.
  let beforeSubmission: PreSubmissionFence | undefined;
  function onPreSubmissionFailure(
    task: WorkflowTaskRecord,
    attempt: PreparedAttempt | null,
    errorCode: PreSubmissionFence["errorCode"],
  ) {
    return (error: unknown): never => {
      if (
        (!attempt || !hasSubmissionStarted(attempt)) &&
        (task.status === "queued" || task.status === "awaiting_submission")
      ) {
        beforeSubmission = {
          attemptId: attempt?.attemptId ?? null,
          expectedStateVersion: task.stateVersion,
          errorCode,
        };
      }
      throw error;
    };
  }

  try {
    const loadedTask = await step.do(WORKFLOW_STEP_NAMES.loadTask, RETRY_SAFE_DATABASE_READ, () =>
      ports.store.loadTask(params.taskId),
    );
    if (!loadedTask) throw new Error(`generation task ${params.taskId} was not found`);

    const loadDecision = decideAfterTaskLoad(loadedTask.status);
    if (loadDecision.kind === "terminal" && !isLateRecovery(loadedTask)) {
      return {
        taskId: params.taskId,
        status: loadDecision.status,
        errorCode: loadedTask.errorCode ?? undefined,
      };
    }
    if (shouldCancelTask(loadedTask)) {
      const attempt = await step.do(
        WORKFLOW_STEP_NAMES.prepareAttempt,
        IDEMPOTENT_DATABASE_WRITE,
        () => ports.store.prepareAttempt(loadedTask),
      );
      return settleCancellation(step, ports, loadedTask, attempt);
    }

    if (loadedTask.deletedAt) return { taskId: params.taskId, status: "cancelled" };
    if (isDeliveryExpired(loadedTask)) return timeout();
    const existingAttempt = await step.do("02-load-latest-attempt", RETRY_SAFE_DATABASE_READ, () =>
      ports.store.getLatestAttempt(params.taskId),
    );
    if (
      isLateRecovery(loadedTask) &&
      (!existingAttempt || !hasSubmissionStarted(existingAttempt))
    ) {
      return {
        taskId: params.taskId,
        status: "failed",
        errorCode: loadedTask.errorCode ?? undefined,
      };
    }
    const attempt: PreparedAttempt =
      existingAttempt ??
      (await step
        .do(WORKFLOW_STEP_NAMES.prepareAttempt, IDEMPOTENT_DATABASE_WRITE, () =>
          ports.store.prepareAttempt(loadedTask),
        )
        .catch(onPreSubmissionFailure(loadedTask, null, "generation_attempt_preparation_failed")));
    if (attempt.status && ["failed", "cancelled", "succeeded"].includes(attempt.status)) {
      return {
        taskId: params.taskId,
        attemptId: attempt.attemptId,
        status: loadDecision.kind === "terminal" ? loadDecision.status : "recovery_pending",
        errorCode: loadedTask.errorCode ?? undefined,
      };
    }
    const resuming = hasSubmissionStarted(attempt);
    if (
      resuming &&
      !attempt.providerRequestId &&
      !attempt.callbackRequestId &&
      !attempt.providerOutputs
    ) {
      await step.do(WORKFLOW_STEP_NAMES.persistSubmissionUnknown, IDEMPOTENT_DATABASE_WRITE, () =>
        ports.store.markSubmissionUnknown(loadedTask, attempt, "interrupted_submission"),
      );
      return { taskId: params.taskId, attemptId: attempt.attemptId, status: "submission_unknown" };
    }

    let providerTask = loadedTask;
    if (!resuming && needsInputPreparation(loadedTask)) {
      providerTask = await step
        .do("02-prepare-media-inputs", IDEMPOTENT_EXTERNAL_WRITE, () => {
          if (!ports.inputPreparer) throw new Error("Media input preparation is not configured");
          return ports.inputPreparer.prepare(loadedTask, attempt);
        })
        .catch(onPreSubmissionFailure(loadedTask, attempt, "generation_input_preparation_failed"));
    }

    let lease: LaneLease | undefined;
    for (let waitNumber = 0; waitNumber < MAX_LANE_WAITS; waitNumber += 1) {
      if (isDeliveryExpired(loadedTask)) return timeout();
      const lane = await step
        .do(
          `${WORKFLOW_STEP_NAMES.acquireLane}-${String(waitNumber).padStart(4, "0")}`,
          IDEMPOTENT_DATABASE_WRITE,
          () => ports.store.acquireLane(loadedTask, attempt, waitNumber),
        )
        .catch(onPreSubmissionFailure(loadedTask, attempt, "generation_lane_admission_failed"));
      if (lane.kind === "cancelled") {
        return settleCancellation(step, ports, loadedTask, attempt);
      }
      if (lane.kind === "acquired" || lane.kind === "renewed") {
        lease = lane.lease;
        break;
      }
      await step.sleep(
        `03-wait-provider-lane-${String(waitNumber).padStart(4, "0")}`,
        lane.backoffMs,
      );
    }
    if (!lease) {
      throw new Error("provider_lane_admission_pending");
    }
    activeLease = lease;

    if (isDeliveryExpired(loadedTask)) return timeout();
    const persistedRunningTask = resuming
      ? loadedTask
      : await step
          .do(WORKFLOW_STEP_NAMES.markRunning, IDEMPOTENT_DATABASE_WRITE, () =>
            ports.store.markRunning(loadedTask, attempt),
          )
          .catch(onPreSubmissionFailure(loadedTask, attempt, "generation_start_failed"));
    const runningTask = { ...persistedRunningTask, requestPayload: providerTask.requestPayload };
    const runningDecision = decideAfterTaskLoad(runningTask.status);
    if (runningDecision.kind === "terminal" && (!resuming || !isLateRecovery(runningTask))) {
      return {
        taskId: params.taskId,
        status: runningDecision.status,
        ...(runningTask.errorCode ? { errorCode: runningTask.errorCode } : {}),
      };
    }
    if (shouldCancelTask(runningTask)) {
      return settleCancellation(step, ports, runningTask, attempt);
    }

    let acceptedAttempt = attempt;
    let taskForFinalization = runningTask;
    if (!resuming) {
      if (ports.provider.validateSubmission) {
        try {
          await step.do(WORKFLOW_STEP_NAMES.validateSubmission, RETRY_SAFE_DATABASE_READ, () =>
            ports.provider.validateSubmission!({ task: runningTask, attempt }),
          );
        } catch {
          const outcome = await step.do(
            WORKFLOW_STEP_NAMES.settleFailure,
            IDEMPOTENT_DATABASE_WRITE,
            () =>
              ports.settlement.fail({
                task: runningTask,
                attempt,
                errorCode: "provider_submission_invalid",
                errorMessage: "Generation could not be submitted. Your credits have been refunded.",
              }),
          );
          return outcome;
        }
      }

      if (isDeliveryExpired(runningTask)) return timeout();
      const submitted = await step.do(
        WORKFLOW_STEP_NAMES.submitProvider,
        { ...NO_RETRY_SIDE_EFFECT, timeout: "80 seconds" },
        async () => {
          try {
            return await ports.provider.submit({ task: runningTask, attempt });
          } catch (error) {
            const reason =
              error instanceof ApimartTransportError ? error.reason : "transport_error";
            return { kind: "ambiguous" as const, reason };
          }
        },
      );

      acceptedAttempt = attempt;
      let providerRequestId: string | undefined;
      let lookup: Awaited<ReturnType<GenerationWorkflowPorts["provider"]["lookup"]>> | undefined;
      if (submitted.kind === "ambiguous") {
        console.log(
          JSON.stringify({
            event: "generation_submission_ambiguous",
            taskId: params.taskId,
            attemptId: attempt.attemptId,
            reason: submitted.reason,
          }),
        );
        lookup = await step.do(
          WORKFLOW_STEP_NAMES.reconcileSubmission,
          RETRY_SAFE_PROVIDER_READ,
          () => ports.provider.lookup({ task: runningTask, attempt }),
        );
      }

      const submissionDecision = decideSubmission(
        ports.provider.supportsIdempotencyKey,
        submitted,
        lookup,
      );
      if (
        submissionDecision.kind === "accepted" ||
        submissionDecision.kind === "reconcile_existing"
      ) {
        providerRequestId = submissionDecision.providerRequestId;
      } else if (
        submissionDecision.kind === "retry_same_submission_key" ||
        submissionDecision.kind === "await_reconciliation"
      ) {
        await step.do(WORKFLOW_STEP_NAMES.persistSubmissionUnknown, IDEMPOTENT_DATABASE_WRITE, () =>
          ports.store.markSubmissionUnknown(
            runningTask,
            attempt,
            submitted.kind === "ambiguous" ? submitted.reason : "submission_unconfirmed",
          ),
        );
        return {
          taskId: params.taskId,
          attemptId: attempt.attemptId,
          status: "submission_unknown",
        };
      } else {
        const rejection = submitted.kind === "rejected" ? submitted : undefined;
        const outcome = await step.do(
          WORKFLOW_STEP_NAMES.settleFailure,
          IDEMPOTENT_DATABASE_WRITE,
          () =>
            ports.settlement.fail({
              task: runningTask,
              attempt,
              errorCode: rejection?.errorCode ?? "provider_rejected",
              errorMessage: rejection?.errorMessage ?? "provider rejected the submission",
            }),
        );
        return outcome;
      }

      if (!providerRequestId) throw new Error("accepted provider submission has no request id");
      acceptedAttempt = await step.do(
        WORKFLOW_STEP_NAMES.persistSubmissionAccepted,
        IDEMPOTENT_DATABASE_WRITE,
        () => ports.store.recordSubmissionAccepted(runningTask, attempt, providerRequestId),
      );
    }

    let outputs = attempt.providerOutputs ?? undefined;
    if (!acceptedAttempt.providerRequestId && acceptedAttempt.callbackRequestId) {
      const candidate = {
        ...acceptedAttempt,
        providerRequestId: acceptedAttempt.callbackRequestId,
      };
      const verified = await step.do("06-verify-callback-task", RETRY_SAFE_PROVIDER_READ, () =>
        ports.provider.status({ task: runningTask, attempt: candidate }),
      );
      requireVerifiedObservation(verified, step, "reconciliation");
      acceptedAttempt = await step.do(
        WORKFLOW_STEP_NAMES.persistSubmissionAccepted,
        IDEMPOTENT_DATABASE_WRITE,
        () =>
          ports.store.recordSubmissionAccepted(runningTask, candidate, candidate.providerRequestId),
      );
      if (verified.kind === "failed") {
        return step.do(WORKFLOW_STEP_NAMES.settleFailure, IDEMPOTENT_DATABASE_WRITE, () =>
          ports.settlement.fail({
            task: runningTask,
            attempt: acceptedAttempt,
            errorCode: verified.errorCode,
            errorMessage: verified.errorMessage,
          }),
        );
      }
      if (verified.kind === "succeeded") outputs = verified.outputs;
    }

    for (let pollNumber = 0; !outputs && pollNumber < MAX_PROVIDER_POLLS; pollNumber += 1) {
      if (isDeliveryExpired(taskForFinalization)) return timeout();
      const pollLease: LaneLease = activeLease;
      const poll = await step.do(
        WORKFLOW_STEP_NAMES.preparePoll(pollNumber),
        IDEMPOTENT_DATABASE_WRITE,
        () => ports.store.preparePoll(runningTask, acceptedAttempt, pollLease, pollNumber),
      );
      if (poll.kind === "cancelled") {
        return settleCancellation(step, ports, poll.task, poll.attempt);
      }
      if (poll.kind === "deadline_exceeded") {
        if (isDeliveryExpired(poll.task)) return timeout();
        throw new Error("provider_deadline_exceeded");
      }
      taskForFinalization = poll.task;
      acceptedAttempt = poll.attempt;
      activeLease = poll.lease;

      const observation = await step.do(
        WORKFLOW_STEP_NAMES.pollProvider(pollNumber),
        RETRY_SAFE_PROVIDER_READ,
        () => ports.provider.status({ task: poll.task, attempt: poll.attempt }),
      );
      requireVerifiedObservation(observation, step, "poll-provider");
      const pollDecision = decideProviderPoll(observation, PROVIDER_POLL_WAIT_MS);
      if (pollDecision.kind === "succeeded") {
        outputs = pollDecision.outputs;
        break;
      }
      if (pollDecision.kind === "failed") {
        const outcome = await step.do(
          WORKFLOW_STEP_NAMES.settleFailure,
          IDEMPOTENT_DATABASE_WRITE,
          () =>
            ports.settlement.fail({
              task: poll.task,
              attempt: poll.attempt,
              errorCode: pollDecision.errorCode,
              errorMessage: pollDecision.errorMessage,
            }),
        );
        return outcome;
      }
      await step.sleep(WORKFLOW_STEP_NAMES.waitProvider(pollNumber), pollDecision.waitMs);
    }

    if (!outputs) {
      throw new Error("provider_polling_budget_exhausted");
    }
    const providerOutputs: readonly ProviderOutput[] = outputs;
    await step.do("09-persist-provider-outputs", IDEMPOTENT_DATABASE_WRITE, () =>
      ports.store.recordProviderOutputs(taskForFinalization, acceptedAttempt, providerOutputs),
    );

    const taskBeforeMaterialization = await step.do(
      WORKFLOW_STEP_NAMES.checkBeforeMaterialization,
      RETRY_SAFE_DATABASE_READ,
      () => ports.store.loadTask(params.taskId),
    );
    if (!taskBeforeMaterialization) {
      throw new Error(`generation task ${params.taskId} disappeared before materialization`);
    }
    if (shouldCancelTask(taskBeforeMaterialization)) {
      return settleCancellation(step, ports, taskBeforeMaterialization, acceptedAttempt);
    }
    if (taskBeforeMaterialization.deletedAt) return { taskId: params.taskId, status: "cancelled" };
    const materializationDecision = decideAfterTaskLoad(taskBeforeMaterialization.status);
    if (materializationDecision.kind === "terminal" && !isLateRecovery(taskBeforeMaterialization)) {
      return {
        taskId: params.taskId,
        status: materializationDecision.status,
        errorCode: taskBeforeMaterialization.errorCode ?? undefined,
      };
    }
    if (isDeliveryExpired(taskBeforeMaterialization)) return timeout();
    taskForFinalization = taskBeforeMaterialization;

    // Gate before materialization: a blocked result is never downloaded, never written to R2 and
    // never served, and the task fails with its credits refunded. See the port for why this only
    // flags for review instead of banning.
    const moderation = await step.do(
      WORKFLOW_STEP_NAMES.moderateOutput,
      RETRY_SAFE_PROVIDER_READ,
      () => ports.outputModeration.review({ outputs: outputs ?? [] }),
    );
    const baseOutcome = await resolveOutputReview(
      step,
      ports,
      taskForFinalization,
      acceptedAttempt,
      moderation,
    );
    if (baseOutcome) return baseOutcome;

    cleanupCandidate = {
      taskId: taskForFinalization.taskId,
      attemptId: acceptedAttempt.attemptId,
      indexes: (outputs ?? []).map((output) => output.index),
    };
    await step.do("09-mark-materializing", IDEMPOTENT_DATABASE_WRITE, () =>
      ports.store.markPhase(params.taskId, acceptedAttempt.attemptId, "materializing"),
    );
    let reviewedDigests: Record<number, string> | undefined;
    const render = taskDeliverableRender(taskForFinalization);
    let artifacts: readonly MaterializedArtifact[];
    let inMaterializer = true;
    try {
      if (taskExactLogo(taskForFinalization) || render) {
        const review = await step.do(
          WORKFLOW_STEP_NAMES.reviewComposition,
          IDEMPOTENT_EXTERNAL_WRITE,
          () => {
            if (!ports.materializer.reviewComposition)
              throw new Error("Missing composition reviewer");
            return ports.materializer.reviewComposition(
              {
                task: taskForFinalization,
                attempt: acceptedAttempt,
                outputs: providerOutputs,
              },
              ports.outputModeration,
            );
          },
        );
        inMaterializer = false;
        const outcome = await resolveOutputReview(
          step,
          ports,
          taskForFinalization,
          acceptedAttempt,
          review.verdict,
          true,
        );
        if (outcome) {
          if (shouldDiscardArtifacts(outcome))
            await discardUncommittedArtifacts(step, ports, cleanupCandidate);
          return outcome;
        }
        reviewedDigests = review.reviewedDigests;
      }
      inMaterializer = true;
      artifacts = await step.do(
        reviewedDigests
          ? WORKFLOW_STEP_NAMES.materializeComposition
          : WORKFLOW_STEP_NAMES.materialize,
        IDEMPOTENT_EXTERNAL_WRITE,
        () =>
          ports.materializer.materialize({
            task: taskForFinalization,
            attempt: acceptedAttempt,
            outputs: providerOutputs,
            ...(reviewedDigests ? { reviewedDigests } : {}),
          }),
      );
    } catch (error) {
      if (isDeliveryExpired(taskForFinalization)) return timeout();
      if (render && inMaterializer) {
        const outcome = await step.do(
          WORKFLOW_STEP_NAMES.settleFailure,
          IDEMPOTENT_DATABASE_WRITE,
          () =>
            ports.settlement.fail({
              task: taskForFinalization,
              attempt: acceptedAttempt,
              errorCode: "deliverable_render_failed",
              errorMessage: "The approved composition could not be materialized.",
            }),
        );
        if (shouldDiscardArtifacts(outcome))
          await discardUncommittedArtifacts(step, ports, cleanupCandidate);
        return outcome;
      }
      throw error;
    }
    if (isDeliveryExpired(taskForFinalization)) return timeout();
    await step.do("10-mark-finalizing", IDEMPOTENT_DATABASE_WRITE, () =>
      ports.store.markPhase(params.taskId, acceptedAttempt.attemptId, "finalizing"),
    );
    const outcome = await step.do(
      WORKFLOW_STEP_NAMES.settleSuccess,
      IDEMPOTENT_DATABASE_WRITE,
      () =>
        ports.settlement.succeed({
          task: taskForFinalization,
          attempt: acceptedAttempt,
          artifacts,
        }),
    );
    if (shouldDiscardArtifacts(outcome)) {
      await discardUncommittedArtifacts(step, ports, cleanupCandidate);
    }
    return outcome;
  } catch (error) {
    const outcome = await step.do(
      WORKFLOW_STEP_NAMES.reconcileFailure,
      IDEMPOTENT_DATABASE_WRITE,
      () =>
        ports.settlement.reconcileFailure({
          taskId: params.taskId,
          errorCode: classifyWorkflowError(error),
          ...(beforeSubmission ? { beforeSubmission } : {}),
          errorMessage: "Generation delivery is being recovered after a temporary interruption.",
        }),
    );
    if (cleanupCandidate && shouldDiscardArtifacts(outcome)) {
      await discardUncommittedArtifacts(step, ports, cleanupCandidate);
    }
    return outcome;
  } finally {
    if (activeLease) {
      try {
        await releaseLane(step, ports, activeLease);
      } catch {
        // Lease expiry is the fallback; cleanup failure must not replace a committed outcome.
        console.error(
          JSON.stringify({ event: "generation_lane_release_failed", taskId: params.taskId }),
        );
      }
    }
  }
}
