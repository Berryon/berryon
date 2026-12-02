import type { GenerationTaskCreditsReservationStatus } from "@repo/shared";
import { describe, expect, it, vi } from "vitest";
import { withTaskCreditReceipts } from "./task-credit-receipt";

const { where } = vi.hoisted(() => ({ where: vi.fn() }));
vi.mock("../db", () => ({
  db: { select: () => ({ from: () => ({ leftJoin: () => ({ where }) }) }) },
}));

function task(
  id: string,
  creditsReservationStatus: GenerationTaskCreditsReservationStatus,
  creditsReserved: number,
) {
  return { id, creditsReservationStatus, creditsReserved };
}

function fakeLedger(rows: Array<ReturnType<typeof task> & { amounts: number[] }>) {
  where.mockResolvedValue(
    rows.flatMap(({ amounts, ...snapshot }) => {
      const entries: Array<number | null> = amounts.length ? amounts : [null];
      return entries.map((amount) => ({ ...snapshot, amount }));
    }),
  );
}

describe("task credit receipts", () => {
  it("reconciles original reservations against settlement records in one batch", async () => {
    const tasks = [
      task("partial", "consumed", 7),
      task("paid", "consumed", 10),
      task("full", "refunded", 10),
      task("free", "refunded", 0),
    ];
    fakeLedger([
      { ...tasks[0], amounts: [-10, 3] },
      { ...tasks[1], amounts: [-10] },
      { ...tasks[2], amounts: [-10, 10] },
      { ...tasks[3], amounts: [] },
    ]);
    const read = () => withTaskCreditReceipts("owner", tasks);
    const rows = await read();
    expect(rows.map(({ creditReceipt: r }) => [r.reserved, r.refunded, r.netCharged])).toEqual([
      [10, 3, 7],
      [10, 0, 10],
      [10, 10, 0],
      [0, 0, 0],
    ]);
    expect(await read()).toEqual(rows);
  });

  it("leaves the charge unverified for incomplete, inconsistent and duplicate records", async () => {
    const tasks = [
      task("old", "reserved", 10),
      task("mismatch", "refunded", 10),
      task("replay", "refunded", 10),
      task("missing", "refunded", 10),
    ];
    fakeLedger([
      { ...tasks[0], creditsReservationStatus: "refunded", amounts: [-10, 10] },
      { ...tasks[1], amounts: [-10, 3] },
      { ...tasks[2], amounts: [-10, 10, 10] },
      { ...tasks[3], amounts: [] },
    ]);
    const rows = await withTaskCreditReceipts("owner", tasks);
    for (const row of rows) {
      expect(row.creditReceipt).toMatchObject({ refunded: null, netCharged: null });
    }
  });

  it("rejects a later settlement snapshot mixed with an earlier task read", async () => {
    const earlier = task("changed", "consumed", 0);
    fakeLedger([{ ...task("changed", "refunded", 10), amounts: [-10, 10] }]);
    const [row] = await withTaskCreditReceipts("owner", [earlier]);
    expect(row.creditReceipt.netCharged).toBeNull();
    expect(row.creditReceipt.refunded).toBeNull();
  });

  it("needs no ledger lookup for pending reservations", async () => {
    where.mockClear();
    const [row] = await withTaskCreditReceipts("owner", [task("waiting", "reserved", 12)]);
    expect(row.creditReceipt).toEqual({
      reservationStatus: "reserved",
      reserved: 12,
      refunded: null,
      netCharged: null,
    });
    expect(where).not.toHaveBeenCalled();
  });
});
