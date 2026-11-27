import { IMAGE_MODEL_REGISTRY, VIDEO_MODEL_REGISTRY } from "./config/model-registry";
import { TOOL_MODEL_REGISTRY } from "./config/tool-model-registry";

export const workerStages = [
  "load-task",
  "prepare-attempt",
  "prepare-inputs",
  "acquire-lane",
  "mark-running",
  "submission",
  "reconciliation",
  "poll-provider",
  "moderate-output",
  "materialization",
  "settlement",
  "release-lane",
  "workflow",
  "validate-media",
  "process-input",
  "process-result",
  "discard-media",
] as const;

export type WorkerStage = (typeof workerStages)[number];
export type ReportingService = "generation-runtime" | "media-processor";

export function knownWorkerModel(value: unknown): string | undefined {
  if (typeof value !== "string") return;
  if (
    [IMAGE_MODEL_REGISTRY, VIDEO_MODEL_REGISTRY, TOOL_MODEL_REGISTRY].some((registry) =>
      Object.hasOwn(registry, value),
    )
  )
    return value;
}

const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export interface WorkerFailure {
  service: ReportingService;
  stage: WorkerStage;
  taskId?: string;
  model?: string;
}

// Construct the entire envelope from allowlisted fields. Never pass an exception,
// request, breadcrumb, adapter output or ambient scope to the ingestion service.
export async function reportWorkerFailure(
  dsn: string | undefined,
  failure: WorkerFailure,
): Promise<void> {
  if (!dsn) return;
  try {
    const target = new URL(dsn);
    if (
      target.protocol !== "https:" ||
      !/^o\d+\.ingest(?:\.[a-z]+)?\.sentry\.io$/.test(target.hostname) ||
      target.port ||
      target.password ||
      target.search ||
      target.hash ||
      !/^[a-f0-9]{32}$/i.test(target.username) ||
      !/^\/\d+$/.test(target.pathname)
    )
      throw new Error("invalid DSN");

    const { service, stage } = failure;
    const taskId = failure.taskId && uuid.test(failure.taskId) ? failure.taskId : undefined;
    // Replays, materialization retries and numbered polls for a task/stage share an event ID.
    let eventId = crypto.randomUUID().replaceAll("-", "");
    if (taskId) {
      const digest = await crypto.subtle.digest(
        "SHA-256",
        new TextEncoder().encode([service, stage, taskId.toLowerCase()].join("/")),
      );
      eventId = Array.from(new Uint8Array(digest, 0, 16), (byte) =>
        byte.toString(16).padStart(2, "0"),
      ).join("");
    }
    const event = {
      event_id: eventId,
      timestamp: Date.now() / 1000,
      platform: "javascript",
      level: "error",
      environment: "production",
      message: `Berryon ${service} / ${stage}`,
      fingerprint: [service, stage],
      tags: { service, stage, model: knownWorkerModel(failure.model), task_id: taskId },
    };
    const response = await fetch(`${target.origin}/api${target.pathname}/envelope/`, {
      method: "POST",
      redirect: "manual",
      signal: AbortSignal.timeout(2000),
      headers: {
        "content-type": "application/x-sentry-envelope",
        "x-sentry-auth": `Sentry sentry_version=7, sentry_key=${target.username}`,
      },
      body: [JSON.stringify({ event_id: eventId }), '{"type":"event"}', JSON.stringify(event)].join(
        "\n",
      ),
    });
    if (!response.ok) throw new Error("ingest rejected");
  } catch {
    console.warn("worker_sentry_delivery_failed");
  }
}
