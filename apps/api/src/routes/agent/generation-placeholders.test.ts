import type { AgentContextInput } from "@repo/shared";
import { drizzle } from "drizzle-orm/pg-proxy";
import { expect, it, vi } from "vitest";
import { resolveGenerationPlaceholders } from "./generation-placeholders";

vi.mock("../../db", () => ({ db: {} }));
const id = "11111111-1111-4111-8111-111111111111";
const projectId = "22222222-2222-4222-8222-222222222222";
const result = (n: number) => ({
  url: `https://cdn.berryon.ai/${n}.png`,
  mediaType: "image",
  width: 100,
  height: 100,
});
const context = (outputIndex?: number): AgentContextInput => ({
  shapes: [
    {
      id: "shape:binding",
      type: "image",
      x: 0,
      y: 0,
      w: 10,
      h: 10,
      props: {
        source: "generating",
        generationTaskId: id,
        outputIndex,
      },
    },
  ],
  selectedShapeIds: ["shape:binding"],
  viewportBounds: { x: 0, y: 0, w: 10, h: 10 },
});
it("only reads successful undeleted outputs owned by the project and user, and uses the bound slot", async () => {
  const query = vi.fn(async (statement: string, params: unknown[]) => {
    expect(statement).toMatch(
      /"generation_tasks"."user_id" = \$1.*"generation_tasks"."project_id" = \$2.*"generation_tasks"."status" = \$3.*"generation_tasks"."deleted_at" is null.*"generation_tasks"."id" in \(\$4\)/,
    );
    const authorized =
      JSON.stringify(params) === JSON.stringify(["owner", projectId, "succeeded", id]);
    return { rows: authorized ? [[id, [result(1), result(2)]]] : [] };
  });
  const database = drizzle(query);
  const resolve = (user: string, project: string, index?: number) =>
    resolveGenerationPlaceholders(context(index), project, user, database);
  expect((await resolve("owner", projectId, 1)).shapes[0].props).toMatchObject({
    source: "ai-generated",
    assetUrl: result(2).url,
  });
  for (const [user, project] of [
    ["other", projectId],
    ["owner", id],
  ])
    expect((await resolve(user, project, 1)).shapes[0].props).not.toHaveProperty("assetUrl");
  expect((await resolve("owner", projectId)).shapes[0].props).not.toHaveProperty("assetUrl");
  expect((await resolve("owner", projectId, 2)).shapes[0].props).not.toHaveProperty("assetUrl");
});
