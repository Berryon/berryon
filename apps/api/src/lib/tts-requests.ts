/**
 * Durable admission, budget and completion logic for text-to-speech generation.
 *
 * `/api/tts/generate` must decide everything that can be decided without paying the provider
 * BEFORE it calls fal: replay of a finished idempotent request, per-user cost budget, and storage
 * headroom. This module owns those decisions plus the final asset write, so the route stays a thin
 * orchestration layer and every database step can be exercised without a provider.
 *
 * Admission and completion both run inside a transaction whose FIRST statement locks the owner's
 * `user` row (`for("update")`), matching the serialization used by presign confirm, canvas uploads
 * and media uploads. That lock is what makes "quota check → insert asset → increment usage"
 * atomic for one owner (F7).
 *
 * Every attempt owns a lease (`last_attempt_at`) so a retry that entered the provider cannot be
 * taken over again immediately (R1), and the provider's audio URL is persisted as soon as synthesis
 * succeeds so downstream failures retry the download/storage stages without paying twice (R2).
 */

import { randomUUID } from "node:crypto";
import type { TtsGenerateResult } from "@repo/shared";
import { and, eq, sql } from "drizzle-orm";
import { getDb } from "../db";
import { assets, ttsRequests, user } from "../db/schema";
import { assetOwnerValues } from "./library-scope";
import { checkWorkspaceStorageQuota, incrementAssetStorageUsage } from "./storage-service";

type DbTransactionCallback = Parameters<ReturnType<typeof getDb>["transaction"]>[0];

/** The transactional database handle the route passes to the admission/completion helpers. */
export type TtsDbTransaction = Parameters<DbTransactionCallback>[0];

/**
 * Estimated bytes reserved before synthesis. Kokoro output is a WAV whose size grows with
 * the script: allow ~4 KB per character (16-bit mono at 22.05 kHz is far below that), clamp the
 * floor at 512 KB so short lines still reserve meaningful headroom, and cap at the 10 MB download
 * limit the route already enforces. The finalize step re-checks the quota against the true file
 * size, so this estimate can only be too optimistic, never under-count the actual write.
 */
const TTS_ESTIMATED_BYTES_PER_CHAR = 4 * 1024;
const TTS_ESTIMATE_MIN_BYTES = 512 * 1024;
const TTS_ESTIMATE_MAX_BYTES = 10 * 1024 * 1024;

/** An attempt lease younger than this belongs to an in-flight attempt; older leases are stale. */
export const TTS_PENDING_STALE_MS = 2 * 60 * 1000;

/** Provider calls per logical request: first attempt + two retries. */
export const TTS_MAX_ATTEMPTS = 3;

export interface TtsBudgetLimits {
  perMinute: number;
  perHour: number;
  perDay: number;
}

/** Defaults keep the historical 20/min and 200/hour, plus a persistent daily cost ceiling. */
export const DEFAULT_TTS_BUDGET_LIMITS: TtsBudgetLimits = {
  perMinute: 20,
  perHour: 200,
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
    perMinute: readPositiveInt(env.TTS_RATE_LIMIT_MINUTE, DEFAULT_TTS_BUDGET_LIMITS.perMinute),
    perHour: readPositiveInt(env.TTS_RATE_LIMIT_HOUR, DEFAULT_TTS_BUDGET_LIMITS.perHour),
    perDay: readPositiveInt(env.TTS_DAILY_LIMIT, DEFAULT_TTS_BUDGET_LIMITS.perDay),
  };
}

/** Storage bytes reserved during admission for a script of `textLength` characters. */
export function estimateTtsStorageBytes(textLength: number): number {
  const estimated = textLength * TTS_ESTIMATED_BYTES_PER_CHAR;
  return Math.min(TTS_ESTIMATE_MAX_BYTES, Math.max(TTS_ESTIMATE_MIN_BYTES, estimated));
}

export interface TtsAdmissionInput {
  userId: string;
  requestKey: string;
  estimatedBytes: number;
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
  | { kind: "unauthorized" }
  | { kind: "in-progress" }
  | { kind: "asset-missing" }
  | { kind: "attempts-exhausted" }
  | { kind: "rate-limited"; message: string }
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
    .where(eq(assets.id, assetId))
    .limit(1);
  if (!asset) return null;
  const replay: ReplayAssetRow = asset;
  return {
    assetId: replay.id,
    url: replay.r2Url ?? "",
    title: replay.title,
    mimeType: replay.mimeType ?? "audio/wav",
    durationSeconds: replay.duration,
  };
}

interface RecentTtsCounts {
  minute: number;
  hour: number;
  day: number;
}

/**
 * Count this user's admitted requests inside each budget window. Every status counts: a pending row
 * is about to spend provider money and a failed row already may have, so only the request-key
 * replay path (which never calls the provider) skips the budget check.
 *
 * Windows use the database clock (timestamptz arithmetic) so multi-process deployments cannot
 * disagree about "the last minute" and the query stays parameter-free.
 */
async function readRecentTtsCounts(tx: TtsDbTransaction, userId: string): Promise<RecentTtsCounts> {
  const [counts] = await tx
    .select({
      minute: sql<number>`(count(*) filter (where ${ttsRequests.createdAt} >= now() - interval '1 minute'))::int`,
      hour: sql<number>`(count(*) filter (where ${ttsRequests.createdAt} >= now() - interval '1 hour'))::int`,
      day: sql<number>`(count(*) filter (where ${ttsRequests.createdAt} >= now() - interval '1 day'))::int`,
    })
    .from(ttsRequests)
    .where(eq(ttsRequests.userId, userId));
  return counts ?? { minute: 0, hour: 0, day: 0 };
}

function findExceededBudget(
  counts: RecentTtsCounts,
  limits: TtsBudgetLimits,
): { message: string } | null {
  if (counts.minute >= limits.perMinute) return { message: TTS_MINUTE_LIMITED_MESSAGE };
  if (counts.hour >= limits.perHour) return { message: TTS_HOUR_LIMITED_MESSAGE };
  if (counts.day >= limits.perDay) return { message: TTS_DAY_LIMITED_MESSAGE };
  return null;
}

/**
 * Decide whether this request may call the provider, then persist a pending row and commit.
 *
 * Order inside the transaction matters and is asserted by tests:
 *   1. lock the owner's user row (serializes budget + admission + finalize per owner),
 *   2. replay/in-progress/retry decision from the unique (user_id, request_key) row,
 *   3. persistent minute/hour/day budget read,
 *   4. estimated storage headroom,
 *   5. insert a new pending row, or bump an existing failed/stale row's attempt_count.
 */
export async function admitTtsRequest(
  tx: TtsDbTransaction,
  input: TtsAdmissionInput,
): Promise<TtsAdmissionResult> {
  const now = input.now ?? new Date();

  const [owner] = await tx
    .select({ id: user.id })
    .from(user)
    .where(eq(user.id, input.userId))
    .for("update");
  if (!owner) return { kind: "unauthorized" };

  const [existing] = await tx
    .select()
    .from(ttsRequests)
    .where(and(eq(ttsRequests.userId, input.userId), eq(ttsRequests.requestKey, input.requestKey)))
    .for("update")
    .limit(1);

  let retryOf: TtsRequestRow | null = null;
  if (existing?.status === "succeeded") {
    const replay = await loadReplayResult(tx, existing.assetId);
    return replay ? { kind: "replay", result: replay } : { kind: "asset-missing" };
  }
  if (existing?.status === "pending") {
    // The lease is refreshed on every takeover, so an attempt that already entered the provider
    // cannot be taken over again immediately (R1).
    const leaseAgeMs = now.getTime() - existing.lastAttemptAt.getTime();
    if (leaseAgeMs < TTS_PENDING_STALE_MS) return { kind: "in-progress" };
    if (existing.attemptCount >= TTS_MAX_ATTEMPTS) return { kind: "attempts-exhausted" };
    retryOf = existing;
  } else if (existing?.status === "failed") {
    if (existing.attemptCount >= TTS_MAX_ATTEMPTS) return { kind: "attempts-exhausted" };
    retryOf = existing;
  }

  // A recovered provider result means this retry will not spend provider money, so the cost
  // budget must not reject a pure download/storage retry.
  const recoveredProviderAudioUrl = retryOf?.providerAudioUrl ?? null;
  if (!recoveredProviderAudioUrl) {
    const budgetFailure = findExceededBudget(
      await readRecentTtsCounts(tx, input.userId),
      getTtsBudgetLimits(),
    );
    if (budgetFailure) return { kind: "rate-limited", message: budgetFailure.message };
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
      requestKey: input.requestKey,
      status: "pending",
      attemptCount: 1,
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
 * Persist the provider audio URL as soon as synthesis succeeds.
 *
 * The URL is the recoverable provider identity: a later download / R2 / save failure retries it
 * instead of paying for another synthesis (R2). Guarded by attempt so a superseded attempt cannot
 * overwrite the row a newer retry owns. Returns false when the row is no longer owned by this
 * attempt (the caller only logs; the attempt is already lost and finalize will answer 409).
 */
export async function recordTtsProviderResult(input: {
  userId: string;
  requestId: string;
  attemptCount: number;
  providerAudioUrl: string;
}): Promise<boolean> {
  const updated = await getDb()
    .update(ttsRequests)
    .set({ providerAudioUrl: input.providerAudioUrl })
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
 * Write the generated audio asset and mark the request succeeded, in one transaction.
 *
 * The owner row lock MUST stay the first statement: it serializes concurrent finalizations so the
 * quota read, asset insert and usage increment happen against the same serialized state (F7).
 * The request row is claimed with its attempt_count, so a stale attempt that was superseded by a
 * retry cannot write a second asset.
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

  const assetId = randomUUID();
  const [claimed] = await tx
    .update(ttsRequests)
    .set({
      status: "succeeded",
      assetId,
      errorCode: null,
      completedAt: input.now ?? new Date(),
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
  if (!claimed) return { kind: "superseded" };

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
