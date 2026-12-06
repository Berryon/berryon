import { IMAGE_MODEL_REGISTRY, VIDEO_MODEL_REGISTRY } from "./config/model-registry";
import { TOOL_MODEL_REGISTRY } from "./config/tool-model-registry";
import { MEDIA_CDN_HOSTS, type MediaCdnHost } from "./media-location";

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
export type WorkerFailureOrigin = "task" | "canary";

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
const releasePattern = /^[a-zA-Z0-9._+@-]{1,128}$/;

function knownCanaryHost(value: unknown): MediaCdnHost | undefined {
  if (typeof value !== "string") return;
  const normalized = value.trim().toLowerCase().replace(/\.$/, "");
  return (MEDIA_CDN_HOSTS as readonly string[]).find((host) => host === normalized) as
    | MediaCdnHost
    | undefined;
}

function safeRelease(value: unknown): string | undefined {
  if (typeof value !== "string") return;
  const trimmed = value.trim();
  return releasePattern.test(trimmed) ? trimmed : undefined;
}

function resolveTimestampMs(now: Date | number | undefined): number {
  if (now instanceof Date) {
    const ms = now.getTime();
    return Number.isFinite(ms) ? ms : Date.now();
  }
  if (typeof now === "number" && Number.isFinite(now)) {
    return now;
  }
  return Date.now();
}

async function deterministicEventId(parts: string[]): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(parts.join("/")));
  return Array.from(new Uint8Array(digest, 0, 16), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
}

export interface WorkerFailure {
  service: ReportingService;
  stage: WorkerStage;
  taskId?: string;
  model?: string;
  origin?: WorkerFailureOrigin;
  canaryHost?: string;
  release?: string;
  now?: Date | number;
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
    const origin: WorkerFailureOrigin =
      failure.origin === "canary" || failure.taskId === "media-input-canary" ? "canary" : "task";
    const timestampMs = resolveTimestampMs(failure.now);
    const validRelease = safeRelease(failure.release);
    const validCanaryHost = origin === "canary" ? knownCanaryHost(failure.canaryHost) : undefined;
    const taskId =
      origin === "task" && failure.taskId && uuid.test(failure.taskId) ? failure.taskId : undefined;

    let eventId: string;
    if (origin === "canary") {
      const hourBucket = Math.floor(timestampMs / 3_600_000);
      eventId = await deterministicEventId([
        service,
        "canary",
        stage,
        validCanaryHost ?? "unknown",
        String(hourBucket),
      ]);
    } else if (taskId) {
      // Replays, materialization retries and numbered polls for a task/stage share an event ID.
      eventId = await deterministicEventId([service, stage, taskId.toLowerCase()]);
    } else {
      eventId = crypto.randomUUID().replaceAll("-", "");
    }

    const fingerprint =
      origin === "canary"
        ? [service, "canary", stage, ...(validCanaryHost ? [validCanaryHost] : [])]
        : [service, stage];
    const tags =
      origin === "canary"
        ? {
            service,
            stage,
            origin: "canary" as const,
            canary_host: validCanaryHost,
            model: undefined,
          }
        : {
            service,
            stage,
            origin: "task" as const,
            model: knownWorkerModel(failure.model),
            task_id: taskId,
          };

    const event = {
      event_id: eventId,
      timestamp: timestampMs / 1000,
      platform: "javascript",
      level: "error",
      environment: "production",
      ...(validRelease ? { release: validRelease } : {}),
      message: `Berryon ${service} / ${stage}`,
      fingerprint,
      tags,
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
