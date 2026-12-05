import { createHash } from "node:crypto";
import { and, eq, gt, lt } from "drizzle-orm";
import { db } from "../db";
import { generationTickets } from "../db/schema";
import { publishRealtimeEvent, waitForRealtimeMatch } from "./realtime-bus";

export const GENERATION_CLEARANCE_TTL_MS = 15 * 60 * 1000;
const GENERATION_CLEARANCE_ACTION = "generation-clearance";
const GENERATION_CLEARANCE_PAYLOAD_HASH = "reusable";
const CLEARANCE_SAFETY_POLL_MS = 2_500;

function clearanceKey(sessionId: string): string {
  return createHash("sha256").update(`generation-clearance:${sessionId}`).digest("hex");
}

export async function grantGenerationClearance(input: {
  userId: string;
  sessionId: string;
  now?: Date;
}) {
  const now = input.now ?? new Date();
  const expiresAt = new Date(now.getTime() + GENERATION_CLEARANCE_TTL_MS);
  const tokenHash = clearanceKey(input.sessionId);

  await db.transaction(async (tx) => {
    await tx.delete(generationTickets).where(lt(generationTickets.expiresAt, now));
    await tx
      .insert(generationTickets)
      .values({
        tokenHash,
        userId: input.userId,
        sessionId: input.sessionId,
        action: GENERATION_CLEARANCE_ACTION,
        payloadHash: GENERATION_CLEARANCE_PAYLOAD_HASH,
        expiresAt,
      })
      .onConflictDoUpdate({
        target: generationTickets.tokenHash,
        set: {
          userId: input.userId,
          action: GENERATION_CLEARANCE_ACTION,
          payloadHash: GENERATION_CLEARANCE_PAYLOAD_HASH,
          expiresAt,
          createdAt: now,
        },
      });
  });

  publishRealtimeEvent({
    kind: "generation_clearance",
    userId: input.userId,
    sessionId: input.sessionId,
  });

  return expiresAt;
}

export async function getGenerationClearanceExpiry(input: {
  userId: string;
  sessionId: string;
  now?: Date;
}): Promise<Date | null> {
  const [clearance] = await db
    .select({ expiresAt: generationTickets.expiresAt })
    .from(generationTickets)
    .where(
      and(
        eq(generationTickets.tokenHash, clearanceKey(input.sessionId)),
        eq(generationTickets.userId, input.userId),
        eq(generationTickets.sessionId, input.sessionId),
        eq(generationTickets.action, GENERATION_CLEARANCE_ACTION),
        gt(generationTickets.expiresAt, input.now ?? new Date()),
      ),
    )
    .limit(1);

  return clearance?.expiresAt ?? null;
}

export async function waitForGenerationClearance(input: {
  userId: string;
  sessionId: string;
  signal?: AbortSignal;
  timeoutMs?: number;
  isExempt?: () => Promise<boolean>;
  onHeartbeat?: () => Promise<void> | void;
  heartbeatIntervalMs?: number;
}): Promise<boolean> {
  const deadline = Date.now() + (input.timeoutMs ?? 90_000);
  const heartbeatIntervalMs = input.heartbeatIntervalMs ?? 15_000;

  let nextPolicyCheck = Date.now() + 5_000;
  let nextHeartbeat = Date.now() + heartbeatIntervalMs;
  while (!input.signal?.aborted && Date.now() < deadline) {
    if (await getGenerationClearanceExpiry(input)) return true;
    if (input.isExempt && Date.now() >= nextPolicyCheck) {
      if (await input.isExempt()) return true;
      nextPolicyCheck = Date.now() + 5_000;
    }
    if (input.onHeartbeat && Date.now() >= nextHeartbeat) {
      try {
        await input.onHeartbeat();
      } catch {
        // Closed streams surface via input.signal.aborted on the next iteration.
      }
      nextHeartbeat = Date.now() + heartbeatIntervalMs;
    }
    const now = Date.now();
    const nextWakeTarget = Math.min(
      deadline,
      input.isExempt ? nextPolicyCheck : deadline,
      input.onHeartbeat ? nextHeartbeat : deadline,
    );
    const waitMs = Math.max(1, Math.min(CLEARANCE_SAFETY_POLL_MS, nextWakeTarget - now));
    // Wake immediately (<1ms) when grantGenerationClearance publishes, avoiding 250ms DB polling.
    await waitForRealtimeMatch(
      (event) =>
        event.kind === "generation_clearance" &&
        event.userId === input.userId &&
        event.sessionId === input.sessionId,
      waitMs,
      input.signal,
    );
  }

  return false;
}
