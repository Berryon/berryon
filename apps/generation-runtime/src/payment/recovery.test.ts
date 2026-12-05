import { describe, expect, it, vi } from "vitest";
import type { PostgresClient } from "../outbox/repository";
import type { PaymentNotificationWorkflowBindingLike } from "./dispatch";
import {
  findRecoverablePaymentNotifications,
  isRecoverablePaymentNotification,
  PAYMENT_NOTIFICATION_FAILED_RETENTION_MS,
  PAYMENT_NOTIFICATION_SENT_RETENTION_MS,
  PAYMENT_NOTIFICATION_STALE_AFTER_MS,
  type PaymentNotificationRecoveryRow,
  purgePaymentNotificationRetention,
  recoverPaymentNotifications,
} from "./recovery";

const NOW = new Date("2026-08-18T12:00:00.000Z");
const ID_1 = "00000000-0000-4000-8000-000000000001";
const ID_2 = "00000000-0000-4000-8000-000000000002";
const ID_3 = "00000000-0000-4000-8000-000000000003";
const ID_4 = "00000000-0000-4000-8000-000000000004";
const ID_5 = "00000000-0000-4000-8000-000000000005";
const ID_6 = "00000000-0000-4000-8000-000000000006";

type RetentionRow = PaymentNotificationRecoveryRow & {
  sentAt: Date | null;
  updatedAt: Date;
};

function row(
  id: string,
  status: PaymentNotificationRecoveryRow["status"],
  values: Partial<
    Pick<PaymentNotificationRecoveryRow, "nextAttemptAt" | "processingStartedAt" | "createdAt">
  > = {},
): RetentionRow {
  return {
    id,
    status,
    nextAttemptAt: values.nextAttemptAt ?? NOW,
    processingStartedAt: values.processingStartedAt ?? null,
    createdAt: values.createdAt ?? NOW,
    sentAt: null,
    updatedAt: NOW,
  };
}

class FakeRecoveryClient {
  readonly calls: Array<{ query: string; values: readonly unknown[] }> = [];

  constructor(readonly rows: RetentionRow[]) {}

  async unsafe<T>(query: string, values: readonly unknown[] = []): Promise<T> {
    this.calls.push({ query, values });
    if (query.trimStart().startsWith("SELECT")) {
      const now = new Date(String(values[0]));
      const staleAfterMs = now.getTime() - new Date(String(values[1])).getTime();
      const batchSize = Number(values[2]);
      const result = this.rows
        .filter((candidate) => isRecoverablePaymentNotification(candidate, now, staleAfterMs))
        .sort((left, right) => {
          const nextAttempt =
            new Date(String(left.nextAttemptAt)).getTime() -
            new Date(String(right.nextAttemptAt)).getTime();
          if (nextAttempt !== 0) return nextAttempt;
          const created =
            new Date(String(left.createdAt)).getTime() -
            new Date(String(right.createdAt)).getTime();
          return created !== 0 ? created : left.id.localeCompare(right.id);
        })
        .slice(0, batchSize)
        .map(({ id, status, nextAttemptAt, processingStartedAt, createdAt }) => ({
          id,
          status,
          nextAttemptAt,
          processingStartedAt,
          createdAt,
        }));
      return result as T;
    }
    if (query.trimStart().startsWith("UPDATE")) {
      const candidate = this.rows.find((row) => row.id === values[1]);
      if (candidate && (candidate.status === "pending" || candidate.status === "processing")) {
        candidate.status = "failed";
        candidate.processingStartedAt = null;
        candidate.updatedAt = NOW;
      }
      return [] as T;
    }

    const sentBefore = new Date(String(values[0])).getTime();
    const failedBefore = new Date(String(values[1])).getTime();
    const deleted = this.rows.filter((candidate) => {
      const oldSent =
        candidate.status === "sent" &&
        candidate.sentAt !== null &&
        candidate.sentAt.getTime() < sentBefore;
      const oldFailed =
        candidate.status === "failed" && candidate.updatedAt.getTime() < failedBefore;
      return oldSent || oldFailed;
    });
    return deleted.map(({ id }) => ({ id })) as T;
  }
}

function clientFor(fake: FakeRecoveryClient): Pick<PostgresClient, "unsafe"> {
  return fake as unknown as Pick<PostgresClient, "unsafe">;
}

function workflowBinding(
  options: { duplicateIds?: string[]; invalidIds?: string[] } = {},
): PaymentNotificationWorkflowBindingLike {
  const duplicateIds = new Set(options.duplicateIds ?? []);
  const invalidIds = new Set(options.invalidIds ?? []);
  return {
    create: vi.fn().mockImplementation(async ({ id }: { id: string }) => {
      if (duplicateIds.has(id)) throw new Error("workflow instance already exists");
      return { id, status: vi.fn() };
    }),
    get: vi.fn().mockImplementation(async (id: string) => ({
      id,
      status: vi.fn().mockResolvedValue({ status: invalidIds.has(id) ? "complete" : "running" }),
    })),
  };
}

describe("payment notification recovery", () => {
  it("selects due pending and 60-second stale processing rows, excluding terminal and fresh rows", async () => {
    const staleStartedAt = new Date(NOW.getTime() - PAYMENT_NOTIFICATION_STALE_AFTER_MS);
    const fake = new FakeRecoveryClient([
      row(ID_4, "processing", {
        processingStartedAt: staleStartedAt,
        nextAttemptAt: new Date(NOW.getTime() + 60 * 60 * 1_000),
        createdAt: new Date(NOW.getTime() - 4_000),
      }),
      row(ID_2, "pending", {
        nextAttemptAt: new Date(NOW.getTime() - 1_000),
        createdAt: new Date(NOW.getTime() - 2_000),
      }),
      row(ID_1, "pending", {
        nextAttemptAt: new Date(NOW.getTime() - 1_000),
        createdAt: new Date(NOW.getTime() - 3_000),
      }),
      row(ID_3, "pending", { nextAttemptAt: new Date(NOW.getTime() + 1_000) }),
      row(ID_5, "processing", {
        processingStartedAt: new Date(NOW.getTime() - 59_000),
      }),
      row(ID_6, "sent", { nextAttemptAt: new Date(NOW.getTime() - 10_000) }),
    ]);

    const selected = await findRecoverablePaymentNotifications(clientFor(fake), {
      now: NOW,
      batchSize: 100,
    });

    expect(selected.map((candidate) => candidate.id)).toEqual([ID_1, ID_2, ID_4]);
    expect(fake.calls[0]?.query).toContain("status = 'pending'");
    expect(fake.calls[0]?.query).toContain("status = 'processing'");
    expect(fake.calls[0]?.query).toContain("ORDER BY next_attempt_at ASC, created_at ASC, id ASC");
    expect(fake.calls[0]?.values[1]).toBe(
      new Date(NOW.getTime() - PAYMENT_NOTIFICATION_STALE_AFTER_MS).toISOString(),
    );
  });

  it("honors the bounded batch limit after deterministic ordering", async () => {
    const fake = new FakeRecoveryClient([
      row(ID_3, "pending", {
        nextAttemptAt: new Date(NOW.getTime() - 2_000),
        createdAt: new Date(NOW.getTime() - 1_000),
      }),
      row(ID_2, "pending", {
        nextAttemptAt: new Date(NOW.getTime() - 2_000),
        createdAt: new Date(NOW.getTime() - 1_000),
      }),
      row(ID_1, "pending", {
        nextAttemptAt: new Date(NOW.getTime() - 3_000),
      }),
    ]);

    const selected = await findRecoverablePaymentNotifications(clientFor(fake), {
      now: NOW,
      batchSize: 2,
    });

    expect(selected.map((candidate) => candidate.id)).toEqual([ID_1, ID_2]);
    expect(fake.calls[0]?.values[2]).toBe(2);
  });

  it("dispatches the same IDs, treats active duplicates as harmless, and only reports invalid instances", async () => {
    const fake = new FakeRecoveryClient([
      row(ID_1, "pending", { nextAttemptAt: new Date(NOW.getTime() - 1_000) }),
      row(ID_2, "processing", {
        processingStartedAt: new Date(NOW.getTime() - PAYMENT_NOTIFICATION_STALE_AFTER_MS),
      }),
    ]);
    const workflow = workflowBinding({ duplicateIds: [ID_1, ID_2], invalidIds: [ID_2] });

    const summary = await recoverPaymentNotifications(clientFor(fake), workflow, { now: NOW });

    expect(workflow.create).toHaveBeenCalledTimes(2);
    const createMock = workflow.create as unknown as ReturnType<typeof vi.fn>;
    expect(createMock.mock.calls.map(([input]) => input.id)).toEqual([ID_1, ID_2]);
    expect(workflow.get).toHaveBeenCalledWith(ID_1);
    expect(workflow.get).toHaveBeenCalledWith(ID_2);
    expect(summary).toMatchObject({
      scanned: 2,
      created: 0,
      duplicates: 2,
      purged: 0,
      dispatchFailures: [],
    });
    expect(summary.invalidInstances).toEqual([{ notificationId: ID_2, status: "complete" }]);
    expect(fake.rows.find((candidate) => candidate.id === ID_2)?.status).toBe("failed");
    expect(fake.calls.some(({ query }) => query.trimStart().startsWith("UPDATE"))).toBe(true);
  });

  it("purges sent rows after 30 days and failed rows after 90 days with strict cutoffs", async () => {
    const oldSent = row(ID_1, "sent");
    oldSent.sentAt = new Date(NOW.getTime() - PAYMENT_NOTIFICATION_SENT_RETENTION_MS - 1);
    const boundarySent = row(ID_2, "sent");
    boundarySent.sentAt = new Date(NOW.getTime() - PAYMENT_NOTIFICATION_SENT_RETENTION_MS);
    const oldFailed = row(ID_3, "failed");
    oldFailed.updatedAt = new Date(NOW.getTime() - PAYMENT_NOTIFICATION_FAILED_RETENTION_MS - 1);
    const freshFailed = row(ID_4, "failed");
    freshFailed.updatedAt = new Date(NOW.getTime() - PAYMENT_NOTIFICATION_FAILED_RETENTION_MS);
    const fake = new FakeRecoveryClient([oldSent, boundarySent, oldFailed, freshFailed]);

    const purged = await purgePaymentNotificationRetention(clientFor(fake), NOW);

    expect(purged).toBe(2);
    expect(fake.calls[0]?.query).toContain("status = 'sent'");
    expect(fake.calls[0]?.query).toContain("status = 'failed'");
  });
});
