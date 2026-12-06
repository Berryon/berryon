import { drizzle } from "drizzle-orm/pg-proxy";
import { expect, it, vi } from "vitest";
import type { db } from "../../db";
import { loadConversationImageRevisions } from "./conversation-image-revisions";
import { openProjectFileView } from "./project-file-store";
import { queryProjectFiles } from "./project-files";

vi.mock("../../db", () => ({ db: {} }));
vi.mock("./conversation-image-revisions", () => ({
  loadConversationImageRevisions: vi.fn(async () => []),
}));

const projectId = "10000000-0000-4000-a000-000000000001";
const taskId = "20000000-0000-4000-a000-000000000002";
const url = "https://img.berryon.ai/photo.png";
const shapeId = "shape:photo";
const ctx = {
  projectId,
  userId: "owner",
  canvasContext: {
    shapes: [],
    selectedShapeIds: [shapeId],
    viewportBounds: { x: 0, y: 0, w: 1, h: 1 },
  },
};

function reader(run: (sql: string, params: unknown[]) => unknown[][]) {
  return drizzle(async (sql, params) => ({ rows: run(sql, params) })) as unknown as Pick<
    typeof db,
    "select"
  >;
}
it("requires a matching live project and owner before reading any child records", async () => {
  const run = vi.fn((sql: string, params: unknown[]) => {
    expect(sql).toContain(
      '"projects"."id" = $1 and "projects"."user_id" = $2 and "projects"."deleted_at" is null',
    );
    expect(params).toEqual([projectId, "other"]);
    return [];
  });
  expect(await openProjectFileView(reader(run), { ...ctx, userId: "other" })).toBeNull();
  expect(run).toHaveBeenCalledTimes(1);
});
it("scopes task and asset lookups, loads saved shapes and joins only records in this snapshot", async () => {
  const store = {
    [shapeId]: {
      id: shapeId,
      typeName: "shape",
      type: "image",
      props: { assetUrl: url, w: 20, h: 30 },
      meta: { taskId, artifactIntent: "cover" },
    },
  };
  const database = reader((sql, params) => {
    if (sql.includes('from "projects"')) {
      expect(params).toEqual([projectId, "owner"]);
      return sql.includes('"canvas_data"')
        ? [[JSON.stringify({ document: { store } })]]
        : [[7, null]];
    }
    if (sql.includes('from "assets"')) {
      expect(sql).toContain('"assets"."user_id" = $1');
      expect(params[0]).toBe("owner");
      return [["photo.png", "known-hash"]];
    }
    if (sql.includes('from "generation_tasks"')) {
      expect(sql).toContain(
        '"generation_tasks"."project_id" = $1 and "generation_tasks"."user_id" = $2 and "generation_tasks"."deleted_at" is null',
      );
      expect(sql).toContain(
        'order by "generation_tasks"."created_at" desc, "generation_tasks"."id" desc',
      );
      expect(params.slice(0, 3)).toEqual([projectId, "owner", taskId]);
      return [
        [
          taskId,
          "image_generate",
          new Date(0).toISOString(),
          "queued",
          null,
          JSON.stringify({ prompt: "Test copy", referenceImages: [url] }),
          null,
          null,
          0,
          "pending",
        ],
      ];
    }
    throw new Error(sql);
  });
  const view = await openProjectFileView(database, ctx);
  if (!view) throw Error("Missing fixture project");
  const result = await queryProjectFiles(view, "fs_read", { path: "/canvas/shape:photo.md" });
  if (!("content" in result)) throw Error("Expected file contents");
  expect(result.header).toContain("canvas revision 7");
  expect(result.content).toContain("selected | cover");
  expect(result.content).toContain("known-hash");
  expect(result.content).toContain("inputs: shape:photo");
  expect(result.content).toContain("prompt: Test copy");
  expect(result.content).not.toContain("https:");
  expect(vi.mocked(loadConversationImageRevisions)).toHaveBeenCalledWith(
    projectId,
    "owner",
    expect.anything(),
    database,
  );
});

it("lists, reads and searches reference cards with their provenance and revision", async () => {
  const card = {
    referenceId: "index",
    what: "Blue ribbon",
    role: "color",
    use: "Borrow the blue",
    avoid: "The lettering",
    source: "agent_inferred",
  };
  const view = await openProjectFileView(
    reader((sql, params) => {
      if (sql.includes('from "projects"')) return [[1, null]];
      expect(sql).toContain('from "project_agent_files"');
      expect(params.slice(0, 2)).toEqual([projectId, "reference_card"]);
      return [[JSON.stringify(card), 3]];
    }),
    ctx,
  );
  if (!view) throw Error("Missing project");
  expect(await queryProjectFiles(view, "fs_list", { path: "/" })).toMatchObject({
    content: expect.stringContaining("/references"),
  });
  const path = "/references/index.md";
  expect(await queryProjectFiles(view, "fs_list", { path: "/references/" })).toMatchObject({
    content: path,
  });
  expect(await queryProjectFiles(view, "fs_read", { path })).toMatchObject({
    content: expect.stringContaining(
      "Revision: 3\nWhat: Blue ribbon\nRole: color\nUse: Borrow the blue\nAvoid: The lettering\nSource: agent_inferred",
    ),
  });
  expect(
    (await queryProjectFiles(view, "fs_grep", { path, pattern: "agent_inferred" })).matches,
  ).toEqual([`${path}:7: Source: agent_inferred`]);
});

it("looks up an archived draft beyond the model shortlist without exposing media URLs", async () => {
  const refs = Array.from({ length: 24 }, (_, i) => ({
    id: `generation:archived:${i}`,
    label: `Draft ${i}`,
    source: "generated_result" as const,
    currentTurn: false,
    url: `https://cdn.berryon.ai/draft-${i}.png`,
    revision: {
      round: i,
      outputIndex: 0,
      format: "square" as const,
      alias: `R${i} of square`,
      head: false,
      family: "cover",
    },
  }));
  const view = await openProjectFileView(
    reader((sql) => (sql.includes('"canvas_data"') ? [[null]] : [[7, null]])),
    { ...ctx, referenceCatalog: refs },
  );
  if (!view) throw Error("Missing project");
  const path = "/canvas/references.md";
  const result = await queryProjectFiles(view, "fs_grep", { path, pattern: "R20 of square" });
  expect(result.matches?.join(" ")).toContain("R20 of square");
  const file = await queryProjectFiles(view, "fs_read", { path, limit: 8000 });
  if (!("content" in file)) throw new Error("Expected catalog content");
  expect(file.content).toContain("generation:archived:20");
  expect(file.content).not.toContain("https:");
});
