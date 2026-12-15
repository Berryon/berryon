export function imageDeliveryCounts(
  requestedCount: number | null | undefined,
  deliveredCount: number,
) {
  if (
    requestedCount == null ||
    !Number.isSafeInteger(requestedCount) ||
    requestedCount < 1 ||
    deliveredCount < 1
  )
    return null;
  return { requestedCount, deliveredCount };
}

export function imageDeliveryChargeMicroUsd(
  reservedMicroUsd: number,
  delivery: ReturnType<typeof imageDeliveryCounts>,
): number {
  if (!delivery || delivery.deliveredCount >= delivery.requestedCount) return reservedMicroUsd;
  // Integer division leaves every fractional micro-USD in the user's refund.
  return Number(
    (BigInt(reservedMicroUsd) * BigInt(delivery.deliveredCount)) / BigInt(delivery.requestedCount),
  );
}
