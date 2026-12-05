/**
 * Admission/completion decisions without a provider or a live transaction.
 *
 * The fake transaction records the order of SQL builders the helpers use. The F7 acceptance depends
 * on that order: the owner `user` row MUST be locked (`for("update")`) before the quota is read and
 * before any request/asset row is written.
 */

import { describe, expect, it } from "vitest";
import { assets, ttsRequests, user, userStorageUsage } from "../db/schema";
import {
  admitTtsRequest,
  completeTtsRequest,
  DEFAULT_TTS_BUDGET_LIMITS,
  estimateTtsStorageBytes,
  getTtsBudgetLimits,
  TTS_MAX_ATTEMPTS,
  TTS_PENDING_STALE_MS,
} from "./tts-requests";

const TABLE_NAMES = new Map<unknown, string>([
  [user, "user"],
  [userStorageUsage, "user_storage_usage"],
  [ttsRequests, "tts_requests"],
  [assets, "assets"],
]);

const EMPTY_STORAGE_COUNTERS = {
  totalBytes: 0,
  imageCount: 0,
  videoCount: 0,
  promptCount: 0,
  canvasUploadBytes: 0,
  canvasUploadCount: 0,
};

const EMPTY_PLAN_ROW = [{ planTier: "free", subscriptionStatus: "inactive" }];

/**
 * Minimal Drizzle transaction stand-in. `tableRows` gives the result rows per table, consumed per
 * query in call order; `operations` records `select:`/`lock:`/`insert:`/`update:` steps.
 */
function createRecordingTransaction(tableRows: Map<unknown, unknown[][]>) {
  const operations: string[] = [];
  const setCalls: unknown[] = [];
  const consumed = new Map<unknown, number>();
  const nameOf = (table: unknown) => TABLE_NAMES.get(table) ?? "unknown";
  const takeRows = (table: unknown) => {
    const index = consumed.get(table) ?? 0;
    consumed.set(table, index + 1);
    return tableRows.get(table)?.[index] ?? [];
  };

  function createBuilder(initialTable: unknown) {
    let table = initialTable;
    const builder = {
      from(target: unknown) {
        table = target;
        operations.push(`select:${nameOf(target)}`);
        return builder;
      },
      where() {
        return builder;
      },
      limit() {
        return builder;
      },
      for() {
        operations.push(`lock:${nameOf(table)}`);
        return builder;
      },
      set(values: unknown) {
        setCalls.push(values);
        return builder;
      },
      values() {
        return builder;
      },
      returning() {
        return builder;
      },
      onConflictDoUpdate() {
        return builder;
      },
      // biome-ignore lint/suspicious/noThenProperty: the fake mirrors a thenable Drizzle query builder.
      then(resolve: (value: unknown[]) => void, reject?: (reason: unknown) => void) {
        Promise.resolve(takeRows(table)).then(resolve, reject);
        return builder;
      },
    };
    return builder;
  }

  const tx = {
    select() {
      return createBuilder(undefined);
    },
    insert(table: unknown) {
      operations.push(`insert:${nameOf(table)}`);
      return createBuilder(table);
    },
    update(table: unknown) {
      operations.push(`update:${nameOf(table)}`);
      return createBuilder(table);
    },
  };

  return { tx, operations, setCalls };
}

function findOperation(operations: string[], name: string): number {
  const index = operations.indexOf(name);
  expect(index).toBeGreaterThanOrEqual(0);
  return index;
}

describe("TTS admission budget and storage estimate helpers", () => {
  it("uses the documented defaults and honors environment overrides", () => {
    expect(getTtsBudgetLimits({})).toEqual(DEFAULT_TTS_BUDGET_LIMITS);
    expect(getTtsBudgetLimits({})).toEqual({ perMinute: 20, perHour: 200, perDay: 60 });
    expect(
      getTtsBudgetLimits({
        TTS_RATE_LIMIT_MINUTE: "5",
        TTS_RATE_LIMIT_HOUR: "50",
        TTS_DAILY_LIMIT: "10",
      }),
    ).toEqual({ perMinute: 5, perHour: 50, perDay: 10 });
  });

  it("falls back to defaults for invalid budget values", () => {
    expect(getTtsBudgetLimits({ TTS_RATE_LIMIT_MINUTE: "0", TTS_DAILY_LIMIT: "nope" })).toEqual(
      DEFAULT_TTS_BUDGET_LIMITS,
    );
  });

  it("estimates storage with a 4 KB/char slope, a 512 KB floor and the 10 MB download cap", () => {
    expect(estimateTtsStorageBytes(1)).toBe(512 * 1024);
    expect(estimateTtsStorageBytes(100)).toBe(512 * 1024);
    expect(estimateTtsStorageBytes(500)).toBe(500 * 4 * 1024);
    expect(estimateTtsStorageBytes(10_000)).toBe(10 * 1024 * 1024);
  });

  it("keeps the stale window and retry cap aligned with the documented policy", () => {
    expect(TTS_PENDING_STALE_MS).toBe(2 * 60 * 1000);
    expect(TTS_MAX_ATTEMPTS).toBe(3);
  });
});

describe("TTS admission user-row lock order (F7)", () => {
  it("locks the user row before its budget read, quota read and pending insert", async () => {
    const { tx, operations } = createRecordingTransaction(
      new Map<unknown, unknown[][]>([
        [user, [[{ id: "user-1" }], EMPTY_PLAN_ROW]],
        [
          ttsRequests,
          [[], [{ minute: 0, hour: 0, day: 0 }], [{ id: "request-1", attemptCount: 1 }]],
        ],
        [userStorageUsage, [[EMPTY_STORAGE_COUNTERS]]],
      ]),
    );

    const result = await admitTtsRequest(tx as never, {
      userId: "user-1",
      requestKey: "key-1",
      estimatedBytes: estimateTtsStorageBytes(20),
    });

    expect(result).toEqual({
      kind: "admitted",
      requestId: "request-1",
      attemptCount: 1,
      providerAudioUrl: null,
    });
    expect(operations.slice(0, 2)).toEqual(["select:user", "lock:user"]);
    const lockAt = findOperation(operations, "lock:user");
    const quotaAt = findOperation(operations, "select:user_storage_usage");
    const insertAt = findOperation(operations, "insert:tts_requests");
    expect(lockAt).toBeLessThan(quotaAt);
    expect(quotaAt).toBeLessThan(insertAt);
  });
});

type TtsRequestRow = typeof ttsRequests.$inferSelect;

function ttsRequestRow(overrides: Partial<TtsRequestRow> = {}): TtsRequestRow {
  return {
    id: "request-1",
    userId: "user-1",
    requestKey: "key-1",
    status: "pending",
    attemptCount: 1,
    assetId: null,
    errorCode: null,
    lastAttemptAt: new Date(),
    providerAudioUrl: null,
    createdAt: new Date(Date.now() - 60_000),
    completedAt: null,
    ...overrides,
  };
}

describe("TTS attempt lease and provider result recovery (R1/R2)", () => {
  it("returns in-progress for a fresh attempt lease even when created_at is old (R1)", async () => {
    const { tx, operations } = createRecordingTransaction(
      new Map<unknown, unknown[][]>([
        [user, [[{ id: "user-1" }]]],
        [
          ttsRequests,
          [
            [
              ttsRequestRow({
                createdAt: new Date(Date.now() - 3 * 60_000),
                lastAttemptAt: new Date(),
              }),
            ],
          ],
        ],
      ]),
    );

    const result = await admitTtsRequest(tx as never, {
      userId: "user-1",
      requestKey: "key-1",
      estimatedBytes: estimateTtsStorageBytes(20),
    });

    expect(result).toEqual({ kind: "in-progress" });
    expect(operations).not.toContain("update:tts_requests");
    expect(operations).not.toContain("insert:tts_requests");
  });

  it("takes over a stale pending row and refreshes the attempt lease (R1)", async () => {
    const staleAt = new Date(Date.now() - 3 * 60_000);
    const startedAt = Date.now();
    const { tx, setCalls } = createRecordingTransaction(
      new Map<unknown, unknown[][]>([
        [user, [[{ id: "user-1" }], EMPTY_PLAN_ROW]],
        [
          ttsRequests,
          [
            [ttsRequestRow({ createdAt: staleAt, lastAttemptAt: staleAt })],
            [{ minute: 0, hour: 0, day: 0 }],
            [{ id: "request-1", attemptCount: 2 }],
          ],
        ],
        [userStorageUsage, [[EMPTY_STORAGE_COUNTERS]]],
      ]),
    );

    const result = await admitTtsRequest(tx as never, {
      userId: "user-1",
      requestKey: "key-1",
      estimatedBytes: estimateTtsStorageBytes(20),
    });

    expect(result).toEqual({
      kind: "admitted",
      requestId: "request-1",
      attemptCount: 2,
      providerAudioUrl: null,
    });
    const updateSet = setCalls.at(-1) as { attemptCount?: number; lastAttemptAt?: Date };
    expect(updateSet.attemptCount).toBe(2);
    expect(updateSet.lastAttemptAt).toBeInstanceOf(Date);
    expect(updateSet.lastAttemptAt?.getTime()).toBeGreaterThanOrEqual(startedAt);
  });

  it("recovers a failed attempt's provider result without a budget read (R2)", async () => {
    const providerAudioUrl = "https://fal.example.test/kokoro/audio.wav";
    const { tx, operations } = createRecordingTransaction(
      new Map<unknown, unknown[][]>([
        [user, [[{ id: "user-1" }], EMPTY_PLAN_ROW]],
        [
          ttsRequests,
          [
            [
              ttsRequestRow({
                status: "failed",
                errorCode: "TTS_GENERATION_FAILED",
                providerAudioUrl,
              }),
            ],
            [{ id: "request-1", attemptCount: 2 }],
          ],
        ],
        [userStorageUsage, [[EMPTY_STORAGE_COUNTERS]]],
      ]),
    );

    const result = await admitTtsRequest(tx as never, {
      userId: "user-1",
      requestKey: "key-1",
      estimatedBytes: estimateTtsStorageBytes(20),
    });

    expect(result).toEqual({
      kind: "admitted",
      requestId: "request-1",
      attemptCount: 2,
      providerAudioUrl,
    });
    // Only the idempotency lookup reads tts_requests: the budget count query is skipped because
    // reusing a stored result spends no provider money.
    expect(operations.filter((operation) => operation === "select:tts_requests")).toHaveLength(1);
    expect(operations).toContain("select:user_storage_usage");
  });

  it("recovers the provider result after a stale pending takeover (R2)", async () => {
    const providerAudioUrl = "https://fal.example.test/kokoro/audio.wav";
    const staleAt = new Date(Date.now() - 3 * 60_000);
    const { tx } = createRecordingTransaction(
      new Map<unknown, unknown[][]>([
        [user, [[{ id: "user-1" }], EMPTY_PLAN_ROW]],
        [
          ttsRequests,
          [
            [ttsRequestRow({ createdAt: staleAt, lastAttemptAt: staleAt, providerAudioUrl })],
            [{ id: "request-1", attemptCount: 2 }],
          ],
        ],
        [userStorageUsage, [[EMPTY_STORAGE_COUNTERS]]],
      ]),
    );

    const result = await admitTtsRequest(tx as never, {
      userId: "user-1",
      requestKey: "key-1",
      estimatedBytes: estimateTtsStorageBytes(20),
    });

    expect(result).toMatchObject({ kind: "admitted", attemptCount: 2, providerAudioUrl });
  });

  it("blocks taking over a stale pending row at the attempt limit (R1)", async () => {
    const staleAt = new Date(Date.now() - 3 * 60_000);
    const { tx, operations } = createRecordingTransaction(
      new Map<unknown, unknown[][]>([
        [user, [[{ id: "user-1" }]]],
        [
          ttsRequests,
          [[ttsRequestRow({ createdAt: staleAt, lastAttemptAt: staleAt, attemptCount: 3 })]],
        ],
      ]),
    );

    const result = await admitTtsRequest(tx as never, {
      userId: "user-1",
      requestKey: "key-1",
      estimatedBytes: estimateTtsStorageBytes(20),
    });

    expect(result).toEqual({ kind: "attempts-exhausted" });
    expect(operations).not.toContain("update:tts_requests");
  });
});

describe("TTS completion user-row lock order (F7)", () => {
  it("locks the user row before the quota read, request claim and asset insert", async () => {
    const { tx, operations } = createRecordingTransaction(
      new Map<unknown, unknown[][]>([
        [user, [[{ id: "user-1" }], EMPTY_PLAN_ROW]],
        [userStorageUsage, [[EMPTY_STORAGE_COUNTERS]]],
        [ttsRequests, [[{ id: "request-1" }]]],
        [
          assets,
          [
            [
              {
                id: "asset-1",
                r2Url: "https://cdn.test/a.wav",
                title: "a.wav",
                mimeType: "audio/wav",
                duration: 2,
              },
            ],
          ],
        ],
      ]),
    );

    const result = await completeTtsRequest(tx as never, {
      userId: "user-1",
      requestId: "request-1",
      attemptCount: 1,
      title: "a.wav",
      r2Key: "assets/user-1/tts-1.wav",
      r2Url: "https://cdn.test/assets/user-1/tts-1.wav",
      mimeType: "audio/wav",
      fileSize: 2048,
      durationSeconds: 2,
    });

    expect(result.kind).toBe("completed");
    if (result.kind !== "completed") throw new Error("expected completion");
    expect(result.result).toEqual({
      assetId: "asset-1",
      url: "https://cdn.test/a.wav",
      title: "a.wav",
      mimeType: "audio/wav",
      durationSeconds: 2,
    });
    expect(operations.slice(0, 2)).toEqual(["select:user", "lock:user"]);
    const lockAt = findOperation(operations, "lock:user");
    const quotaAt = findOperation(operations, "select:user_storage_usage");
    const claimAt = findOperation(operations, "update:tts_requests");
    const insertAt = findOperation(operations, "insert:assets");
    expect(lockAt).toBeLessThan(quotaAt);
    expect(quotaAt).toBeLessThan(claimAt);
    expect(claimAt).toBeLessThan(insertAt);
  });
});
