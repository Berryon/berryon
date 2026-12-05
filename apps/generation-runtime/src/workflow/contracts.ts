import type {
  ProviderLookupResult,
  ProviderSubmissionObservation,
  TaskStatus,
} from "@repo/generation-core";
import type { LayerMetadata, LayerRender } from "@repo/shared";
import type {
  OutputModerationPort,
  OutputModerationResult,
} from "../adapters/moderation/output-moderation";

export type WorkflowTaskRecord = {
  taskId: string;
  status: TaskStatus;
  provider: string;
  providerModel: string;
  requestPayload: unknown;
  stateVersion: number;
  cancellationRequestedAt: string | null;
  createdAt?: string;
  type?: "image_generate" | "video_generate" | "video_edit";
  executionPhase?: string | null;
  creditsReservationStatus?: string;
  errorCode?: string | null;
  deletedAt?: string | null;
};

export type PreparedAttempt = {
  attemptId: string;
  attemptNumber: number;
  submissionKey: string;
  providerEndpoint: string;
  inputFingerprint: string;
  providerRequestId: string | null;
  providerDeadlineAt: string;
  pollCount: number;
  status?: string;
  startedAt?: string | null;
  callbackRequestId?: string | null;
  providerOutputs?: readonly ProviderOutput[] | null;
  recoveryPending?: boolean;
};

export type ProviderOutput = {
  index: number;
  layerMetadata?: LayerMetadata;
} & (
  | { mediaType: "image" | "video"; sourceUrl: string; layerRender?: never }
  | { mediaType: "image"; sourceUrl?: never; layerRender: LayerRender }
);

export type ProviderStatusObservation =
  | { kind: "pending" }
  | { kind: "succeeded"; outputs: readonly ProviderOutput[] }
  | { kind: "failed"; errorCode: string; errorMessage: string };

export type MaterializedArtifactCover = {
  r2Key: string;
  mediaType: "image";
  width: number;
  height: number;
  fileSize: number;
  mimeType: "image/webp";
};

export type MaterializedArtifact = {
  r2Key: string;
  mediaType: "image" | "video";
  fileSize: number;
  mimeType: string;
  width?: number;
  height?: number;
  duration?: number;
  layerMetadata?: LayerMetadata;
  cover?: MaterializedArtifactCover;
};

export interface ProviderPort {
  readonly supportsIdempotencyKey: boolean;
  validateSubmission?(input: { task: WorkflowTaskRecord; attempt: PreparedAttempt }): Promise<void>;
  submit(input: {
    task: WorkflowTaskRecord;
    attempt: PreparedAttempt;
  }): Promise<ProviderSubmissionObservation>;
  lookup(input: {
    task: WorkflowTaskRecord;
    attempt: PreparedAttempt;
  }): Promise<ProviderLookupResult>;
  status(input: {
    task: WorkflowTaskRecord;
    attempt: PreparedAttempt;
  }): Promise<ProviderStatusObservation>;
  cancel(input: {
    task: WorkflowTaskRecord;
    attempt: PreparedAttempt;
  }): Promise<"cancelled" | "not_supported" | "unknown">;
}

export type LaneLease = {
  laneKey: string;
  attemptId: string;
  leaseToken: string;
  expiresAtMs: number;
};

export type LaneDecision =
  | { kind: "acquired"; lease: LaneLease }
  | { kind: "renewed"; lease: LaneLease }
  | { kind: "wait"; backoffMs: number }
  | { kind: "cancelled" };

export type PollPreparation =
  | {
      kind: "continue";
      task: WorkflowTaskRecord;
      attempt: PreparedAttempt;
      lease: LaneLease;
    }
  | {
      kind: "cancelled";
      task: WorkflowTaskRecord;
      attempt: PreparedAttempt;
    }
  | {
      kind: "deadline_exceeded";
      task: WorkflowTaskRecord;
      attempt: PreparedAttempt;
    };

export interface WorkflowStorePort {
  loadTask(taskId: string): Promise<WorkflowTaskRecord | null>;
  getLatestAttempt(taskId: string): Promise<PreparedAttempt | null>;
  prepareAttempt(task: WorkflowTaskRecord): Promise<PreparedAttempt>;
  acquireLane(
    task: WorkflowTaskRecord,
    attempt: PreparedAttempt,
    waitNumber: number,
  ): Promise<LaneDecision>;
  markRunning(task: WorkflowTaskRecord, attempt: PreparedAttempt): Promise<WorkflowTaskRecord>;
  recordSubmissionAccepted(
    task: WorkflowTaskRecord,
    attempt: PreparedAttempt,
    providerRequestId: string,
  ): Promise<PreparedAttempt>;
  markSubmissionUnknown(
    task: WorkflowTaskRecord,
    attempt: PreparedAttempt,
    reason: string,
  ): Promise<void>;
  preparePoll(
    task: WorkflowTaskRecord,
    attempt: PreparedAttempt,
    lease: LaneLease,
    pollNumber: number,
  ): Promise<PollPreparation>;
  releaseLane(lease: LaneLease): Promise<void>;
  recordProviderOutputs(
    task: WorkflowTaskRecord,
    attempt: PreparedAttempt,
    outputs: readonly ProviderOutput[],
  ): Promise<void>;
  markPhase(
    taskId: string,
    attemptId: string,
    phase: "materializing" | "finalizing",
  ): Promise<void>;
  deferRecovery(taskId: string, errorCode: string, errorMessage: string): Promise<void>;
}

export const PRE_SUBMISSION_FAILURE_MESSAGES = {
  generation_attempt_preparation_failed:
    "Generation could not be prepared. Your credits have been refunded.",
  generation_input_preparation_failed: "Image preparation failed. Your credits have been refunded.",
  generation_lane_admission_failed:
    "Generation could not enter the processing queue. Your credits have been refunded.",
  generation_start_failed: "Generation could not start. Your credits have been refunded.",
} as const;

export interface PreSubmissionFence {
  attemptId: string | null;
  expectedStateVersion: number;
  errorCode: keyof typeof PRE_SUBMISSION_FAILURE_MESSAGES;
}

export interface WorkflowFailure {
  taskId: string;
  errorCode: string;
  errorMessage: string;
  beforeSubmission?: PreSubmissionFence;
}

export interface WorkflowSettlementPort {
  timeout(taskId: string): Promise<WorkflowOutcome>;
  reconcileFailure(input: WorkflowFailure): Promise<WorkflowOutcome>;
  succeed(input: {
    task: WorkflowTaskRecord;
    attempt: PreparedAttempt;
    artifacts: readonly MaterializedArtifact[];
  }): Promise<WorkflowOutcome>;
  fail(input: {
    task: WorkflowTaskRecord;
    attempt: PreparedAttempt;
    errorCode: string;
    errorMessage: string;
  }): Promise<WorkflowOutcome>;
  cancel(input: { task: WorkflowTaskRecord; attempt: PreparedAttempt }): Promise<WorkflowOutcome>;
}

export type GenerationWorkflowPorts = {
  inputPreparer?: {
    prepare(task: WorkflowTaskRecord, attempt: PreparedAttempt): Promise<WorkflowTaskRecord>;
  };
  store: WorkflowStorePort;
  provider: ProviderPort;
  materializer: {
    reviewComposition?(
      input: {
        task: WorkflowTaskRecord;
        attempt: PreparedAttempt;
        outputs: readonly ProviderOutput[];
      },
      moderation: OutputModerationPort,
    ): Promise<{
      verdict: OutputModerationResult;
      reviewedDigests: Record<number, string>;
    }>;
    materialize(input: {
      task: WorkflowTaskRecord;
      attempt: PreparedAttempt;
      outputs: readonly ProviderOutput[];
      reviewedDigests?: Record<number, string>;
    }): Promise<readonly MaterializedArtifact[]>;
    discard(input: {
      taskId: string;
      attemptId: string;
      indexes: readonly number[];
    }): Promise<void>;
  };
  outputModeration: OutputModerationPort;
  settlement: WorkflowSettlementPort;
};

export type WorkflowOutcome = {
  taskId: string;
  status:
    | "succeeded"
    | "failed"
    | "cancelled"
    | "submission_unknown"
    | "submission_retry_required"
    | "recovery_pending";
  attemptId?: string;
  errorCode?: string;
};
