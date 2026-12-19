import { settleLayerizeFromReservation, type TaggedImageTaskPayload } from "@repo/shared";
import type { generationTasks } from "../db/schema";
import { type BalanceExecutor, settleTaskReservation } from "./balance-service";
import type { ClaimedTaskExecutionPayload } from "./generation-task-repository";

/**
 * Layerize reserves the price of the maximum layer count and settles to the
 * returned layer count. Returns the final charge in micro-USD.
 */
export async function settleLayerizeSuccessTx(
  tx: BalanceExecutor,
  params: {
    task: ClaimedTaskExecutionPayload;
    tagged: TaggedImageTaskPayload;
    layerCount: number;
  },
): Promise<number> {
  const { task, layerCount } = params;
  const listMicroUsd = settleLayerizeFromReservation(
    task.reservedMicroUsd,
    layerCount,
    task.providerModel,
  );

  const settlement = await settleTaskReservation(
    {
      taskId: task.id,
      actualMicroUsd: listMicroUsd,
      refundType: "decompose_refund",
      metadata: {
        providerModel: task.providerModel,
        actualLayerCount: layerCount,
      },
    },
    tx,
  );
  return settlement?.chargedMicroUsd ?? Math.min(task.reservedMicroUsd, listMicroUsd);
}

export function isAutomaticLayerize(
  task: Pick<typeof generationTasks.$inferSelect, "providerModel">,
  tagged: TaggedImageTaskPayload,
) {
  return (
    tagged.operation === "decompose" &&
    (task.providerModel === "nano-banana-3" || task.providerModel === "seedream-5-pro")
  );
}
