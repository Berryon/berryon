import { SIGNUP_BONUS_MICRO_USD } from "@repo/shared";
import { eq } from "drizzle-orm";
import fc from "fast-check";
import { afterEach, expect, it, vi } from "vitest";
import { db } from "../../db";
import { balanceLedger, ttsRequests, user } from "../../db/schema";
import { createTestUser } from "../../test/setup";
import { getBalanceMicroUsd } from "../balance-service";
import {
  admitTtsRequest,
  completeTtsRequest,
  decodeTtsStoredRequestKey,
  failTtsRequest,
  recordTtsProviderResult,
} from "../tts-requests";

afterEach(() => vi.unstubAllEnvs());

const action = fc.record({
  type: fc.constantFrom(
    "Admit",
    "ProviderSucceed",
    "Complete",
    "Fail",
    "ExpireUrl",
    "PayloadMismatch",
    "Replay",
    "AdvanceTime",
  ),
  slot: fc.nat(10),
  elapsed: fc.constantFrom(1, 999, 60_001, 120_000, 120_001, 3_600_001, 86_400_001),
});

interface Request {
  id: string;
  created: number;
  lease: number;
  attempt: number;
  status: "pending" | "failed" | "succeeded";
  audio: string | null;
  charge: number;
  hash: string;
  assetId?: string;
}

const SLOT_CHARGES = [1200, 2400, 6000] as const;

// Tight window bounds force every limit tier (in-flight, minute, hour, day) and balance exhaustion
// to trigger within short traces against real PostgreSQL transactions.
const tiers = [
  { tier: "free", concurrent: 4, perMinute: 3, perHour: 4, daily: 5, billable: true },
  { tier: "paid", concurrent: 6, perMinute: 5, perHour: 6, daily: 7, billable: true },
  { tier: "byok", concurrent: 6, perMinute: 5, perHour: 6, daily: 7, billable: false },
  { tier: "admin", concurrent: 8, perMinute: 6, perHour: 8, daily: Infinity, billable: true },
] as const;

const initialBalanceArb = fc.constantFrom(0, 1_199, 2_400, 4_800, 12_000, SIGNUP_BONUS_MICRO_USD);

it.for(tiers)(
  "checks $tier heterogeneous request histories against persisted ledger, payload-hash and lease invariants",
  { timeout: 90_000 },
  async ({ tier, concurrent, perMinute, perHour, daily, billable }, { signal }) => {
    vi.stubEnv("SELF_HOST_MODE", "false");
    vi.stubEnv("TTS_RATE_LIMIT_MINUTE", "3");
    vi.stubEnv("TTS_RATE_LIMIT_HOUR", "4");
    vi.stubEnv("TTS_DAILY_LIMIT", "5");
    vi.stubEnv("TTS_PAID_RATE_LIMIT_MINUTE", "5");
    vi.stubEnv("TTS_PAID_RATE_LIMIT_HOUR", "6");
    vi.stubEnv("TTS_PAID_DAILY_LIMIT", "7");
    vi.stubEnv("TTS_ADMIN_RATE_LIMIT_MINUTE", "6");
    vi.stubEnv("TTS_ADMIN_RATE_LIMIT_HOUR", "8");

    await fc.assert(
      fc.asyncProperty(
        initialBalanceArb,
        fc.array(action, { minLength: 14, maxLength: 26 }),
        async (initial, history) => {
          signal.throwIfAborted();
          const { id: userId } = await createTestUser({ balanceMicroUsd: initial });
          signal.throwIfAborted();
          await db
            .update(user)
            .set({ role: tier === "admin" ? "admin" : "user", hasPurchased: tier === "paid" })
            .where(eq(user.id, userId));

          const model = new Map<number, Request>();
          let modelBalance = initial;
          let time = Date.UTC(2026, 0, 1);

          const active = () =>
            [...model.values()].filter((r) => r.status === "pending" && time - r.lease < 120_000);
          const inMinute = () => [...model.values()].filter((r) => time - r.created <= 60_000);
          const inHour = () => [...model.values()].filter((r) => time - r.created <= 3_600_000);
          const today = () => [...model.values()].filter((r) => time - r.created <= 86_400_000);

          const slotCharge = (slot: number) =>
            billable ? SLOT_CHARGES[slot % SLOT_CHARGES.length]! : 0;
          const slotHash = (slot: number) => `hash-${slot}-${slotCharge(slot)}`;

          async function step(type: (typeof history)[number]["type"], slot: number, elapsed = 0) {
            signal.throwIfAborted();
            if (type === "AdvanceTime") {
              time += elapsed;
              return;
            }
            const now = new Date(time);
            const row = model.get(slot);
            const charge = slotCharge(slot);
            const hash = slotHash(slot);

            if (type === "PayloadMismatch") {
              if (!row) return;
              const mismatched = await db.transaction((tx) =>
                admitTtsRequest(tx, {
                  userId,
                  requestKey: String(slot),
                  chargeMicroUsd: row.charge,
                  payloadHash: "tampered-payload",
                  estimatedBytes: 1,
                  now,
                }),
              );
              expect(mismatched.kind).toBe("payload-mismatch");
              signal.throwIfAborted();
              const recharged = await db.transaction((tx) =>
                admitTtsRequest(tx, {
                  userId,
                  requestKey: String(slot),
                  chargeMicroUsd: row.charge + 1200,
                  approvedMicroUsd: row.charge,
                  payloadHash: row.hash,
                  estimatedBytes: 1,
                  now,
                }),
              );
              if (row.status === "succeeded") {
                expect(recharged).toMatchObject({
                  kind: "replay",
                  result: { assetId: row.assetId },
                });
              } else {
                expect(recharged.kind).toBe("payload-mismatch");
              }
              return;
            }

            if (type === "Admit" || type === "Replay") {
              const result = await db.transaction((tx) =>
                admitTtsRequest(tx, {
                  userId,
                  requestKey: String(slot),
                  chargeMicroUsd: charge,
                  payloadHash: hash,
                  estimatedBytes: 1,
                  now,
                }),
              );
              if (row?.status === "succeeded") {
                expect(result).toMatchObject({ kind: "replay", result: { assetId: row.assetId } });
              } else if (row?.status === "pending" && time - row.lease < 120_000) {
                expect(result.kind).toBe("in-progress");
              } else if (row && row.attempt >= 3) {
                expect(result.kind).toBe("attempts-exhausted");
              } else if (
                active().length >= concurrent ||
                (!row?.audio &&
                  (inMinute().length >= perMinute ||
                    inHour().length >= perHour ||
                    today().length >= daily))
              ) {
                let window: "in-flight" | "minute" | "hour" | "day";
                let deadline: number;
                if (active().length >= concurrent) {
                  window = "in-flight";
                  deadline = Math.min(...active().map((r) => r.lease)) + 120_000;
                } else if (inMinute().length >= perMinute) {
                  window = "minute";
                  deadline = Math.min(...inMinute().map((r) => r.created)) + 60_000;
                } else if (inHour().length >= perHour) {
                  window = "hour";
                  deadline = Math.min(...inHour().map((r) => r.created)) + 3_600_000;
                } else {
                  window = "day";
                  deadline = Math.min(...today().map((r) => r.created)) + 86_400_000;
                }
                expect(result).toMatchObject({
                  kind: "rate-limited",
                  window,
                  retryAfterSeconds: Math.max(1, Math.ceil((deadline - time) / 1000)),
                });
              } else {
                const otherReserved = [...model.values()]
                  .filter(
                    (r) =>
                      r !== row &&
                      ((r.status === "pending" && time - r.lease < 120_000) ||
                        ((r.status === "failed" || r.status === "pending") &&
                          r.audio !== null &&
                          r.attempt < 3)),
                  )
                  .reduce((sum, r) => sum + r.charge, 0);
                const required = otherReserved + charge;
                if (charge > 0 && modelBalance < required) {
                  expect(result).toEqual({
                    kind: "insufficient-balance",
                    requiredMicroUsd: required,
                    balanceMicroUsd: modelBalance,
                  });
                  return;
                }
                if (result.kind !== "admitted") {
                  throw new Error(`Unexpected admission: ${JSON.stringify(result)}`);
                }
                const attempt = (row?.attempt ?? 0) + 1;
                expect(result.attemptCount).toBe(attempt);
                expect(result.providerAudioUrl).toBe(row?.audio ?? null);
                if (row) expect(result.requestId).toBe(row.id);
                model.set(slot, {
                  id: result.requestId,
                  created: row?.created ?? time,
                  lease: time,
                  attempt,
                  status: "pending",
                  audio: row?.audio ?? null,
                  charge,
                  hash,
                });
                expect(active().length).toBeLessThanOrEqual(concurrent);
                expect(today().length).toBeLessThanOrEqual(daily);
              }
              return;
            }
            if (!row) return;
            const identity = { userId, requestId: row.id, attemptCount: row.attempt };
            if (type === "ProviderSucceed") {
              const providerAudioUrl = `https://fal.media/${slot}/${row.attempt}`;
              const saved = await recordTtsProviderResult({ ...identity, providerAudioUrl });
              expect(saved).toBe(row.status === "pending");
              if (saved) row.audio = providerAudioUrl;
            } else if (type === "Complete") {
              if (!row.audio) return;
              const result = await db.transaction((tx) =>
                completeTtsRequest(tx, {
                  ...identity,
                  now,
                  title: "test",
                  r2Key: row.id,
                  r2Url: `https://cdn.example/${row.id}`,
                  mimeType: "audio/wav",
                  fileSize: 1,
                  durationSeconds: null,
                  chargeMicroUsd: row.charge,
                  metadata: {
                    model: "kokoro",
                    voiceId: "af_heart",
                    charCount: 1,
                    supplierMicroUsd: 1000,
                  },
                }),
              );
              if (row.status !== "pending" || time - row.lease >= 120_000) {
                expect(result.kind).toBe("superseded");
              } else {
                if (result.kind !== "completed") throw new Error(result.kind);
                row.status = "succeeded";
                row.assetId = result.result.assetId;
                modelBalance -= row.charge;
              }
            } else {
              await failTtsRequest({
                ...identity,
                now,
                errorCode: type,
                clearProviderAudioUrl: type === "ExpireUrl",
              });
              if (row.status === "pending") {
                row.status = "failed";
                if (type === "ExpireUrl") row.audio = null;
              }
            }
          }

          // Exercise saturated burst, post-synthesis failure headroom, stale 120_000ms lease boundary,
          // payload tampering, duplicate completion, and replay before exploring random traces.
          for (let i = 0; i <= concurrent; i++) await step("Admit", i);
          await step("ProviderSucceed", 0);
          await step("Fail", 0);
          await step("PayloadMismatch", 0);
          await step("Admit", concurrent);
          await step("Admit", concurrent + 1);
          await step("ProviderSucceed", 1);
          await step("ExpireUrl", 1);
          await step("AdvanceTime", 0, 120_000);
          // Stale pending lease (with or without providerAudioUrl) must return superseded on late settlement.
          if (concurrent >= 2) {
            await step("ProviderSucceed", 2);
            await step("Complete", 2);
          }
          await step("Admit", 0);
          await step("Complete", 0);
          await step("Complete", 0);
          await step("Replay", 0);
          await step("PayloadMismatch", 0);
          for (const event of history) await step(event.type, event.slot, event.elapsed);

          const rows = await db.select().from(ttsRequests).where(eq(ttsRequests.userId, userId));
          expect(rows).toHaveLength(model.size);
          for (const row of rows) {
            const decoded = decodeTtsStoredRequestKey(row.requestKey);
            expect(model.get(Number(decoded.rawKey))).toMatchObject({
              id: row.id,
              status: row.status,
              attempt: row.attemptCount,
              audio: row.providerAudioUrl,
            });
          }
          const completed = [...model.values()].filter((row) => row.status === "succeeded");
          const ledger = await db
            .select()
            .from(balanceLedger)
            .where(eq(balanceLedger.userId, userId));
          expect(ledger.map((entry) => entry.metadata?.requestId).sort()).toEqual(
            billable ? completed.map((row) => row.id).sort() : [],
          );
          const expectedSpent = completed.reduce((sum, r) => sum + r.charge, 0);
          for (const entry of ledger) {
            expect(entry.type).toBe("tts");
            expect(entry.balanceAfterMicroUsd).toBeGreaterThanOrEqual(0);
          }
          const balance = await getBalanceMicroUsd(userId);
          expect(balance).toBe(initial - expectedSpent);
          expect(balance).toBeGreaterThanOrEqual(0);
          expect(balance).toBe(
            ledger.reduce<number>((sum, entry) => sum + entry.amountMicroUsd, initial),
          );
        },
      ),
      { numRuns: 30 },
    );
  },
);
