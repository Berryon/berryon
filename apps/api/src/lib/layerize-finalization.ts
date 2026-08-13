import { type TaggedImageTaskPayload, quoteLayerizeCredits } from "@repo/shared";
import type { generationTasks } from "../db/schema";
import type { CreditExecutor } from "./credit-allowance-service";
import { consumeReservation, settleReservation } from "./credits-service";
import type { ClaimedTaskExecutionPayload } from "./generation-task-repository";
import {
  annotateLayerizeSettlementTx,
  getLayerizeBillingFromPayload,
  recordComplimentaryLayerizeSuccessTx,
} from "./layerize-billing";

export async function settleLayerizeSuccessTx(
  tx: CreditExecutor,
  params: {
    task: ClaimedTaskExecutionPayload;
    tagged: TaggedImageTaskPayload;
    layerCount: number;
  },
): Promise<number> {
  const { task, tagged, layerCount } = params;
  const providerCostCredits = quoteLayerizeCredits({
    layerCount,
    mode: tagged.operation === "decompose" ? tagged.payload.mode : undefined,
  }).finalCredits;
  const layerizeBilling = getLayerizeBillingFromPayload(task.requestPayload);
  const actualCredits = layerizeBilling?.complimentary
    ? 0
    : Math.min(task.creditsReserved, providerCostCredits);

  if (layerizeBilling?.complimentary) {
    await consumeReservation(task.id, tx);
    await recordComplimentaryLayerizeSuccessTx(tx, {
      userId: task.userId,
      taskId: task.id,
      projectId: task.projectId,
      providerModel: task.providerModel,
      actualLayerCount: layerCount,
      providerCostCredits,
    });
    return actualCredits;
  }

  const settlement = await settleReservation(
    {
      taskId: task.id,
      actualAmount: actualCredits,
      refundType: "decompose_refund",
      metadata: {
        projectId: task.projectId,
        providerModel: task.providerModel,
        actualLayerCount: layerCount,
        providerCostCredits,
        sponsoredCredits: Math.max(0, providerCostCredits - actualCredits),
      },
    },
    tx,
  );
  if (settlement?.refundedAmount === 0) {
    await annotateLayerizeSettlementTx(tx, {
      userId: task.userId,
      taskId: task.id,
      actualLayerCount: layerCount,
      actualAmount: actualCredits,
      providerCostCredits,
    });
  }
  return actualCredits;
}

export function isAutomaticLayerize(
  task: Pick<typeof generationTasks.$inferSelect, "providerModel">,
  tagged: TaggedImageTaskPayload,
) {
  return (
    tagged.operation === "decompose" && task.providerModel === "bytedance/seedream/v5/pro/layerize"
  );
}
