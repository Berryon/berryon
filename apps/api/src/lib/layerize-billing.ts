import {
  type GenerationTaskLayerizeBilling,
  LAYERIZE_USER_CREDIT_CAP,
  type TaggedImageTaskPayload,
  extractImageTaskPayload,
} from "@repo/shared";
import { and, eq, inArray, sql } from "drizzle-orm";
import { db } from "../db";
import { creditRecords, generationTasks } from "../db/schema";
import {
  type CreditExecutor,
  getLockedUserCredits,
  writeCreditRecord,
} from "./credit-allowance-service";

export const LAYERIZE_COMPLIMENTARY_RECORD_TYPE = "decompose_free" as const;

function isLayerizeTaskPayload(payload: unknown): boolean {
  try {
    return extractImageTaskPayload(payload).operation === "decompose";
  } catch {
    return false;
  }
}

export function getLayerizeBillingFromPayload(
  payload: unknown,
): GenerationTaskLayerizeBilling | null {
  try {
    const tagged = extractImageTaskPayload(payload);
    return tagged.operation === "decompose" ? (tagged.metadata?.layerizeBilling ?? null) : null;
  } catch {
    return null;
  }
}

export function withLayerizeBillingMetadata(
  payload: unknown,
  billing: GenerationTaskLayerizeBilling,
): TaggedImageTaskPayload {
  const tagged = extractImageTaskPayload(payload);
  if (tagged.operation !== "decompose") return tagged;
  return {
    ...tagged,
    metadata: {
      ...(tagged.metadata ?? {}),
      layerizeBilling: billing,
    },
  };
}

/**
 * Resolve the user's promotional price while holding their user row lock.
 * A successful complimentary record permanently consumes the offer. An active
 * complimentary task temporarily claims it so concurrent submissions cannot
 * both run for free.
 */
export async function resolveLayerizeBillingForSubmissionTx(
  tx: CreditExecutor,
  userId: string,
): Promise<GenerationTaskLayerizeBilling> {
  await getLockedUserCredits(tx, userId);

  const [successfulOffer] = await tx
    .select({ id: creditRecords.id })
    .from(creditRecords)
    .where(
      and(
        eq(creditRecords.userId, userId),
        eq(creditRecords.type, LAYERIZE_COMPLIMENTARY_RECORD_TYPE),
      ),
    )
    .limit(1);

  if (successfulOffer) {
    return { complimentary: false, userChargeCap: LAYERIZE_USER_CREDIT_CAP };
  }

  const activeTasks = await tx
    .select({ requestPayload: generationTasks.requestPayload })
    .from(generationTasks)
    .where(
      and(
        eq(generationTasks.userId, userId),
        inArray(generationTasks.status, ["awaiting_submission", "queued", "running"]),
        sql`${generationTasks.requestPayload}->'metadata'->'layerizeBilling'->>'complimentary' = 'true'`,
      ),
    )
    .limit(1);

  const offerClaimed = activeTasks.some((task) => isLayerizeTaskPayload(task.requestPayload));
  return {
    complimentary: !offerClaimed,
    userChargeCap: offerClaimed ? LAYERIZE_USER_CREDIT_CAP : 0,
  };
}

export async function getLayerizeBillingOfferStatus(userId: string) {
  const [successfulOffer, activeOffer] = await Promise.all([
    creditRecordsQuery(userId),
    activeComplimentaryTaskQuery(userId),
  ]);
  return {
    complimentaryAvailable: !successfulOffer && !activeOffer,
    userChargeCap: LAYERIZE_USER_CREDIT_CAP,
  };
}

async function creditRecordsQuery(userId: string) {
  const [record] = await db
    .select({ id: creditRecords.id })
    .from(creditRecords)
    .where(
      and(
        eq(creditRecords.userId, userId),
        eq(creditRecords.type, LAYERIZE_COMPLIMENTARY_RECORD_TYPE),
      ),
    )
    .limit(1);
  return record ?? null;
}

async function activeComplimentaryTaskQuery(userId: string) {
  const [task] = await db
    .select({ id: generationTasks.id })
    .from(generationTasks)
    .where(
      and(
        eq(generationTasks.userId, userId),
        inArray(generationTasks.status, ["awaiting_submission", "queued", "running"]),
        sql`${generationTasks.requestPayload}->'metadata'->'layerizeBilling'->>'complimentary' = 'true'`,
      ),
    )
    .limit(1);
  return task ?? null;
}

export async function markComplimentaryReservationTx(
  tx: CreditExecutor,
  taskId: string,
): Promise<void> {
  await tx
    .update(generationTasks)
    .set({
      creditsReserved: 0,
      creditsFromDaily: 0,
      creditsFromSubscription: 0,
      creditsFromPermanent: 0,
      creditsReservationStatus: "reserved",
    })
    .where(eq(generationTasks.id, taskId));
}

export async function recordComplimentaryLayerizeSuccessTx(
  tx: CreditExecutor,
  params: {
    userId: string;
    taskId: string;
    projectId: string | null;
    providerModel: string;
    actualLayerCount: number;
    providerCostCredits: number;
  },
): Promise<void> {
  const userCredits = await getLockedUserCredits(tx, params.userId);
  await writeCreditRecord(tx, {
    userId: params.userId,
    type: LAYERIZE_COMPLIMENTARY_RECORD_TYPE,
    amount: 0,
    balanceBefore: userCredits.credits,
    balanceAfter: userCredits.credits,
    metadata: {
      taskId: params.taskId,
      projectId: params.projectId,
      providerModel: params.providerModel,
      actualLayerCount: params.actualLayerCount,
      providerCostCredits: params.providerCostCredits,
      sponsoredCredits: params.providerCostCredits,
      complimentaryReason: "first_successful_layerize",
    },
  });
}

export async function annotateLayerizeSettlementTx(
  tx: CreditExecutor,
  params: {
    userId: string;
    taskId: string;
    actualLayerCount: number;
    actualAmount: number;
    providerCostCredits: number;
  },
): Promise<void> {
  const settlement = JSON.stringify({
    actualLayerCount: params.actualLayerCount,
    actualAmount: params.actualAmount,
    providerCostCredits: params.providerCostCredits,
    sponsoredCredits: Math.max(0, params.providerCostCredits - params.actualAmount),
    settlementStatus: "settled",
  });
  await tx
    .update(creditRecords)
    .set({
      metadata: sql`COALESCE(${creditRecords.metadata}, '{}'::jsonb) || ${settlement}::jsonb`,
    })
    .where(
      and(
        eq(creditRecords.userId, params.userId),
        eq(creditRecords.type, "decompose"),
        sql`${creditRecords.metadata}->>'taskId' = ${params.taskId}`,
      ),
    );
}
