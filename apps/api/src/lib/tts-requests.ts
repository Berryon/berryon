/**
 * Admit replay, budget and quota before calling fal. Admission and completion lock the owner
 * row first to serialize quota with other uploads (F7). Each attempt holds a last_attempt_at
 * lease (R1). Save the audio URL to retry storage without paying for synthesis again (R2).
 */

import { createHash, randomUUID } from "node:crypto";
import {
  type AudioClipRequest,
  SIGNUP_BONUS_MICRO_USD,
  type TtsGenerateResult,
  type TtsModelId,
} from "@repo/shared";
import { and, eq, or, type SQL, type SQLWrapper, sql } from "drizzle-orm";
import { getDb } from "../db";
import { assets, ttsRequests, user } from "../db/schema";
import { chargeUsageAllowingNegative } from "./balance-service";
import { assetOwnerValues } from "./library-scope";
import { resolveStoredMediaUrl } from "./media-url";
import { checkWorkspaceStorageQuota, incrementAssetStorageUsage } from "./storage-service";

type DbTransactionCallback = Parameters<ReturnType<typeof getDb>["transaction"]>[0];

/** The transactional database handle the route passes to the admission/completion helpers. */
export type TtsDbTransaction = Parameters<DbTransactionCallback>[0];

/**
 * Reserve roughly 4 KB per character, clamped to at least 512 KB and at most the 10 MB
 * download limit. Finalization checks quota again using the actual WAV size.
 */
const TTS_ESTIMATED_BYTES_PER_CHAR = 4 * 1024;
const TTS_ESTIMATE_MIN_BYTES = 512 * 1024;
const TTS_ESTIMATE_MAX_BYTES = 10 * 1024 * 1024;

/** An attempt lease younger than this belongs to an in-flight attempt; older leases are stale. */
export const TTS_PENDING_STALE_MS = 2 * 60 * 1000;

/** Provider calls per logical request: first attempt + two retries. */
export const TTS_MAX_ATTEMPTS = 3;

export interface TtsBudgetLimits {
  maxInFlight: number;
  perMinute: number;
  perHour: number;
  perDay: number;
}

/** Free signup-bonus tier (`maxInFlight < perMinute < perHour < perDay` so every window is reachable). */
export const DEFAULT_TTS_BUDGET_LIMITS: TtsBudgetLimits = {
  maxInFlight: 4,
  perMinute: 30,
  perHour: 45,
  perDay: 60,
};

const TTS_MINUTE_LIMITED_MESSAGE = "Too many voiceover requests. Please try again in a minute.";
const TTS_HOUR_LIMITED_MESSAGE = "Hourly voiceover limit reached. Please try again later.";
const TTS_DAY_LIMITED_MESSAGE = "Daily voiceover limit reached. Please try again later.";

function readPositiveInt(value: string | undefined, fallback: number): number {
  if (!value) return fallback;
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

/**
 * Budget windows are environment-tunable so a deployment can lower the free TTS ceiling without a
 * code change. Invalid or missing values fall back to the documented defaults.
 */
export function getTtsBudgetLimits(env: NodeJS.ProcessEnv = process.env): TtsBudgetLimits {
  return {
    maxInFlight: DEFAULT_TTS_BUDGET_LIMITS.maxInFlight,
    perMinute: readPositiveInt(env.TTS_RATE_LIMIT_MINUTE, DEFAULT_TTS_BUDGET_LIMITS.perMinute),
    perHour: readPositiveInt(env.TTS_RATE_LIMIT_HOUR, DEFAULT_TTS_BUDGET_LIMITS.perHour),
    perDay: readPositiveInt(env.TTS_DAILY_LIMIT, DEFAULT_TTS_BUDGET_LIMITS.perDay),
  };
}

export function resolveTtsUserBudgetLimits(
  owner: Pick<typeof user.$inferSelect, "role" | "hasPurchased" | "balanceMicroUsd">,
  billingApplies: boolean,
  env: NodeJS.ProcessEnv = process.env,
): TtsBudgetLimits {
  if (owner.role === "admin") {
    return {
      maxInFlight: 8,
      perMinute: readPositiveInt(env.TTS_ADMIN_RATE_LIMIT_MINUTE, 120),
      perHour: readPositiveInt(env.TTS_ADMIN_RATE_LIMIT_HOUR, 2000),
      perDay: Infinity,
    };
  }
  if (owner.hasPurchased || owner.balanceMicroUsd > SIGNUP_BONUS_MICRO_USD || !billingApplies) {
    return {
      maxInFlight: 6,
      perMinute: readPositiveInt(env.TTS_PAID_RATE_LIMIT_MINUTE, 60),
      perHour: readPositiveInt(env.TTS_PAID_RATE_LIMIT_HOUR, 600),
      perDay: readPositiveInt(env.TTS_PAID_DAILY_LIMIT, 3000),
    };
  }
  return getTtsBudgetLimits(env);
}

/** Canonical digest of a synthesis payload so a requestKey retry cannot switch models or scripts. */
export function computeTtsPayloadHash(
  payload:
    | {
        model: string;
        voiceId: string;
        speed: number;
        text: string;
      }
    | AudioClipRequest,
): string {
  return createHash("sha256")
    .update(
      JSON.stringify(
        "durationSeconds" in payload
          ? [
              payload.model,
              payload.durationSeconds,
              payload.model === "music" && payload.instrumental,
              payload.text,
            ]
          : [payload.model, payload.voiceId, payload.speed, payload.text],
      ),
    )
    .digest("hex")
    .slice(0, 24);
}

/**
 * Encodes the logical `requestKey`, billed micro-USD quote, and payload hash into the existing
 * `tts_requests.request_key` column without requiring a database schema migration.
 */
export function encodeTtsStoredRequestKey(
  rawKey: string,
  chargeMicroUsd: number,
  payloadHash = "",
): string {
  return `v1:${encodeURIComponent(rawKey)}:${chargeMicroUsd}:${payloadHash}`;
}

export function decodeTtsStoredRequestKey(storedKey: string): {
  rawKey: string;
  chargeMicroUsd: number | null;
  payloadHash: string;
} {
  if (!storedKey.startsWith("v1:")) {
    return { rawKey: storedKey, chargeMicroUsd: null, payloadHash: "" };
  }
  const parts = storedKey.split(":");
  if (parts.length < 3 || parts.length > 4) {
    return { rawKey: storedKey, chargeMicroUsd: null, payloadHash: "" };
  }
  const encodedRaw = parts[1] ?? "";
  const chargeRaw = parts[2] ?? "";
  const hash = parts[3] ?? "";
  let rawKey = encodedRaw;
  try {
    rawKey = decodeURIComponent(encodedRaw);
  } catch {
    rawKey = encodedRaw;
  }
  const parsedCharge = /^\d+$/.test(chargeRaw) ? Number.parseInt(chargeRaw, 10) : Number.NaN;
  const chargeMicroUsd =
    Number.isSafeInteger(parsedCharge) && parsedCharge >= 0 ? parsedCharge : null;
  return { rawKey, chargeMicroUsd, payloadHash: hash };
}

/** Storage bytes reserved during admission for a script of `textLength` characters. */
export function estimateTtsStorageBytes(textLength: number): number {
  const estimated = textLength * TTS_ESTIMATED_BYTES_PER_CHAR;
  return Math.min(TTS_ESTIMATE_MAX_BYTES, Math.max(TTS_ESTIMATE_MIN_BYTES, estimated));
}

export interface TtsAdmissionInput {
  flowRequestId?: string;
  clip?: boolean;
  approvedMicroUsd?: number;
  userId: string;
  requestKey: string;
  estimatedBytes: number;
  chargeMicroUsd: number;
  payloadHash?: string;
  now?: Date;
}

export type TtsAdmissionResult =
  | {
      kind: "admitted";
      requestId: string;
      attemptCount: number;
      /**
       * Provider audio URL recovered from an earlier attempt. When set the route must NOT call
       * the provider again: synthesis already succeeded, so only download / R2 / save are retried.
       */
      providerAudioUrl: string | null;
    }
  | { kind: "replay"; result: TtsGenerateResult }
  | { kind: "payload-mismatch" }
  | { kind: "quote-changed" }
  | { kind: "unauthorized" }
  | { kind: "in-progress" }
  | { kind: "asset-missing" }
  | { kind: "attempts-exhausted" }
  | { kind: "submit-unknown" }
  | {
      kind: "rate-limited";
      message: string;
      window: "in-flight" | "minute" | "hour" | "day";
      retryAfterSeconds: number;
    }
  | { kind: "insufficient-balance"; requiredMicroUsd: number; balanceMicroUsd: number }
  | { kind: "insufficient-storage"; currentBytes: number; limitBytes: number };

type TtsRequestRow = typeof ttsRequests.$inferSelect;

interface ReplayAssetRow {
  id: string;
  r2Url: string | null;
  title: string;
  mimeType: string | null;
  duration: number | null;
}

async function loadReplayResult(
  tx: TtsDbTransaction,
  assetId: string | null,
  expectedKey?: string,
): Promise<TtsGenerateResult | null> {
  if (!assetId) return null;
  const [asset] = await tx
    .select({
      id: assets.id,
      r2Url: assets.r2Url,
      title: assets.title,
      mimeType: assets.mimeType,
      duration: assets.duration,
    })
    .from(assets)
    .where(and(eq(assets.id, assetId), expectedKey ? eq(assets.r2Key, expectedKey) : undefined))
    .limit(1);
  if (!asset) return null;
  const replay: ReplayAssetRow = asset;
  return {
    assetId: replay.id,
    url: replay.r2Url ? resolveStoredMediaUrl(replay.r2Url) : "",
    title: replay.title,
    mimeType: replay.mimeType ?? "audio/wav",
    durationSeconds: replay.duration,
  };
}

/** A locking read waits for an in-flight commit before any attempted object cleanup. */
export async function reconcileTtsUpload(userId: string, requestId: string, key: string) {
  return getDb().transaction(async (tx) => {
    await tx.execute(sql`SET LOCAL lock_timeout = '5s'`);
    const [request] = await tx
      .select({ status: ttsRequests.status, assetId: ttsRequests.assetId })
      .from(ttsRequests)
      .where(and(eq(ttsRequests.userId, userId), eq(ttsRequests.id, requestId)))
      .for("update");
    if (!request) return null;
    if (request.status !== "succeeded") return { status: request.status };
    return { status: request.status, result: await loadReplayResult(tx, request.assetId, key) };
  });
}

/** All statuses count toward spending limits. Only live pending leases consume concurrency. */
async function readRecentTtsCounts(tx: TtsDbTransaction, userId: string, now: Date) {
  const clock = sql`${now.toISOString()}::timestamptz`;
  const minute = sql`${ttsRequests.createdAt} >= ${clock} - interval '1 minute'`;
  const hour = sql`${ttsRequests.createdAt} >= ${clock} - interval '1 hour'`;
  const day = sql`${ttsRequests.createdAt} >= ${clock} - interval '1 day'`;
  const active = sql`${ttsRequests.status} = 'pending' AND ${ttsRequests.lastAttemptAt} > ${clock} - interval '2 minutes'`;
  const count = (filter: SQL) => sql<number>`(count(*) filter (where ${filter}))::int`;
  const retry = (filter: SQL, seconds: number, timestamp: SQLWrapper = ttsRequests.createdAt) =>
    sql<number>`greatest(1, ceil(extract(epoch from ((min(${timestamp}) filter (where ${filter})) - ${clock})) + ${seconds})::int)`;
  const [counts] = await tx
    .select({
      inFlight: count(active),
      minute: count(minute),
      hour: count(hour),
      day: count(day),
      inFlightRetry: retry(active, TTS_PENDING_STALE_MS / 1000, ttsRequests.lastAttemptAt),
      minuteRetry: retry(minute, 60),
      hourRetry: retry(hour, 3600),
      dayRetry: retry(day, 86400),
    })
    .from(ttsRequests)
    .where(and(eq(ttsRequests.userId, userId), sql`(${day} or (${active}))`));
  return counts;
}

function findExceededBudget(
  counts: Awaited<ReturnType<typeof readRecentTtsCounts>>,
  limits: TtsBudgetLimits,
  recovering: boolean,
): Extract<TtsAdmissionResult, { kind: "rate-limited" }> | null {
  if (counts.inFlight >= limits.maxInFlight)
    return {
      kind: "rate-limited",
      window: "in-flight",
      retryAfterSeconds: counts.inFlightRetry,
      message: "Too many voiceovers in progress. Please try again later.",
    };
  if (recovering) return null;
  if (counts.minute >= limits.perMinute)
    return {
      kind: "rate-limited",
      window: "minute",
      retryAfterSeconds: counts.minuteRetry,
      message: TTS_MINUTE_LIMITED_MESSAGE,
    };
  if (counts.hour >= limits.perHour)
    return {
      kind: "rate-limited",
      window: "hour",
      retryAfterSeconds: counts.hourRetry,
      message: TTS_HOUR_LIMITED_MESSAGE,
    };
  if (counts.day >= limits.perDay)
    return {
      kind: "rate-limited",
      window: "day",
      retryAfterSeconds: counts.dayRetry,
      message: TTS_DAY_LIMITED_MESSAGE,
    };
  return null;
}

/**
 * Tests require this transaction order: lock owner, resolve replay/in-progress/retry for
 * (user_id, request_key), check minute/hour/day budget, check estimated storage, then
 * insert pending or increment attempt_count on a failed or stale request.
 */
export async function admitTtsRequest(
  tx: TtsDbTransaction,
  input: TtsAdmissionInput,
): Promise<TtsAdmissionResult> {
  const now = input.now ?? new Date();

  const [owner] = await tx
    .select({
      id: user.id,
      role: user.role,
      hasPurchased: user.hasPurchased,
      balanceMicroUsd: user.balanceMicroUsd,
    })
    .from(user)
    .where(eq(user.id, input.userId))
    .for("update");
  if (!owner) return { kind: "unauthorized" };

  const v1Prefix = `v1:${encodeURIComponent(input.requestKey)}:`;
  const [existing] = await tx
    .select()
    .from(ttsRequests)
    .where(
      and(
        eq(ttsRequests.userId, input.userId),
        or(
          eq(ttsRequests.requestKey, input.requestKey),
          sql`starts_with(${ttsRequests.requestKey}, ${v1Prefix})`,
        ),
      ),
    )
    .for("update")
    .limit(1);

  if (existing) {
    if (input.flowRequestId && input.flowRequestId !== existing.id)
      return { kind: "payload-mismatch" };
    const decoded = decodeTtsStoredRequestKey(existing.requestKey);
    if (input.payloadHash && decoded.payloadHash && decoded.payloadHash !== input.payloadHash) {
      return { kind: "payload-mismatch" };
    }
    const verifiedReplay =
      existing.status === "succeeded" &&
      decoded.rawKey === input.requestKey &&
      decoded.payloadHash !== "" &&
      decoded.payloadHash === input.payloadHash;
    if (
      !verifiedReplay &&
      decoded.chargeMicroUsd !== null &&
      decoded.chargeMicroUsd !== input.chargeMicroUsd
    ) {
      return { kind: "payload-mismatch" };
    }
  }

  let retryOf: TtsRequestRow | null = null;
  if (existing?.status === "succeeded") {
    const replay = await loadReplayResult(tx, existing.assetId);
    return replay ? { kind: "replay", result: replay } : { kind: "asset-missing" };
  }
  if (existing?.status === "pending") {
    // The lease is refreshed on every takeover, so an attempt that already entered the provider
    // cannot be taken over again immediately (R1).
    const leaseAgeMs = now.getTime() - existing.lastAttemptAt.getTime();
    const resumeFlowTask = input.flowRequestId && existing.providerAudioUrl?.startsWith("audio:");
    if (leaseAgeMs < TTS_PENDING_STALE_MS) {
      if (
        (!resumeFlowTask && (!input.clip || existing.errorCode !== "AUDIO_WAITING")) ||
        !existing.providerAudioUrl
      )
        return { kind: "in-progress" };
      if (input.approvedMicroUsd === undefined || input.chargeMicroUsd > input.approvedMicroUsd)
        return { kind: "quote-changed" };
      await tx
        .update(ttsRequests)
        .set({ lastAttemptAt: now, errorCode: null })
        .where(eq(ttsRequests.id, existing.id));
      return {
        kind: "admitted",
        requestId: existing.id,
        attemptCount: existing.attemptCount,
        providerAudioUrl: existing.providerAudioUrl,
      };
    }
    retryOf = existing;
  } else if (existing?.status === "failed") {
    retryOf = existing;
  }

  if (input.approvedMicroUsd !== undefined && input.chargeMicroUsd > input.approvedMicroUsd) {
    return { kind: "quote-changed" };
  }

  // A recovered provider result means this retry will not spend provider money, so the cost
  // budget must not reject a pure download/storage retry.
  const recoveredProviderAudioUrl = retryOf?.providerAudioUrl ?? null;
  if (retryOf) {
    if ((input.clip || input.flowRequestId) && !recoveredProviderAudioUrl)
      return { kind: "submit-unknown" };
    if (
      retryOf.attemptCount >= TTS_MAX_ATTEMPTS &&
      !((input.clip || input.flowRequestId) && recoveredProviderAudioUrl?.startsWith("audio:"))
    )
      return { kind: "attempts-exhausted" };
  }
  const counts = await readRecentTtsCounts(tx, input.userId, now);
  const limits = resolveTtsUserBudgetLimits(owner, input.chargeMicroUsd > 0);
  const budgetFailure = findExceededBudget(counts, limits, Boolean(recoveredProviderAudioUrl));
  if (budgetFailure) return budgetFailure;

  if (input.chargeMicroUsd > 0) {
    const clock = sql`${now.toISOString()}::timestamptz`;
    const reservedRows = await tx
      .select({
        id: ttsRequests.id,
        requestKey: ttsRequests.requestKey,
      })
      .from(ttsRequests)
      .where(
        and(
          eq(ttsRequests.userId, input.userId),
          sql`(
            (${ttsRequests.status} = 'pending' AND ${ttsRequests.lastAttemptAt} > ${clock} - interval '2 minutes')
            OR (${ttsRequests.status} IN ('failed', 'pending') AND ${ttsRequests.providerAudioUrl} IS NOT NULL
              AND CASE WHEN starts_with(${ttsRequests.providerAudioUrl}, 'audio:')
                THEN ${ttsRequests.lastAttemptAt} > ${clock} - interval '2 minutes'
                ELSE ${ttsRequests.attemptCount} < ${TTS_MAX_ATTEMPTS} END)
          )`,
        ),
      );
    const otherReservedMicroUsd = reservedRows.reduce((sum, row) => {
      if (retryOf && row.id === retryOf.id) return sum;
      const decoded = decodeTtsStoredRequestKey(row.requestKey);
      return sum + (decoded.chargeMicroUsd ?? input.chargeMicroUsd);
    }, 0);
    const requiredMicroUsd = otherReservedMicroUsd + input.chargeMicroUsd;
    if (owner.balanceMicroUsd < requiredMicroUsd) {
      return {
        kind: "insufficient-balance",
        requiredMicroUsd,
        balanceMicroUsd: owner.balanceMicroUsd,
      };
    }
  }

  const quota = await checkWorkspaceStorageQuota(input.userId, input.estimatedBytes, tx);
  if (!quota.allowed) {
    return {
      kind: "insufficient-storage",
      currentBytes: quota.currentBytes,
      limitBytes: quota.limitBytes,
    };
  }

  if (retryOf) {
    const nextAttempt = retryOf.attemptCount + 1;
    const [updated] = await tx
      .update(ttsRequests)
      .set({
        status: "pending",
        attemptCount: nextAttempt,
        errorCode: null,
        completedAt: null,
        // A fresh lease starts now: the next duplicate must see an in-progress attempt (R1).
        lastAttemptAt: now,
      })
      .where(
        and(
          eq(ttsRequests.id, retryOf.id),
          eq(ttsRequests.userId, input.userId),
          eq(ttsRequests.status, retryOf.status),
          eq(ttsRequests.attemptCount, retryOf.attemptCount),
        ),
      )
      .returning({ id: ttsRequests.id, attemptCount: ttsRequests.attemptCount });
    if (!updated) return { kind: "in-progress" };
    return {
      kind: "admitted",
      requestId: updated.id,
      attemptCount: updated.attemptCount,
      providerAudioUrl: recoveredProviderAudioUrl,
    };
  }

  const [created] = await tx
    .insert(ttsRequests)
    .values({
      userId: input.userId,
      id: input.flowRequestId,
      requestKey: encodeTtsStoredRequestKey(
        input.requestKey,
        input.chargeMicroUsd,
        input.payloadHash ?? "",
      ),
      status: "pending",
      attemptCount: 1,
      createdAt: now,
      lastAttemptAt: now,
    })
    .returning({ id: ttsRequests.id, attemptCount: ttsRequests.attemptCount });
  if (!created) return { kind: "in-progress" };
  return {
    kind: "admitted",
    requestId: created.id,
    attemptCount: created.attemptCount,
    providerAudioUrl: null,
  };
}

/**
 * Persist the audio URL after synthesis so download, R2 or save failures can resume
 * without another paid call (R2). A superseded attempt returns false, which the caller logs.
 * Finalization then returns 409 for that attempt.
 */
export async function recordTtsProviderResult(input: {
  userId: string;
  requestId: string;
  attemptCount: number;
  providerAudioUrl: string;
  waiting?: boolean;
}): Promise<boolean> {
  const updated = await getDb()
    .update(ttsRequests)
    .set({
      providerAudioUrl: input.providerAudioUrl,
      ...(input.waiting && { errorCode: "AUDIO_WAITING" }),
    })
    .where(
      and(
        eq(ttsRequests.id, input.requestId),
        eq(ttsRequests.userId, input.userId),
        eq(ttsRequests.status, "pending"),
        eq(ttsRequests.attemptCount, input.attemptCount),
      ),
    )
    .returning({ id: ttsRequests.id });
  return updated.length > 0;
}

export interface TtsCompletionInput {
  chargeMicroUsd: number;
  metadata:
    | { model: TtsModelId; voiceId: string; charCount: number; supplierMicroUsd: number }
    | { model: AudioClipRequest["model"]; durationSeconds: number; supplierMicroUsd: number };
  userId: string;
  requestId: string;
  attemptCount: number;
  title: string;
  r2Key: string;
  r2Url: string;
  mimeType: string;
  fileSize: number;
  durationSeconds: number | null;
  now?: Date;
}

export type TtsCompletionResult =
  | { kind: "completed"; result: TtsGenerateResult }
  | { kind: "insufficient-storage"; currentBytes: number; limitBytes: number }
  | { kind: "superseded" };

/**
 * Lock the owner first to serialize quota, asset creation and usage accounting (F7).
 * Use attempt_count to prevent a superseded retry from writing a second asset.
 */
export async function completeTtsRequest(
  tx: TtsDbTransaction,
  input: TtsCompletionInput,
): Promise<TtsCompletionResult> {
  const [owner] = await tx
    .select({ id: user.id })
    .from(user)
    .where(eq(user.id, input.userId))
    .for("update");
  if (!owner) return { kind: "superseded" };

  const quota = await checkWorkspaceStorageQuota(input.userId, input.fileSize, tx);
  if (!quota.allowed) {
    return {
      kind: "insufficient-storage",
      currentBytes: quota.currentBytes,
      limitBytes: quota.limitBytes,
    };
  }

  const now = input.now ?? new Date();
  const clock = sql`${now.toISOString()}::timestamptz`;
  const assetId = randomUUID();
  const [claimed] = await tx
    .update(ttsRequests)
    .set({
      status: "succeeded",
      assetId,
      errorCode: null,
      completedAt: now,
    })
    .where(
      and(
        eq(ttsRequests.id, input.requestId),
        eq(ttsRequests.userId, input.userId),
        eq(ttsRequests.status, "pending"),
        eq(ttsRequests.attemptCount, input.attemptCount),
        sql`${ttsRequests.lastAttemptAt} > ${clock} - interval '2 minutes'`,
      ),
    )
    .returning({ id: ttsRequests.id });
  if (!claimed) return { kind: "superseded" };

  if (input.chargeMicroUsd > 0) {
    await chargeUsageAllowingNegative(
      {
        userId: input.userId,
        amountMicroUsd: input.chargeMicroUsd,
        type: "tts",
        metadata: { ...input.metadata, requestId: input.requestId, assetId },
      },
      tx,
    );
  }

  const [asset] = await tx
    .insert(assets)
    .values({
      id: assetId,
      ...assetOwnerValues({ kind: "personal", userId: input.userId }),
      type: "audio",
      title: input.title,
      r2Key: input.r2Key,
      r2Url: input.r2Url,
      mimeType: input.mimeType,
      duration: input.durationSeconds === null ? null : Math.round(input.durationSeconds),
      fileSize: input.fileSize,
      contentHash: null,
    })
    .returning();
  if (!asset) throw new Error("TTS asset insert returned no row");

  await incrementAssetStorageUsage(input.userId, "audio", input.fileSize, tx);

  return {
    kind: "completed",
    result: {
      assetId: asset.id,
      url: asset.r2Url ?? input.r2Url,
      title: asset.title,
      mimeType: asset.mimeType ?? input.mimeType,
      // Read the persisted (rounded) duration so a replay of this request returns the exact same
      // payload as the original success response.
      durationSeconds: asset.duration,
    },
  };
}

/**
 * Record a terminal failure on the pending row. Guarded by status/attempt so a superseded attempt
 * cannot clobber the row a newer retry owns; failure bookkeeping must never mask the HTTP error.
 */
export async function failTtsRequest(input: {
  userId: string;
  requestId: string;
  attemptCount: number;
  errorCode: string;
  /**
   * Drop the stored provider URL when it is known to be unusable (expired / invalid content).
   * A later attempt may then synthesize again; transient failures keep the URL for a cheap retry.
   */
  clearProviderAudioUrl?: boolean;
  now?: Date;
}): Promise<void> {
  await getDb()
    .update(ttsRequests)
    .set({
      status: "failed",
      errorCode: input.errorCode,
      completedAt: input.now ?? new Date(),
      ...(input.clearProviderAudioUrl ? { providerAudioUrl: null } : {}),
    })
    .where(
      and(
        eq(ttsRequests.id, input.requestId),
        eq(ttsRequests.userId, input.userId),
        eq(ttsRequests.status, "pending"),
        eq(ttsRequests.attemptCount, input.attemptCount),
      ),
    );
}
