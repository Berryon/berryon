import { describe, expect, it } from "vitest";
import { generateImageSchema } from "./ai-image";
import { createNodeFlowDocument } from "./node-flow";
import {
  createProjectSchema,
  listProjectsResponseSchema,
  listProjectsSchema,
  projectIdSchema,
  projectSummarySchema,
  updateProjectQuerySchema,
  updateProjectSchema,
} from "./project";

describe("project contracts after Zod migration", () => {
  it("preserves UUID-shaped historical IDs and rejects malformed IDs", () => {
    const id = "11111111-1111-1111-1111-111111111111";
    expect(projectIdSchema.parse({ id })).toEqual({ id });
    expect(projectIdSchema.safeParse({ id: "not-a-uuid" }).success).toBe(false);
  });

  it("defaults new projects to private without adding fields to partial updates", () => {
    expect(createProjectSchema.parse({ name: "Canvas" })).toEqual({
      name: "Canvas",
      isPublic: false,
    });
    expect(updateProjectSchema.parse({})).toEqual({});
  });

  it("keeps full PATCH responses by default and requires an explicit metadata opt-in", () => {
    expect(updateProjectQuerySchema.parse({})).toEqual({ response: "full" });
    expect(updateProjectQuerySchema.parse({ response: "metadata" })).toEqual({
      response: "metadata",
    });
    expect(updateProjectQuerySchema.parse({ response: "full" })).toEqual({ response: "full" });
    expect(updateProjectQuerySchema.safeParse({ response: "unknown" }).success).toBe(false);
  });
});

describe("flow project creation", () => {
  it("allows only initial flow documents as explicit creation data", () => {
    const canvasData = createNodeFlowDocument();
    expect(createProjectSchema.parse({ name: "Flow", canvasData }).canvasData).toEqual(canvasData);
    expect(createProjectSchema.safeParse({ name: "Legacy", canvasData: [] }).success).toBe(false);
    expect(
      createProjectSchema.safeParse({ name: "Flow", canvasData: { ...canvasData, revision: 1 } })
        .success,
    ).toBe(false);
    canvasData.nodes.push({
      id: "image",
      type: "image",
      position: { x: 0, y: 0 },
      title: "",
      media: null,
      draft: { prompt: "", count: 1 },
      origin: null,
    });
    canvasData.runs.push({
      nodeId: "image",
      inputs: [],
      id: "22222222-2222-4222-8222-222222222222",
      request: {
        kind: "image",
        input: generateImageSchema.parse({
          projectId: "11111111-1111-4111-8111-111111111111",
          prompt: "Product",
        }),
      },
      taskId: null,
      status: "submitting",
      results: [],
      error: null,
    });
    expect(createProjectSchema.safeParse({ name: "Flow", canvasData }).success).toBe(false);
  });
});

describe("project list query contract", () => {
  it("defaults legacy page/limit requests to updatedAt descending", () => {
    expect(listProjectsSchema.parse({})).toEqual({
      page: 1,
      limit: 10,
      sort: "updatedAt",
      order: "desc",
    });
    expect(listProjectsSchema.parse({ page: "2", limit: "25" })).toMatchObject({
      page: 2,
      limit: 25,
      sort: "updatedAt",
      order: "desc",
    });
  });

  it("trims search text and accepts sort, order, and editor type filters", () => {
    expect(
      listProjectsSchema.parse({
        search: "  sunset  ",
        sort: "name",
        order: "asc",
        editorType: "flow",
      }),
    ).toEqual({
      page: 1,
      limit: 10,
      search: "sunset",
      sort: "name",
      order: "asc",
      editorType: "flow",
    });
    expect(listProjectsSchema.parse({ search: "   " }).search).toBe("");
    expect(listProjectsSchema.parse({ editorType: "canvas" }).editorType).toBe("canvas");
  });

  it("rejects unsupported search, sort, order, and editor type values", () => {
    expect(listProjectsSchema.safeParse({ search: "x".repeat(101) }).success).toBe(false);
    expect(listProjectsSchema.safeParse({ sort: "title" }).success).toBe(false);
    expect(listProjectsSchema.safeParse({ order: "newest" }).success).toBe(false);
    expect(listProjectsSchema.safeParse({ editorType: "tldraw" }).success).toBe(false);
    expect(listProjectsSchema.safeParse({ page: 0 }).success).toBe(false);
    expect(listProjectsSchema.safeParse({ limit: 101 }).success).toBe(false);
  });
});

describe("project list response contract", () => {
  const summary = projectSummarySchema.parse({
    id: "11111111-1111-4111-8111-111111111111",
    userId: "user-1",
    name: "Canvas",
    description: null,
    thumbnail: null,
    isPublic: false,
    createdAt: "2026-10-21T00:00:00.000Z",
    updatedAt: "2026-10-21T00:00:00.000Z",
    images: [],
  });

  it("requires page, limit, and a non-negative total on every list response", () => {
    expect(
      listProjectsResponseSchema.parse({
        projects: [summary],
        pagination: { page: 1, limit: 10, total: 1 },
      }).pagination,
    ).toEqual({ page: 1, limit: 10, total: 1 });
    expect(
      listProjectsResponseSchema.safeParse({
        projects: [],
        pagination: { page: 1, limit: 10 },
      }).success,
    ).toBe(false);
    expect(
      listProjectsResponseSchema.safeParse({
        projects: [],
        pagination: { page: 1, limit: 10, total: -1 },
      }).success,
    ).toBe(false);
  });
});
