import { expect, it, vi } from "vitest";
import { countActiveGenerations } from "./active-generations";

vi.mock("../../../api/src/db", () => ({ getPgliteClient: () => null }));

it("counts unfinished generations and returns zero before the database opens", async () => {
  const query = vi.fn(async () => ({ rows: [{ count: 3 }] }));
  expect(await countActiveGenerations({ query: query as never })).toBe(3);
  expect(await countActiveGenerations()).toBe(0);
});
