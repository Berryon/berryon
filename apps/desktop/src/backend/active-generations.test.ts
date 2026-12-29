import { expect, it, vi } from "vitest";
import { countActiveGenerations } from "./active-generations";

vi.mock("@repo/api/desktop-database", () => ({ getPgliteClient: () => null }));

it("counts unfinished generations and returns zero before the database opens", async () => {
  const query = vi.fn(async (_sql: string) => ({ rows: [{ count: 3 }] }));
  expect(await countActiveGenerations({ query: query as never })).toBe(3);
  expect(query).toHaveBeenCalledWith(expect.stringContaining("provider = 'desktop_cloud'"));
  expect(await countActiveGenerations()).toBe(0);
});
