import {
  extractImageTaskPayload,
  type GenerationTaskSummary,
  type TaskChargeReceipt,
} from "@repo/shared";
import { imageDeliveryCounts } from "./image-delivery";

type ChargedTask = Pick<GenerationTaskSummary, "reservedMicroUsd" | "reservationStatus"> &
  Partial<
    Pick<GenerationTaskSummary, "chargedMicroUsd" | "type" | "requestPayload" | "results">
  > & { requestedImageCount?: number | null };

function receiptDelivery(task: ChargedTask) {
  if (task.type !== "image_generate" || !task.results?.length) return null;
  if (!task.requestPayload)
    return imageDeliveryCounts(task.requestedImageCount, task.results.length);
  try {
    const tagged = extractImageTaskPayload(task.requestPayload);
    return tagged.operation === "generate"
      ? imageDeliveryCounts(tagged.payload.numberOfImages, task.results.length)
      : null;
  } catch {
    // A legacy or unknown operation must not prevent reading the recorded charge.
    return null;
  }
}

/**
 * Projects what a task reserved, returned and charged. Settled tasks record
 * their final charge on the row; tasks settled before the USD switch have none,
 * so their receipt stays unverified.
 */
export function projectChargeReceipt(task: ChargedTask): TaskChargeReceipt {
  const { reservationStatus } = task;
  if (reservationStatus === "reserved") {
    return {
      reservationStatus,
      reservedMicroUsd: task.reservedMicroUsd,
      refundedMicroUsd: null,
      chargedMicroUsd: null,
    };
  }
  const settled = reservationStatus === "consumed" || reservationStatus === "refunded";
  const charged = task.chargedMicroUsd;
  if (!settled || charged == null || charged < 0 || charged > task.reservedMicroUsd) {
    return {
      reservationStatus,
      reservedMicroUsd: null,
      refundedMicroUsd: null,
      chargedMicroUsd: null,
    };
  }
  return {
    reservationStatus,
    reservedMicroUsd: task.reservedMicroUsd,
    refundedMicroUsd: task.reservedMicroUsd - charged,
    chargedMicroUsd: charged,
    ...receiptDelivery(task),
  };
}

export function withTaskChargeReceipts<T extends ChargedTask>(tasks: T[]) {
  return tasks.map((task) => ({ ...task, chargeReceipt: projectChargeReceipt(task) }));
}
