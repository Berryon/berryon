import { randomUUID } from "node:crypto";
import { eq, inArray } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { db } from "../../db";
import { balanceLedger, generationTasks, user } from "../../db/schema";
import { createTestUser } from "../../test/setup";

const {
  addBalance,
  consumeTaskReservation,
  InsufficientBalanceError,
  refundTaskReservation,
  reserveForTask,
  settleTaskReservation,
  spendBalanceDirect,
} = await import("../balance-service");

/**
 * Property test for the micro-USD balance ledger: random interleavings of reserve / consume /
 * refund / settle / direct spend / top-up, including duplicate and out-of-order settlement calls,
 * must keep the balance, the ledger, and task holds consistent after every step.
 *
 * Seeds are fixed so failures reproduce; set BALANCE_PROPERTY_RUNS to explore more sequences.
 */

const RUNS = Number(process.env.BALANCE_PROPERTY_RUNS ?? 12);
const STEPS = 20;
const TASKS = 3;
// Amounts span sub-cent prices (e.g. $0.0175) up to multi-dollar video runs.
const MAX_AMOUNT_MICRO_USD = 2_000_000;

function mulberry32(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Op =
  | { kind: "reserve"; task: number; amount: number }
  | { kind: "consume"; task: number }
  | { kind: "refund"; task: number }
  | { kind: "settle"; task: number; actual: number }
  | { kind: "spend"; amount: number }
  | { kind: "topup"; amount: number };

/**
 * Settlement ops target tasks that were already reserved, so duplicate and out-of-order settlement
 * (refund after consume, settle after refund, ...) shows up in every sequence.
 */
function randomOp(next: () => number, reserved: number[]): Op {
  const int = (max: number) => Math.floor(next() * max);
  const unreserved = [...Array(TASKS).keys()].filter((task) => !reserved.includes(task));
  const live = reserved.length > 0 ? reserved[int(reserved.length)] : int(TASKS);
  const roll = int(10);
  if (roll < 2 && unreserved.length > 0) {
    return {
      kind: "reserve",
      task: unreserved[int(unreserved.length)],
      amount: 1 + int(MAX_AMOUNT_MICRO_USD),
    };
  }
  if (roll < 4) return { kind: "consume", task: live };
  if (roll < 6) return { kind: "refund", task: live };
  if (roll < 8) return { kind: "settle", task: live, actual: int(MAX_AMOUNT_MICRO_USD + 200_000) };
  if (roll < 9) return { kind: "spend", amount: 1 + int(MAX_AMOUNT_MICRO_USD / 2) };
  return { kind: "topup", amount: 1 + int(MAX_AMOUNT_MICRO_USD) };
}

async function insertTask(userId: string): Promise<string> {
  const taskId = randomUUID();
  const projectId = randomUUID();
  await db.execute(/* sql */ `
    INSERT INTO projects (id, user_id, name, canvas_data, created_at, updated_at)
    VALUES ('${projectId}', '${userId}', 'p', '[]'::jsonb, NOW(), NOW())
  `);
  await db.execute(/* sql */ `
    INSERT INTO generation_tasks (id, project_id, user_id, type, status, request_payload,
                                  provider, provider_model, created_at, updated_at)
    VALUES ('${taskId}', '${projectId}', '${userId}', 'image_generate', 'queued',
            '{}'::jsonb, 'fal', 'fal/nano-banana', NOW(), NOW())
  `);
  return taskId;
}

async function snapshot(userId: string, taskIds: string[]) {
  const [account] = await db.select().from(user).where(eq(user.id, userId));
  const entries = await db.select().from(balanceLedger).where(eq(balanceLedger.userId, userId));
  const tasks = await db.select().from(generationTasks).where(inArray(generationTasks.id, taskIds));
  return { account, entries, tasks };
}

describe("balance ledger properties", () => {
  it.each(Array.from({ length: RUNS }, (_, index) => 1000 + index))(
    "seed %i keeps balance, ledger, and holds consistent",
    async (seed) => {
      const next = mulberry32(seed);
      const initial = Math.floor(next() * 3_000_000);
      const account = await createTestUser({ balanceMicroUsd: initial });
      const taskIds = await Promise.all(
        Array.from({ length: TASKS }, () => insertTask(account.id)),
      );
      const reservedOnce = new Set<number>();
      let toppedUp = 0;
      let directSpent = 0;
      const history: Op[] = [];

      for (let step = 0; step < STEPS; step += 1) {
        const op = randomOp(next, [...reservedOnce]);
        history.push(op);
        const before = await snapshot(account.id, taskIds);
        const context = `seed ${seed}, ops ${JSON.stringify(history)}`;

        switch (op.kind) {
          case "reserve": {
            // Product code reserves a task once, at submission.
            if (reservedOnce.has(op.task)) continue;
            const call = reserveForTask({
              userId: account.id,
              amountMicroUsd: op.amount,
              type: "generation",
              taskId: taskIds[op.task],
            });
            if (before.account.balanceMicroUsd < op.amount) {
              await expect(call, context).rejects.toBeInstanceOf(InsufficientBalanceError);
            } else {
              await call;
              reservedOnce.add(op.task);
            }
            break;
          }
          case "consume":
            await consumeTaskReservation(taskIds[op.task]);
            break;
          case "refund":
            await refundTaskReservation({
              taskId: taskIds[op.task],
              refundType: "generation_refund",
            });
            break;
          case "settle":
            await settleTaskReservation({
              taskId: taskIds[op.task],
              actualMicroUsd: op.actual,
              refundType: "generation_refund",
            });
            break;
          case "spend": {
            const call = spendBalanceDirect({
              userId: account.id,
              amountMicroUsd: op.amount,
              type: "inpaint",
            });
            if (before.account.balanceMicroUsd < op.amount) {
              await expect(call, context).rejects.toBeInstanceOf(InsufficientBalanceError);
            } else {
              await call;
              directSpent += op.amount;
            }
            break;
          }
          case "topup":
            await addBalance({ userId: account.id, amountMicroUsd: op.amount, type: "purchase" });
            toppedUp += op.amount;
            break;
        }

        const after = await snapshot(account.id, taskIds);
        const balance = after.account.balanceMicroUsd;
        // The balance never goes negative and stays an integer number of micro-USD.
        expect(balance, context).toBeGreaterThanOrEqual(0);
        expect(Number.isSafeInteger(balance), context).toBe(true);
        // The ledger explains every balance movement, and each entry chains to the next.
        const ledgerSum = after.entries.reduce((sum, entry) => sum + entry.amountMicroUsd, 0);
        expect(initial + ledgerSum, context).toBe(balance);
        for (const entry of after.entries) {
          expect(entry.balanceBeforeMicroUsd + entry.amountMicroUsd, context).toBe(
            entry.balanceAfterMicroUsd,
          );
        }
        // Money that left the balance is held by reserved tasks, charged by settled tasks, or
        // spent directly.
        const held = after.tasks.reduce((sum, task) => {
          if (task.reservationStatus === "reserved") return sum + task.reservedMicroUsd;
          if (task.reservationStatus === "consumed") return sum + (task.chargedMicroUsd ?? 0);
          return sum;
        }, 0);
        expect(initial + toppedUp - directSpent - held, context).toBe(balance);
        // A settled task never charges more than it reserved; a refunded one charges nothing.
        for (const task of after.tasks) {
          if (task.reservationStatus === "consumed") {
            expect(task.chargedMicroUsd ?? -1, context).toBeGreaterThanOrEqual(0);
            expect(task.chargedMicroUsd ?? 0, context).toBeLessThanOrEqual(task.reservedMicroUsd);
          }
          if (task.reservationStatus === "refunded") expect(task.chargedMicroUsd, context).toBe(0);
        }
        // Settlement calls on a task that is no longer reserved change nothing.
        if (["consume", "refund", "settle"].includes(op.kind)) {
          const index = (op as { task: number }).task;
          const previous = before.tasks.find((task) => task.id === taskIds[index]);
          if (previous?.reservationStatus !== "reserved") {
            expect(balance, context).toBe(before.account.balanceMicroUsd);
            expect(after.entries.length, context).toBe(before.entries.length);
          }
        }
      }
    },
  );
});
