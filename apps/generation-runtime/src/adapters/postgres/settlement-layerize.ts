import {
  extractImageTaskPayload,
  type GenerationTaskLayerizeBilling,
  LAYERIZE_USER_CREDIT_CAP,
  quoteLayerizeCredits,
} from "@repo/shared";
import type postgres from "postgres";
import type { SettlementTaskRow } from "./settlement-types";

type Transaction = postgres.TransactionSql;

const LAYERIZE_PROVIDER_MODEL = "seedream-5-pro";
const LAYERIZE_COMPLIMENTARY_RECORD_TYPE = "decompose_free";
const LAYERIZE_REFUND_RECORD_TYPE = "decompose_refund";

export type LayerizeSettlementQuote = {
  actualLayerCount: number;
  providerCostCredits: number;
  reservedCredits: number;
  actualCredits: number;
  refundedCredits: number;
  sponsoredCredits: number;
  complimentary: boolean;
};

type LockedCreditRow = {
  credits: number | string;
  dailyBalance: number | string;
  subscriptionBalance: number | string;
  permanentBalance: number | string;
  crossedDay: boolean;
  crossedSubscriptionPeriod: boolean;
};

function readDecomposePayload(requestPayload: unknown) {
  const tagged = extractImageTaskPayload(requestPayload);
  if (tagged.operation !== "decompose") {
    throw new Error("layerize settlement requires a decompose payload");
  }
  return tagged;
}

export function readLayerizeBilling(requestPayload: unknown): GenerationTaskLayerizeBilling | null {
  try {
    const tagged = extractImageTaskPayload(requestPayload);
    return tagged.operation === "decompose" ? (tagged.metadata?.layerizeBilling ?? null) : null;
  } catch {
    return null;
  }
}

export function isAutomaticLayerize(
  task: Pick<SettlementTaskRow, "type" | "providerModel" | "requestPayload">,
): boolean {
  if (task.type !== "image_generate" || task.providerModel !== LAYERIZE_PROVIDER_MODEL) {
    return false;
  }
  try {
    return extractImageTaskPayload(task.requestPayload).operation === "decompose";
  } catch {
    return false;
  }
}

export function quoteLayerize(
  task: Pick<SettlementTaskRow, "requestPayload" | "creditsReserved">,
  actualLayerCount: number,
): LayerizeSettlementQuote {
  const tagged = readDecomposePayload(task.requestPayload);
  const providerCostCredits = quoteLayerizeCredits({
    layerCount: actualLayerCount,
    mode: tagged.payload.mode,
  }).finalCredits;
  const billing = readLayerizeBilling(task.requestPayload);
  const complimentary = billing?.complimentary === true;
  const reservedCredits = Math.max(0, task.creditsReserved);
  const actualCredits = complimentary
    ? 0
    : Math.min(reservedCredits, providerCostCredits, LAYERIZE_USER_CREDIT_CAP);
  const refundedCredits = Math.max(0, reservedCredits - actualCredits);

  return {
    actualLayerCount,
    providerCostCredits,
    reservedCredits,
    actualCredits,
    refundedCredits,
    sponsoredCredits: Math.max(0, providerCostCredits - actualCredits),
    complimentary,
  };
}

function layerizeMetadata(
  task: Pick<SettlementTaskRow, "taskId" | "projectId" | "providerModel">,
  quote: LayerizeSettlementQuote,
) {
  return {
    taskId: task.taskId,
    projectId: task.projectId,
    providerModel: task.providerModel,
    actualLayerCount: quote.actualLayerCount,
    providerCostCredits: quote.providerCostCredits,
    sponsoredCredits: quote.sponsoredCredits,
  };
}

function refundSourceAmounts(task: SettlementTaskRow, refundedCredits: number) {
  const refundPermanent = Math.min(refundedCredits, task.creditsFromPermanent);
  const afterPermanent = refundedCredits - refundPermanent;
  const refundSubscription = Math.min(afterPermanent, task.creditsFromSubscription);
  const refundDaily = afterPermanent - refundSubscription;
  return { refundDaily, refundSubscription, refundPermanent };
}

async function insertComplimentaryRecord(
  tx: Transaction,
  task: SettlementTaskRow,
  quote: LayerizeSettlementQuote,
): Promise<void> {
  const [account] = await tx<{ credits: number | string }[]>`
    SELECT credits
    FROM "user"
    WHERE id = ${task.userId}
    FOR UPDATE
  `;
  if (!account) throw new Error("generation task credit account was not found");

  const [existing] = await tx<{ id: string }[]>`
    SELECT id
    FROM credit_records
    WHERE user_id = ${task.userId}
      AND type = ${LAYERIZE_COMPLIMENTARY_RECORD_TYPE}
      AND metadata->>'taskId' = ${task.taskId}
    LIMIT 1
  `;
  if (existing) return;

  const [inserted] = await tx<{ id: string }[]>`
    INSERT INTO credit_records (
      user_id, type, amount, balance_before, balance_after, metadata
    )
    VALUES (
      ${task.userId},
      ${LAYERIZE_COMPLIMENTARY_RECORD_TYPE},
      0,
      ${Number(account.credits)},
      ${Number(account.credits)},
      ${tx.json({
        ...layerizeMetadata(task, quote),
        sponsoredCredits: quote.providerCostCredits,
        complimentaryReason: "first_successful_layerize",
      })}
    )
    RETURNING id
  `;
  if (!inserted) throw new Error("complimentary layerize record was not created");
}

async function annotateLayerizeSettlement(
  tx: Transaction,
  task: SettlementTaskRow,
  quote: LayerizeSettlementQuote,
): Promise<void> {
  await tx`
    UPDATE credit_records
    SET metadata = COALESCE(metadata, '{}'::jsonb) || ${tx.json({
      actualLayerCount: quote.actualLayerCount,
      actualAmount: quote.actualCredits,
      providerCostCredits: quote.providerCostCredits,
      sponsoredCredits: quote.sponsoredCredits,
      settlementStatus: "settled",
    })}
    WHERE user_id = ${task.userId}
      AND type = 'decompose'
      AND metadata->>'taskId' = ${task.taskId}
  `;
}

async function refundLayerizeReservation(
  tx: Transaction,
  task: SettlementTaskRow,
  quote: LayerizeSettlementQuote,
  sourceRefund: ReturnType<typeof refundSourceAmounts>,
): Promise<void> {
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

  const refundDaily = account.crossedDay ? 0 : sourceRefund.refundDaily;
  const refundSubscription = account.crossedSubscriptionPeriod
    ? 0
    : sourceRefund.refundSubscription;
  const refundPermanent =
    sourceRefund.refundPermanent +
    (account.crossedDay ? sourceRefund.refundDaily : 0) +
    (account.crossedSubscriptionPeriod ? sourceRefund.refundSubscription : 0);
  const balanceBefore = Number(account.credits);
  const balanceAfter = balanceBefore + quote.refundedCredits;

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
    INSERT INTO credit_records (
      user_id, type, amount, balance_before, balance_after, metadata
    )
    VALUES (
      ${task.userId},
      ${LAYERIZE_REFUND_RECORD_TYPE},
      ${quote.refundedCredits},
      ${balanceBefore},
      ${balanceAfter},
      ${tx.json({
        ...layerizeMetadata(task, quote),
        reservedAmount: quote.reservedCredits,
        actualAmount: quote.actualCredits,
        refundedAmount: quote.refundedCredits,
        refundDaily,
        refundSubscription,
        refundPermanent,
        crossedDay: account.crossedDay,
        crossedSubscriptionPeriod: account.crossedSubscriptionPeriod,
        refundReason: "unused_layer_reservation",
      })}
    )
  `;
}

export async function settleLayerizeSuccessTx(
  tx: Transaction,
  task: SettlementTaskRow,
  layerCount: number,
): Promise<number> {
  if (!isAutomaticLayerize(task)) {
    throw new Error("layerize settlement requires an automatic layerize task");
  }

  const quote = quoteLayerize(task, layerCount);
  if (task.creditsReservationStatus !== "reserved") return quote.actualCredits;

  const sourceRefund = refundSourceAmounts(task, quote.refundedCredits);
  const consumed = await tx<{ id: string }[]>`
    UPDATE generation_tasks
    SET credits_reserved = ${quote.actualCredits},
        credits_from_daily = ${task.creditsFromDaily - sourceRefund.refundDaily},
        credits_from_subscription = ${
          task.creditsFromSubscription - sourceRefund.refundSubscription
        },
        credits_from_permanent = ${task.creditsFromPermanent - sourceRefund.refundPermanent},
        credits_reservation_status = 'consumed',
        updated_at = NOW()
    WHERE id = ${task.taskId}
      AND credits_reservation_status = 'reserved'
    RETURNING id
  `;
  if (!consumed[0]) return quote.actualCredits;

  if (quote.complimentary) {
    await insertComplimentaryRecord(tx, task, quote);
    return quote.actualCredits;
  }

  if (quote.refundedCredits === 0) {
    await annotateLayerizeSettlement(tx, task, quote);
    return quote.actualCredits;
  }

  await refundLayerizeReservation(tx, task, quote, sourceRefund);
  return quote.actualCredits;
}
