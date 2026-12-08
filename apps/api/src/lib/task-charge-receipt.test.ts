import { describe, expect, it } from "vitest";
import { projectChargeReceipt, withTaskChargeReceipts } from "./task-charge-receipt";

describe("task charge receipts", () => {
  it("reports settled charges from the task row", () => {
    const rows = withTaskChargeReceipts([
      { reservationStatus: "consumed", reservedMicroUsd: 573_750, chargedMicroUsd: 168_750 },
      { reservationStatus: "consumed", reservedMicroUsd: 15_000, chargedMicroUsd: 15_000 },
      { reservationStatus: "refunded", reservedMicroUsd: 15_000, chargedMicroUsd: 0 },
      { reservationStatus: "refunded", reservedMicroUsd: 0, chargedMicroUsd: 0 },
    ] as const);
    expect(
      rows.map(({ chargeReceipt: r }) => [
        r.reservedMicroUsd,
        r.refundedMicroUsd,
        r.chargedMicroUsd,
      ]),
    ).toEqual([
      [573_750, 405_000, 168_750],
      [15_000, 0, 15_000],
      [15_000, 15_000, 0],
      [0, 0, 0],
    ]);
  });

  it("shows only the reservation while a task is in flight", () => {
    expect(
      projectChargeReceipt({ reservationStatus: "reserved", reservedMicroUsd: 15_000 }),
    ).toEqual({
      reservationStatus: "reserved",
      reservedMicroUsd: 15_000,
      refundedMicroUsd: null,
      chargedMicroUsd: null,
    });
  });

  it("leaves tasks settled before the USD switch unverified", () => {
    for (const task of [
      { reservationStatus: "consumed", reservedMicroUsd: 80_000, chargedMicroUsd: null },
      { reservationStatus: "consumed", reservedMicroUsd: 80_000 },
      { reservationStatus: "consumed", reservedMicroUsd: 80_000, chargedMicroUsd: 90_000 },
      { reservationStatus: "pending", reservedMicroUsd: 0, chargedMicroUsd: null },
    ] as const) {
      const receipt = projectChargeReceipt(task);
      expect(receipt.chargedMicroUsd).toBeNull();
      expect(receipt.reservedMicroUsd).toBeNull();
    }
  });
});
