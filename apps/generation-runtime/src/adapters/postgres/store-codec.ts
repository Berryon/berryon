import type { TaskStatus } from "@repo/generation-core";
import type {
  LaneLease,
  PreparedAttempt,
  ProviderOutput,
  WorkflowTaskRecord,
} from "../../workflow/contracts";
import { isRecoverableDeliveryTimeout } from "../../workflow/delivery-policy";
import {
  buildProviderSubmissionInput as buildRoutedProviderSubmissionInput,
  type ProviderSubmissionInput,
} from "../provider-router";

export type TaskRow = {
  taskId: string;
  status: TaskStatus;
  provider: string;
  providerModel: string;
  requestPayload: unknown;
  stateVersion: number;
  cancellationRequestedAt: Date | string | null;
  providerRequestId: string | null;
  priority: number;
  createdAt: Date | string;
  type: "image_generate" | "video_generate" | "video_edit";
  executionPhase: string | null;
  creditsReservationStatus: "pending" | "reserved" | "consumed" | "refunded" | "failed";
  errorCode: string | null;
  deletedAt: Date | string | null;
};

export type AttemptRow = {
  attemptId: string;
  taskId: string;
  attemptNumber: number;
  submissionKey: string;
  provider: string;
  providerModel: string;
  providerEndpoint: string;
  inputFingerprint: string;
  status: string;
  providerRequestId: string | null;
  callbackRequestId: string | null;
  providerOutputs: readonly ProviderOutput[] | null;
  recoveryPending: boolean;
  startedAt: Date | string | null;
  providerDeadlineAt: Date | string;
  pollCount: number;
};

export type LeaseRow = {
  laneKey: string;
  taskId: string;
  attemptId: string;
  leaseToken: string;
  expiresAt: Date | string;
};

export function storeError(code: string): Error {
  const error = new Error(code);
  error.name = "GenerationRuntimeStoreError";
  return error;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

type CanonicalJson =
  | null
  | boolean
  | number
  | string
  | CanonicalJson[]
  | { [key: string]: CanonicalJson };

function canonicalize(value: unknown): CanonicalJson {
  if (value === null || typeof value === "boolean" || typeof value === "string") return value;
  if (typeof value === "number") {
    if (!Number.isFinite(value)) throw storeError("invalid_json_number");
    return value;
  }
  if (Array.isArray(value)) return value.map(canonicalize);
  const record = asRecord(value);
  if (!record) throw storeError("invalid_json_value");

  const sorted = Object.create(null) as { [key: string]: CanonicalJson };
  for (const key of Object.keys(record).sort()) {
    if (record[key] === undefined) throw storeError("invalid_json_value");
    sorted[key] = canonicalize(record[key]);
  }
  return sorted;
}

export function canonicalJson(value: unknown): string {
  return JSON.stringify(canonicalize(value));
}

export async function sha256Json(value: unknown): Promise<string> {
  const bytes = new TextEncoder().encode(canonicalJson(value));
  const digest = await globalThis.crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export function buildProviderSubmissionInput(task: WorkflowTaskRecord): ProviderSubmissionInput {
  try {
    return buildRoutedProviderSubmissionInput(task);
  } catch {
    throw storeError("invalid_generation_input");
  }
}

export function toDate(value: Date | string | number, code: string): Date {
  const date = value instanceof Date ? new Date(value.getTime()) : new Date(value);
  if (!Number.isFinite(date.getTime())) throw storeError(code);
  return date;
}

function toNullableIso(value: Date | string | null): string | null {
  return value === null ? null : toDate(value, "invalid_task_timestamp").toISOString();
}

export function toTask(row: TaskRow): WorkflowTaskRecord {
  return {
    taskId: row.taskId,
    status: row.status,
    provider: row.provider,
    providerModel: row.providerModel,
    requestPayload: row.requestPayload,
    stateVersion: row.stateVersion,
    cancellationRequestedAt: toNullableIso(row.cancellationRequestedAt),
    createdAt: toDate(row.createdAt, "invalid_task_timestamp").toISOString(),
    type: row.type,
    executionPhase: row.executionPhase,
    creditsReservationStatus: row.creditsReservationStatus,
    errorCode: row.errorCode,
    deletedAt: toNullableIso(row.deletedAt),
  };
}

export function toAttempt(row: AttemptRow): PreparedAttempt {
  return {
    attemptId: row.attemptId,
    attemptNumber: row.attemptNumber,
    submissionKey: row.submissionKey,
    providerEndpoint: row.providerEndpoint,
    inputFingerprint: row.inputFingerprint,
    providerRequestId: row.providerRequestId,
    callbackRequestId: row.callbackRequestId,
    providerOutputs: row.providerOutputs,
    recoveryPending: row.recoveryPending,
    status: row.status,
    startedAt: toNullableIso(row.startedAt),
    providerDeadlineAt: toDate(row.providerDeadlineAt, "invalid_attempt_deadline").toISOString(),
    pollCount: row.pollCount,
  };
}

export function toLease(row: LeaseRow): LaneLease {
  return {
    laneKey: row.laneKey,
    attemptId: row.attemptId,
    leaseToken: row.leaseToken,
    expiresAtMs: toDate(row.expiresAt, "invalid_lane_expiry").getTime(),
  };
}

export function isTerminalTask(status: TaskStatus): boolean {
  return status === "succeeded" || status === "failed" || status === "cancelled";
}

export function isTerminalAttempt(status: string): boolean {
  return status === "succeeded" || status === "failed" || status === "cancelled";
}

export function isCancellationRequested(task: TaskRow): boolean {
  return (
    task.cancellationRequestedAt !== null ||
    task.deletedAt !== null ||
    (isTerminalTask(task.status) && !isRecoverableDeliveryTimeout(task))
  );
}

export function assertAttempt(attempt: AttemptRow | null): AttemptRow {
  if (!attempt) throw storeError("workflow_attempt_not_found");
  return attempt;
}

export function assertWorkflowTask(task: TaskRow | null): TaskRow {
  if (!task) throw storeError("workflow_task_not_found");
  return task;
}
