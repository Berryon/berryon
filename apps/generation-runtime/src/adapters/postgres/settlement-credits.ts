import { taggedImageTaskPayloadSchema } from "@repo/shared";
import type postgres from "postgres";
import type { SettlementTaskRow } from "./settlement-types";

type Transaction = postgres.TransactionSql;

type LockedCreditRow = {
  credits: number;
  dailyBalance: number;
  subscriptionBalance: number;
  permanentBalance: number;
  crossedDay: boolean;
  crossedSubscriptionPeriod: boolean;
};

export function refundRecordType(
  task: SettlementTaskRow,
): "generation_refund" | "decompose_refund" | "video_refund" {
  if (task.type !== "image_generate") return "video_refund";

  const parsed = taggedImageTaskPayloadSchema.safeParse(task.requestPayload);
  return parsed.success && parsed.data.operation === "decompose"
    ? "decompose_refund"
    : "generation_refund";
}

export async function consumeReservationTx(
  tx: Transaction,
  task: SettlementTaskRow,
): Promise<void> {
  if (task.creditsReservationStatus !== "reserved") return;
  await tx`
    UPDATE generation_tasks
    SET credits_reservation_status = 'consumed',
        updated_at = NOW()
    WHERE id = ${task.taskId}
      AND credits_reservation_status = 'reserved'
  `;
}

export async function refundReservationTx(
  tx: Transaction,
  task: SettlementTaskRow,
  refundReason: "task_failed" | "task_cancelled",
): Promise<void> {
  if (task.creditsReservationStatus !== "reserved") return;

  const [account] = await tx<LockedCreditRow[]>`
    SELECT
      u.credits,
      u.daily_balance AS "dailyBalance",
      u.subscription_balance AS "subscriptionBalance",
      u.permanent_balance AS "permanentBalance",
      ((t.created_at AT TIME ZONE u.timezone)::date
        <> (NOW() AT TIME ZONE u.timezone)::date) AS "crossedDay",
      NOT (
        u.subscription_current_period_start IS NOT NULL
        AND u.subscription_current_period_end IS NOT NULL
        AND t.created_at >= u.subscription_current_period_start
        AND t.created_at < u.subscription_current_period_end
      ) AS "crossedSubscriptionPeriod"
    FROM "user" AS u
    JOIN generation_tasks AS t ON t.user_id = u.id
    WHERE t.id = ${task.taskId}
    FOR UPDATE OF u
  `;
  if (!account) throw new Error("generation task credit account was not found");

  const refundDaily = account.crossedDay ? 0 : task.creditsFromDaily;
  const refundSubscription = account.crossedSubscriptionPeriod ? 0 : task.creditsFromSubscription;
  const refundPermanent =
    task.creditsFromPermanent +
    (account.crossedDay ? task.creditsFromDaily : 0) +
    (account.crossedSubscriptionPeriod ? task.creditsFromSubscription : 0);
  const totalRefund = refundDaily + refundSubscription + refundPermanent;
  const balanceAfter = account.credits + totalRefund;

  await tx`
    UPDATE "user"
    SET daily_balance = daily_balance + ${refundDaily},
        subscription_balance = subscription_balance + ${refundSubscription},
        permanent_balance = permanent_balance + ${refundPermanent},
        credits = ${balanceAfter},
        updated_at = NOW()
    WHERE id = ${task.userId}
  `;
  await tx`
    UPDATE generation_tasks
    SET credits_reservation_status = 'refunded',
        updated_at = NOW()
    WHERE id = ${task.taskId}
      AND credits_reservation_status = 'reserved'
  `;

  if (totalRefund === 0) return;
  await tx`
    INSERT INTO credit_records (
      user_id, type, amount, balance_before, balance_after, metadata
    )
    VALUES (
      ${task.userId},
      ${refundRecordType(task)},
      ${totalRefund},
      ${account.credits},
      ${balanceAfter},
      ${tx.json({
        taskId: task.taskId,
        projectId: task.projectId,
        refundDaily,
        refundSubscription,
        refundPermanent,
        crossedDay: account.crossedDay,
        crossedSubscriptionPeriod: account.crossedSubscriptionPeriod,
        refundReason,
        creditsReservationStatus: "refunded",
      })}
    )
  `;
}
