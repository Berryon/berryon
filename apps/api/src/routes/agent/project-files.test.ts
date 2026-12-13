import { expect, it, vi } from "vitest";
import { taskSummary } from "./project-file-format";
import {
  fileName,
  type ProjectFileView,
  parseProjectPath,
  projectFileSchemas,
  queryProjectFiles,
} from "./project-files";

vi.mock("./question-canvas-context", () => ({ projectSavedImage: vi.fn() }));

it("distinguishes submission from completion in the Agent task index", () => {
  const createdAt = new Date("2026-01-01T00:00:00Z");
  const finishedAt = new Date("2026-01-01T00:01:00Z");
  const row = { id: "t", type: "image_generate", status: "running", createdAt, finishedAt: null };
  expect(taskSummary(row, null)).toContain(`createdAt=${createdAt.toISOString()}`);
  expect(taskSummary(row, null)).not.toContain("finishedAt");
  expect(taskSummary({ ...row, status: "succeeded", finishedAt }, null)).toContain(
    `finishedAt=${finishedAt.toISOString()}`,
  );
});

const rows = Array.from({ length: 150 }, (_, i) => ({
  name: `shape:s${i}`,
  summary: `shape:s${i} | image`,
  content: `match ${i}\n${"x".repeat(9000)}\nend`,
}));
const view: ProjectFileView = {
  revision: 150,
  generatedAt: "2026-01-01T00:00:00.000Z",
  entries: vi.fn(async (area, offset, limit, _details, name) =>
    area === "canvas"
      ? (name ? rows.filter((r) => r.name === name) : rows).slice(offset, offset + limit)
      : [],
  ),
};
it.each([
  "/etc/passwd",
  "C:\\Windows",
  "file:///etc/hosts",
  "/canvas/../tasks/index.md",
  "/canvas/%2e%2e.md",
  "/canvas/shape:a%2fb.md",
  "/canvas/shape:a..b.md",
  "//canvas",
  "/tasks/no.md",
  "/canvas/shape:a.md\n",
  "/brand/other.md",
  "/brand/kit.md/child",
  "/memory/project.md?x",
  "canvas",
  "/__proto__",
])("rejects invalid virtual path %s", (path) => {
  expect(parseProjectPath(path)).toBeNull();
  expect(projectFileSchemas.fs_read.safeParse({ path }).success).toBe(false);
});
it("pages directories, indexes and long individual files with revision and time", async () => {
  const read = (path: string, offset: number, limit: number) =>
    queryProjectFiles(view, "fs_read", { path, offset, limit });
  expect(await queryProjectFiles(view, "fs_list", { path: "/canvas" })).toMatchObject({
    nextOffset: 40,
  });
  expect(await queryProjectFiles(view, "fs_list", { path: "/canvas", offset: 150 })).toMatchObject({
    content: "/canvas/shape:s149.md",
    nextOffset: null,
  });
  expect(await read("/canvas/index.md", 149, 1)).toMatchObject({
    content: "shape:s149 | image",
    nextOffset: null,
    unit: "lines",
  });
  expect(await read("/canvas/shape:s0.md", 8008, 8000)).toMatchObject({
    content: `${"x".repeat(1000)}\nend`,
    nextOffset: null,
    header: expect.stringContaining("canvas revision 150 | generated 2026-01-01"),
  });
  expect(await read("/canvas/shape:s0.md", 0, 8000)).toMatchObject({ nextOffset: 8000 });
  expect(
    projectFileSchemas.fs_read.safeParse({ path: "/canvas/index.md", limit: 8001 }).success,
  ).toBe(false);
  await expect(read("/canvas/shape:missing.md", 0, 1)).rejects.toThrow("unavailable");
});
it("searches literal text, caps matches and exposes incomplete scans", async () => {
  const grep = (pattern: string, path = "/canvas", offset = 0) =>
    queryProjectFiles(view, "fs_grep", { path, pattern, offset });
  expect(await grep("match")).toMatchObject({
    matches: expect.arrayContaining(["/canvas/shape:s0.md:1: match 0"]),
    truncated: true,
  });
  expect((await grep("match")).matches).toHaveLength(24);
  expect(await grep("(a+)+$")).toMatchObject({
    matches: [],
    truncated: true,
    continueAt: ["/canvas offset 128"],
  });
  expect(await grep("s149", "/canvas/index.md", 128)).toMatchObject({
    matches: ["/canvas/index.md:150: shape:s149 | image"],
    truncated: false,
  });
});

it("round-trips delivery shape IDs as one virtual filename", () => {
  const shape = "shape:delivery/pack/cover";
  const path = `/canvas/${fileName(shape)}.md`;
  expect(path.split("/")).toHaveLength(3);
  expect(parseProjectPath(path)).toEqual({ area: "canvas", name: shape });
  expect(parseProjectPath(`/canvas/${fileName("shape:bad/../else")}.md`)).toBeNull();
});

it("maps each stable image ID to one reference filename", () => {
  const name = "shape:delivery/pack/cover";
  expect(parseProjectPath(`/references/${fileName(name)}.md`)).toEqual({
    area: "references",
    name,
  });
  expect(parseProjectPath(`/references/${fileName("https://example.com/x")}.md`)).toBeNull();
});

it.each(["/references/", "/references"])(
  "reads %s as a paged reference directory",
  async (path) => {
    const empty = await queryProjectFiles(view, "fs_read", { path });
    expect(empty).toMatchObject({ content: "", nextOffset: null });
    const cards: ProjectFileView = {
      ...view,
      entries: async (area, offset, limit) =>
        area === "references" ? rows.slice(offset, offset + limit) : [],
    };
    expect(await queryProjectFiles(cards, "fs_read", { path, offset: 1, limit: 1 })).toMatchObject({
      content: "/references/shape:s1.md",
      nextOffset: 2,
    });
    await expect(
      queryProjectFiles(view, "fs_read", { path: "/references/shape:absent.md" }),
    ).rejects.toThrow("Project file unavailable");
  },
);
