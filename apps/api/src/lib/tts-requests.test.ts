import { SIGNUP_BONUS_MICRO_USD } from "@repo/shared";
import { eq } from "drizzle-orm";
import { afterEach, expect, it, vi } from "vitest";
import { db } from "../db";
import { assets, balanceLedger, ttsRequests, user } from "../db/schema";
import { createTestUser } from "../test/setup";
import { getBalanceMicroUsd } from "./balance-service";
import { admitTtsRequest, completeTtsRequest, resolveTtsUserBudgetLimits } from "./tts-requests";

afterEach(() => vi.unstubAllEnvs());

const free = { role: "user", balanceMicroUsd: SIGNUP_BONUS_MICRO_USD, hasPurchased: false };
const admin = { ...free, role: "admin" };
const paid = { ...free, hasPurchased: true };
const now = new Date("2026-01-01T00:00:00Z");
function admit(userId: string, requestKey: string, chargeMicroUsd = 1200) {
  return db.transaction((tx) =>
    admitTtsRequest(tx, { userId, requestKey, chargeMicroUsd, estimatedBytes: 100, now }),
  );
}

it("selects separate free, purchased, funded, BYOK/self-host and admin budgets", () => {
  const env = {};
  expect(resolveTtsUserBudgetLimits(free, true, env)).toEqual({
    maxInFlight: 4,
    perMinute: 30,
    perHour: 45,
    perDay: 60,
  });
  const higher = { maxInFlight: 6, perMinute: 60, perHour: 600, perDay: 3000 };
  expect(resolveTtsUserBudgetLimits(paid, true, env)).toEqual(higher);
  expect(
    resolveTtsUserBudgetLimits({ ...free, balanceMicroUsd: SIGNUP_BONUS_MICRO_USD + 1 }, true, env),
  ).toEqual(higher);
  expect(resolveTtsUserBudgetLimits(free, false, env)).toEqual(higher);
  expect(resolveTtsUserBudgetLimits(admin, true, env)).toEqual({
    maxInFlight: 8,
    perMinute: 120,
    perHour: 2000,
    perDay: Infinity,
  });
});

it("honors tier overrides cleanly without letting free-tier limits throttle admins", () => {
  const env = {
    TTS_RATE_LIMIT_MINUTE: "1",
    TTS_RATE_LIMIT_HOUR: "2",
    TTS_DAILY_LIMIT: "3",
    TTS_PAID_RATE_LIMIT_MINUTE: "4",
    TTS_PAID_RATE_LIMIT_HOUR: "5",
    TTS_PAID_DAILY_LIMIT: "6",
    TTS_ADMIN_RATE_LIMIT_MINUTE: "100",
    TTS_ADMIN_RATE_LIMIT_HOUR: "1000",
  };
  expect(resolveTtsUserBudgetLimits(free, true, env)).toMatchObject({
    perMinute: 1,
    perHour: 2,
    perDay: 3,
  });
  expect(resolveTtsUserBudgetLimits(paid, true, env)).toMatchObject({
    perMinute: 4,
    perHour: 5,
    perDay: 6,
  });
  expect(resolveTtsUserBudgetLimits(admin, true, env)).toMatchObject({
    perMinute: 100,
    perHour: 1000,
    perDay: Infinity,
  });
});

it.each([
  ["free", false, "rate-limited"],
  ["purchased", true, "admitted"],
  ["admin", false, "admitted"],
] as const)(
  "applies the daily limit after 60 prior requests to %s",
  async (role, hasPurchased, kind) => {
    vi.stubEnv("TTS_DAILY_LIMIT", "60");
    const { id } = await createTestUser({ balanceMicroUsd: SIGNUP_BONUS_MICRO_USD });
    await db
      .update(user)
      .set({ role: role === "admin" ? role : "user", hasPurchased })
      .where(eq(user.id, id));
    await db.insert(ttsRequests).values(
      Array.from({ length: 60 }, (_, i) => ({
        userId: id,
        requestKey: String(i),
        status: "failed" as const,
        createdAt: new Date(+now - 7_200_000),
      })),
    );
    const result = await admit(id, "another");
    expect(result.kind).toBe(kind);
    if (kind === "rate-limited")
      expect(result).toMatchObject({ window: "day", retryAfterSeconds: 79_200 });
  },
);

it.each([
  ["minute", "TTS_RATE_LIMIT_MINUTE", 60_000, 1],
  ["hour", "TTS_RATE_LIMIT_HOUR", 90_123, 3510],
  ["day", "TTS_DAILY_LIMIT", 3_600_500, 82800],
] as const)(
  "rounds up from the oldest %s timestamp",
  async (window, key, age, retryAfterSeconds) => {
    vi.stubEnv(key, "2");
    const { id } = await createTestUser({ balanceMicroUsd: SIGNUP_BONUS_MICRO_USD });
    await db.insert(ttsRequests).values(
      [age, 100].map((ms) => ({
        userId: id,
        requestKey: String(ms),
        status: "failed" as const,
        createdAt: new Date(+now - ms),
      })),
    );
    expect(await admit(id, "next")).toMatchObject({
      kind: "rate-limited",
      window,
      retryAfterSeconds,
    });
  },
);

it("serializes competing admissions when only one synthesis fits", async () => {
  const { id } = await createTestUser({ balanceMicroUsd: 2399 });
  const results = await Promise.all([admit(id, "a"), admit(id, "b")]);
  expect(results.map((r) => r.kind).sort()).toEqual(["admitted", "insufficient-balance"]);
  expect(await db.select().from(ttsRequests)).toHaveLength(1);
  expect(await getBalanceMicroUsd(id)).toBe(2399);
});

it("rolls the debit, asset and claim back together and rejects a second completion", async () => {
  const { id } = await createTestUser({ balanceMicroUsd: 1200 });
  const admitted = await admit(id, "key");
  if (admitted.kind !== "admitted") throw new Error(admitted.kind);
  const input = {
    userId: id,
    requestId: admitted.requestId,
    attemptCount: 1,
    now,
    title: "voice",
    r2Key: "audio.wav",
    r2Url: "https://cdn.example/audio.wav",
    fileSize: 20,
    mimeType: "audio/wav",
    durationSeconds: 1,
    chargeMicroUsd: 1200,
    metadata: {
      model: "kokoro" as const,
      voiceId: "af_heart",
      charCount: 1,
      supplierMicroUsd: 1000,
    },
  };
  await expect(
    db.transaction(async (tx) => {
      expect((await completeTtsRequest(tx, input)).kind).toBe("completed");
      throw new Error("rollback");
    }),
  ).rejects.toThrow("rollback");
  expect(await db.select().from(assets)).toHaveLength(0);
  expect(await db.select().from(balanceLedger)).toHaveLength(0);
  expect(await getBalanceMicroUsd(id)).toBe(1200);
  const finish = () => db.transaction((tx) => completeTtsRequest(tx, input));
  const results = await Promise.all([finish(), finish()]);
  expect(results.map((r) => r.kind).sort()).toEqual(["completed", "superseded"]);
  expect(await db.select().from(balanceLedger)).toHaveLength(1);
  expect(await getBalanceMicroUsd(id)).toBe(0);
});

it("blocks late completion once a pending lease expires so a competing admission cannot overdraft", async () => {
  const { id } = await createTestUser({ balanceMicroUsd: 1200 });
  const reqA = await admit(id, "a", 1200);
  if (reqA.kind !== "admitted") throw new Error(reqA.kind);

  const expiredAt = new Date(+now + 120_000);
  const reqB = await db.transaction((tx) =>
    admitTtsRequest(tx, {
      userId: id,
      requestKey: "b",
      chargeMicroUsd: 1200,
      estimatedBytes: 100,
      now: expiredAt,
    }),
  );
  if (reqB.kind !== "admitted") throw new Error(reqB.kind);

  const completionInput = (requestId: string, r2Key: string) => ({
    userId: id,
    requestId,
    attemptCount: 1,
    now: expiredAt,
    title: "voice",
    r2Key,
    r2Url: `https://cdn.example/${r2Key}`,
    fileSize: 20,
    mimeType: "audio/wav",
    durationSeconds: 1,
    chargeMicroUsd: 1200,
    metadata: {
      model: "kokoro" as const,
      voiceId: "af_heart",
      charCount: 1,
      supplierMicroUsd: 1000,
    },
  });

  const lateA = await db.transaction((tx) =>
    completeTtsRequest(tx, completionInput(reqA.requestId, "a.wav")),
  );
  expect(lateA).toEqual({ kind: "superseded" });
  expect(await getBalanceMicroUsd(id)).toBe(1200);

  const validB = await db.transaction((tx) =>
    completeTtsRequest(tx, completionInput(reqB.requestId, "b.wav")),
  );
  expect(validB.kind).toBe("completed");
  expect(await db.select().from(balanceLedger)).toHaveLength(1);
  expect(await getBalanceMicroUsd(id)).toBe(0);
});
