import { PgDialect } from "drizzle-orm/pg-core";
import { beforeEach, expect, it, vi } from "vitest";
import { generationTasks } from "../db/schema";
import { accessibleMediaResourceKeys } from "./media-resource-access";

const { select } = vi.hoisted(() => ({ select: vi.fn() }));
vi.mock("../db", () => ({ db: { select } }));

const taskId = "681e4a4a-e1ad-47eb-af55-892fdc531052";
const owner = "original-owner";
const where = vi.fn();
beforeEach(() => {
  const query = { where: async () => [], innerJoin: () => query };
  select.mockImplementation(() => ({
    from: (table: unknown) => (table === generationTasks ? { where } : query),
  }));
});

it.each(["generation-prepared", "generation-results"])(
  "authorizes the exact owned %s base through saved provenance",
  async (prefix) => {
    const baseKey = `${prefix}/${taskId}/first-logo/0`;
    const unowned = `${prefix}/${taskId}/first-logo/1`;
    const resultUrl = `https://cdn.berryon.ai/generation-results/${taskId}/first/0`;
    where.mockImplementation((condition) => {
      const { sql, params } = new PgDialect().sqlToQuery(condition);
      expect(sql).toContain('"generation_tasks"."user_id" = $1');
      expect(sql).toContain('"generation_tasks"."deleted_at" is null');
      expect(params).toContain("succeeded");
      expect(params).toContain(taskId);
      if (params[0] !== owner) return [];
      return [
        {
          results: [{ url: resultUrl, compositionBaseUrl: `https://cdn.berryon.ai/${baseKey}` }],
          request: {
            operation: "generate",
            payload: {},
            metadata: { exactLogo: { logoUrl: "https://cdn.berryon.ai/assets/mark.png" } },
          },
        },
      ];
    });
    expect(await accessibleMediaResourceKeys(owner, [baseKey, unowned])).toEqual(
      new Set([baseKey]),
    );
    expect(await accessibleMediaResourceKeys("other-owner", [baseKey])).toEqual(new Set());
  },
);
