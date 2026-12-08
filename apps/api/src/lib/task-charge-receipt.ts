import type { GenerationTaskSummary, TaskChargeReceipt } from "@repo/shared";

type ChargedTask = Pick<GenerationTaskSummary, "reservedMicroUsd" | "reservationStatus"> & {
  chargedMicroUsd?: number | null;
};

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
  };
}

export function withTaskChargeReceipts<T extends ChargedTask>(tasks: T[]) {
  return tasks.map((task) => ({ ...task, chargeReceipt: projectChargeReceipt(task) }));
}
