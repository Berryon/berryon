import {
  KLING_V4_LONG_IMAGE_DELIVERY_MS,
  KLING_V4_LONG_IMAGE_MODEL_ID,
  MAGI_2_DELIVERY_MS,
  MAGI_2_MODEL_ID,
} from "@repo/shared";

// Customer waiting time is independent of a provider's HTTP timeout and execution deadline.
export const GENERATION_RECOVERY_WINDOW_MS = 24 * 60 * 60_000;
const IMAGE_DELIVERY_MS = 5 * 60_000;
const OTHER_DELIVERY_MS = 10 * 60_000;

export function generationDeliveryBudgetMs(
  taskType: string,
  providerModel?: string | null,
): number {
  if (providerModel === KLING_V4_LONG_IMAGE_MODEL_ID) return KLING_V4_LONG_IMAGE_DELIVERY_MS;
  if (providerModel === MAGI_2_MODEL_ID) return MAGI_2_DELIVERY_MS;
  return taskType === "image_generate" ? IMAGE_DELIVERY_MS : OTHER_DELIVERY_MS;
}

export function getGenerationDeliveryDeadline(
  createdAt: Date,
  taskType: string,
  providerModel?: string | null,
): Date {
  return new Date(createdAt.getTime() + generationDeliveryBudgetMs(taskType, providerModel));
}

/** SQL interval matching generationDeliveryBudgetMs. Pass the table alias when the query uses one. */
export function generationDeliveryDeadlineSql(alias?: string): string {
  const typeColumn = alias ? `${alias}.type` : "type";
  const modelColumn = alias ? `${alias}.provider_model` : "provider_model";
  const longMinutes = KLING_V4_LONG_IMAGE_DELIVERY_MS / 60_000;
  const magiMinutes = MAGI_2_DELIVERY_MS / 60_000;
  return `CASE WHEN ${modelColumn} = '${KLING_V4_LONG_IMAGE_MODEL_ID}' THEN INTERVAL '${longMinutes} minutes' WHEN ${modelColumn} = '${MAGI_2_MODEL_ID}' THEN INTERVAL '${magiMinutes} minutes' WHEN ${typeColumn} = 'image_generate' THEN INTERVAL '5 minutes' ELSE INTERVAL '10 minutes' END`;
}

export function isRecoverableDeliveryTimeout(task: {
  status: string;
  errorCode?: string | null;
  creditsReservationStatus?: string;
  cancellationRequestedAt?: unknown;
  deletedAt?: unknown;
}): boolean {
  return (
    task.status === "failed" &&
    task.errorCode === "generation_delivery_timeout" &&
    task.creditsReservationStatus === "refunded" &&
    !task.cancellationRequestedAt &&
    !task.deletedAt
  );
}
