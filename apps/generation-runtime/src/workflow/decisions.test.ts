import { describe, expect, it } from "vitest";
import { PROVIDER_LANES } from "../config/provider-lanes";
import { MAX_PROVIDER_POLLS, PROVIDER_POLL_WAIT_MS, WORKFLOW_STEP_NAMES } from "./decisions";

describe("Workflow step identity", () => {
  it("keeps the safety ceiling beyond every persisted provider deadline", () => {
    const longestDeadline = Math.max(...PROVIDER_LANES.map((lane) => lane.providerDeadlineMs));
    expect(MAX_PROVIDER_POLLS * PROVIDER_POLL_WAIT_MS).toBeGreaterThan(longestDeadline);
  });

  it("keeps durable step names stable and deterministically padded", () => {
    expect({
      loadTask: WORKFLOW_STEP_NAMES.loadTask,
      prepareAttempt: WORKFLOW_STEP_NAMES.prepareAttempt,
      acquireLane: WORKFLOW_STEP_NAMES.acquireLane,
      markRunning: WORKFLOW_STEP_NAMES.markRunning,
      validateSubmission: WORKFLOW_STEP_NAMES.validateSubmission,
      submitProvider: WORKFLOW_STEP_NAMES.submitProvider,
      reconcileSubmission: WORKFLOW_STEP_NAMES.reconcileSubmission,
      persistSubmissionAccepted: WORKFLOW_STEP_NAMES.persistSubmissionAccepted,
      persistSubmissionUnknown: WORKFLOW_STEP_NAMES.persistSubmissionUnknown,
      cancelProvider: WORKFLOW_STEP_NAMES.cancelProvider,
      firstPreparePoll: WORKFLOW_STEP_NAMES.preparePoll(0),
      lastPreparePoll: WORKFLOW_STEP_NAMES.preparePoll(359),
      firstPoll: WORKFLOW_STEP_NAMES.pollProvider(0),
      lastPoll: WORKFLOW_STEP_NAMES.pollProvider(359),
      firstWait: WORKFLOW_STEP_NAMES.waitProvider(0),
      lastWait: WORKFLOW_STEP_NAMES.waitProvider(359),
      checkBeforeMaterialization: WORKFLOW_STEP_NAMES.checkBeforeMaterialization,
      materialize: WORKFLOW_STEP_NAMES.materialize,
      discardArtifacts: WORKFLOW_STEP_NAMES.discardArtifacts,
      settleSuccess: WORKFLOW_STEP_NAMES.settleSuccess,
      settleFailure: WORKFLOW_STEP_NAMES.settleFailure,
      settleCancellation: WORKFLOW_STEP_NAMES.settleCancellation,
      releaseLane: WORKFLOW_STEP_NAMES.releaseLane,
    }).toEqual({
      loadTask: "01-load-task",
      prepareAttempt: "02-prepare-attempt",
      acquireLane: "03-acquire-provider-lane",
      markRunning: "04-mark-running",
      validateSubmission: "05-validate-provider-submission",
      submitProvider: "05-submit-provider",
      reconcileSubmission: "06-reconcile-submission",
      persistSubmissionAccepted: "06-persist-submission-accepted",
      persistSubmissionUnknown: "06-persist-submission-unknown",
      cancelProvider: "04-cancel-provider",
      firstPreparePoll: "06-prepare-provider-poll-0000",
      lastPreparePoll: "06-prepare-provider-poll-0359",
      firstPoll: "07-poll-provider-0000",
      lastPoll: "07-poll-provider-0359",
      firstWait: "08-wait-provider-0000",
      lastWait: "08-wait-provider-0359",
      checkBeforeMaterialization: "09-check-before-materialization",
      materialize: "09-materialize-output",
      discardArtifacts: "10-discard-uncommitted-artifacts",
      settleSuccess: "10-finalize-success",
      settleFailure: "10-finalize-failure",
      settleCancellation: "10-finalize-cancellation",
      releaseLane: "11-release-provider-lane",
    });
  });
});
