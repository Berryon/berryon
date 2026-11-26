import { randomUUID } from "node:crypto";
import { eq, inArray } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { db } from "../../db";
import { creditRecords, generationTasks, user } from "../../db/schema";
import { createTestUser } from "../../test/setup";

const {
  addPermanentCredits,
  consumeReservation,
  refundCredits,
  reserveCredits,
  settleReservation,
  spendCreditsDirect,
} = await import("../credits-service");

/**
 * Property test for the credit ledger: random interleavings of reserve / consume / refund /
 * settle / direct spend / top-up, including duplicate and out-of-order settlement calls, must keep
 * balance, pools, ledger, and task holds consistent after every step.
 *
 * Seeds are fixed so failures reproduce; set CREDITS_PROPERTY_RUNS to explore more sequences.
 */

const RUNS = Number(process.env.CREDITS_PROPERTY_RUNS ?? 12);
const STEPS = 20;
const TASKS = 3;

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
    return { kind: "reserve", task: unreserved[int(unreserved.length)], amount: 1 + int(60) };
  }
  if (roll < 4) return { kind: "consume", task: live };
  if (roll < 6) return { kind: "refund", task: live };
  if (roll < 8) return { kind: "settle", task: live, actual: int(70) };
  if (roll < 9) return { kind: "spend", amount: 1 + int(40) };
  return { kind: "topup", amount: 1 + int(50) };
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
  const records = await db.select().from(creditRecords).where(eq(creditRecords.userId, userId));
  const tasks = await db.select().from(generationTasks).where(inArray(generationTasks.id, taskIds));
  return { account, records, tasks };
}

describe("credit ledger properties", () => {
  it.each(Array.from({ length: RUNS }, (_, index) => 1000 + index))(
    "seed %i keeps balance, pools, ledger, and holds consistent",
    async (seed) => {
      const next = mulberry32(seed);
      const today = new Date().toISOString().slice(0, 10);
      const dailyBalance = Math.floor(next() * 40);
      const permanentBalance = Math.floor(next() * 120);
      const account = await createTestUser({
        dailyBalance,
        permanentBalance,
        dailyGrantedAt: today,
      });
      const initial = dailyBalance + permanentBalance;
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
            const call = reserveCredits({
              userId: account.id,
              amount: op.amount,
              type: "generation",
              taskId: taskIds[op.task],
            });
            if (before.account.credits < op.amount) {
              await expect(call, context).rejects.toThrow("Insufficient credits");
            } else {
              await call;
              reservedOnce.add(op.task);
            }
            break;
          }
          case "consume":
            await consumeReservation(taskIds[op.task]);
            break;
          case "refund":
            await refundCredits({ taskId: taskIds[op.task], refundType: "generation_refund" });
            break;
          case "settle":
            await settleReservation({
              taskId: taskIds[op.task],
              actualAmount: op.actual,
              refundType: "generation_refund",
            });
            break;
          case "spend": {
            const call = spendCreditsDirect({
              userId: account.id,
              amount: op.amount,
              type: "inpaint",
            });
            if (before.account.credits < op.amount) {
              await expect(call, context).rejects.toThrow("Insufficient credits");
            } else {
              await call;
              directSpent += op.amount;
            }
            break;
          }
          case "topup":
            await addPermanentCredits(account.id, op.amount, "purchase");
            toppedUp += op.amount;
            break;
        }

        const after = await snapshot(account.id, taskIds);
        const { account: a } = after;
        // Pools are never negative and always sum to the displayed balance.
        expect(
          Math.min(a.dailyBalance, a.subscriptionBalance, a.permanentBalance),
          context,
        ).toBeGreaterThanOrEqual(0);
        expect(a.dailyBalance + a.subscriptionBalance + a.permanentBalance, context).toBe(
          a.credits,
        );
        // The ledger explains every balance movement.
        const ledgerSum = after.records.reduce((sum, record) => sum + record.amount, 0);
        expect(initial + ledgerSum, context).toBe(a.credits);
        // Credits that left the balance are held by reserved/consumed tasks or spent directly.
        const held = after.tasks
          .filter((task) => ["reserved", "consumed"].includes(task.creditsReservationStatus ?? ""))
          .reduce((sum, task) => sum + task.creditsReserved, 0);
        expect(initial + toppedUp - directSpent - held, context).toBe(a.credits);
        // A task's pool split always adds up to its hold.
        for (const task of after.tasks) {
          expect(
            task.creditsFromDaily + task.creditsFromSubscription + task.creditsFromPermanent,
            context,
          ).toBe(task.creditsReserved);
        }
        // Settlement calls on a task that is no longer reserved change nothing.
        if (["consume", "refund", "settle"].includes(op.kind)) {
          const index = (op as { task: number }).task;
          const previous = before.tasks.find((task) => task.id === taskIds[index]);
          if (previous?.creditsReservationStatus !== "reserved") {
            expect(a.credits, context).toBe(before.account.credits);
            expect(after.records.length, context).toBe(before.records.length);
          }
        }
      }
    },
  );
});
