import {
  createNodeFlowDocument,
  flowShowcaseDetailSchema,
  flowShowcaseSummarySchema,
  generateImageSchema,
  type NodeFlowDocument,
  nodeFlowDocumentSchema,
  publicMediaAssets,
  useFlowShowcaseResultSchema,
} from "@repo/shared";
import { eq } from "drizzle-orm";
import { Hono } from "hono";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "../db";
import { aiImages, flowShowcases, mediaUploads, projects } from "../db/schema";
import { assertMediaResourceAccess } from "../lib/media-resource-access";
import { storeMediaKeys } from "../lib/media-storage-normalize";
import { createTestProject, createTestUser } from "../test/setup";
import flowShowcasesRoute from "./flow-showcases";
import projectsRoute from "./projects";

const session = vi.hoisted(() => ({ user: null as { id: string; email: string } | null }));
vi.mock("../lib/mock-session", () => ({
  getSessionOrMock: async () => (session.user ? session : null),
}));

const app = new Hono()
  .route("/api/flow-showcases", flowShowcasesRoute)
  .route("/api/projects", projectsRoute);

async function post(path: string, input: unknown, status = 200) {
  const response = await app.request(`/api/flow-showcases/${path}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(input),
  });
  const body = (await response.json()) as { data: unknown; error?: unknown };
  expect(response.status, JSON.stringify(body)).toBe(status);
  return response.ok ? body.data : body.error;
}

const url = (name: string) => `https://cdn.berryon.ai/projects/demo/${name}`;
const card = {
  copy: { en: { title: "Forest", logline: "A trail", style: "Felt", learnPoints: [] } },
  filmUrl: url("film.mp4"),
  coverUrl: url("cover.png"),
  runtimeSeconds: 15,
  aspectRatio: "16:9",
};
const files = [
  "film.mp4",
  "cover.png",
  "frame.png",
  "display.png",
  "clip.mp4",
  "ambient.mp3",
  "asset.png",
  "preview.png",
  "voice.mp3",
  "music.mp3",
];

function flow(projectId: string): NodeFlowDocument {
  const runId = crypto.randomUUID();
  const mediaId = crypto.randomUUID();
  return nodeFlowDocumentSchema.parse({
    ...createNodeFlowDocument(),
    revision: 17,
    nodes: [
      {
        id: "frame",
        type: "image",
        title: "Forest",
        position: { x: 0, y: 0 },
        media: { id: mediaId, url: url("frame.png") },
        imageDisplayMetadata: { url: url("display.png"), width: 1280, height: 720 },
        origin: { runId, mediaId },
        resultPreview: { runId, mediaId },
        resultHistory: [{ runId, mediaIds: [mediaId] }],
        draft: {
          prompt: url("private.png"),
          count: 1,
          promptParts: [
            {
              type: "asset",
              assetId: crypto.randomUUID(),
              title: "Felt",
              media: { url: url("asset.png") },
              previewUrl: url("preview.png"),
            },
          ],
        },
      },
      {
        id: "clip",
        type: "video",
        title: "Clip",
        position: { x: 500, y: 0 },
        media: { id: "clip", url: url("clip.mp4") },
        origin: null,
        draft: { prompt: "Move", count: 1 },
      },
      {
        id: "script",
        type: "text",
        title: "Script",
        text: "Into the woods",
        position: { x: 0, y: 400 },
        media: null,
        origin: null,
        draft: { prompt: "", count: 1 },
      },
      {
        id: "ambient",
        type: "audio",
        title: "Birdsong",
        position: { x: 500, y: 400 },
        media: { id: "ambient", url: url("ambient.mp3") },
        origin: null,
        draft: { prompt: "", count: 1 },
      },
      {
        id: "edit",
        type: "playlist",
        title: "Cut",
        position: { x: 1000, y: 0 },
        media: null,
        origin: null,
        draft: { prompt: "", count: 1 },
        playlist: {
          clips: [
            { nodeId: "clip", trimStart: 2, trimEnd: 4 },
            { nodeId: "clip", trimStart: 0, trimEnd: 1 },
          ],
        },
      },
    ],
    edges: [{ id: "link", source: "frame", target: "clip" }],
    groups: [{ id: "shots", title: "Shots", color: "blue", nodeIds: ["frame", "clip"] }],
    stacks: [{ id: "story", nodeIds: ["script", "ambient"], collapsed: true }],
    timeline: {
      shots: [{ nodeId: "clip", voiceoverUrl: url("voice.mp3") }],
      transition: "cut",
      audio: { musicUrl: url("music.mp3") },
    },
    runs: [
      {
        id: runId,
        nodeId: "frame",
        taskId: crypto.randomUUID(),
        status: "succeeded",
        request: {
          kind: "image",
          input: generateImageSchema.parse({ projectId, prompt: "Forest" }),
        },
        inputs: [],
        error: null,
        results: [
          { mediaId, url: url("frame.png"), mediaType: "image" },
          { mediaId: crypto.randomUUID(), url: url("unused.png"), mediaType: "image" },
        ],
      },
    ],
  });
}

async function fixture() {
  const admin = await createTestUser({ email: "admin@example.com" });
  session.user = admin;
  const viewer = await createTestUser();
  const project = await createTestProject(admin.id);
  const document = flow(project.id);
  await db
    .update(projects)
    .set({ canvasData: storeMediaKeys(document) })
    .where(eq(projects.id, project.id));
  await db.insert(aiImages).values(
    [...files, "new.png"].map((name) => ({
      userId: admin.id,
      projectId: project.id,
      r2Key: `projects/demo/${name}`,
      r2Url: url(name),
      width: 1280,
      height: 720,
      fileSize: 4096,
    })),
  );
  const input = { ...card, projectId: project.id };
  const publish = async (sortOrder = 0) =>
    flowShowcaseSummarySchema.parse(await post("publish", { ...input, sortOrder }));
  return { admin, viewer, document, input, publish };
}

beforeEach(() => {
  session.user = null;
  vi.stubEnv("ADMIN_EMAILS", "ADMIN@example.com");
  vi.stubEnv("R2_CDN_DOMAIN", "cdn.berryon.ai");
  vi.stubEnv("S3_PUBLIC_URL", "");
});
afterEach(() => vi.unstubAllEnvs());

describe("flow showcases", () => {
  it("requires a separate update to make a showcase public", async () => {
    const { input } = await fixture();
    await post("publish", { ...input, visibility: "public" }, 400);
    expect(await db.select().from(flowShowcases)).toEqual([]);
    const { id, visibility } = flowShowcaseSummarySchema.parse(
      await post("publish", { ...input, visibility: "admin" }),
    );
    expect(visibility).toBe("admin");
    expect(await post("update", { id, visibility: "public" })).toMatchObject({
      visibility: "public",
    });
  });

  it.each(["filmUrl", "coverUrl"] as const)(
    "rejects external and query-string %s",
    async (field) => {
      const { input, publish } = await fixture();
      const { id } = await publish();
      for (const invalid of [
        card[field].replace("cdn.berryon.ai", "example.org"),
        `${card[field]}?v=1`,
      ]) {
        await post("publish", { ...input, [field]: invalid }, 400);
        await post("update", { id, [field]: invalid }, 400);
      }
    },
  );

  it("ignores soft-deleted source projects on publish and resnapshot", async () => {
    const { input, publish } = await fixture();
    const { id } = await publish();
    await db
      .update(projects)
      .set({ deletedAt: new Date() })
      .where(eq(projects.id, input.projectId));
    await post("publish", input, 404);
    await post("update", { id, resnapshotProjectId: input.projectId }, 404);
  });

  it("rejects private and unconfirmed snapshot media without inserting or changing a row", async () => {
    const { admin, viewer, input, publish, document } = await fixture();
    const { id } = await publish();
    const before = await db.select().from(flowShowcases);
    const expected = await post("publish", { ...input, filmUrl: url("private.mp4") }, 403);
    expect(expected).toMatchObject({ code: "GENERATION_INPUT_REUPLOAD_REQUIRED" });
    for (const [name, owner] of [
      ["private.png", viewer],
      ["pending.png", admin],
    ] as const) {
      await db.insert(mediaUploads).values({
        userId: owner.id,
        purpose: "canvas",
        r2Key: `projects/demo/${name}`,
        stagingKey: `staging/${name}`,
        filename: name,
        mimeType: "image/png",
        declaredSize: 4096,
        confirmedAt: owner === admin ? null : new Date(),
      });
      document.nodes[0].imageDisplayMetadata!.url = url(name);
      await db
        .update(projects)
        .set({ canvasData: storeMediaKeys(document) })
        .where(eq(projects.id, input.projectId));
      expect(await post("publish", input, 403)).toEqual(expected);
      expect(
        await post("update", { id, sortOrder: 5, resnapshotProjectId: input.projectId }, 403),
      ).toEqual(expected);
      expect(await db.select().from(flowShowcases)).toEqual(before);
    }
  });

  it("rechecks retained card media when resnapshotting", async () => {
    const { input, publish } = await fixture();
    const { id } = await publish();
    await db.delete(aiImages).where(eq(aiImages.r2Key, "projects/demo/cover.png"));
    const before = await db.select().from(flowShowcases);
    const update = { id, resnapshotProjectId: input.projectId };
    await post("update", update, 403);
    expect(await db.select().from(flowShowcases)).toEqual(before);
    expect(await post("update", { ...update, coverUrl: url("new.png") })).toMatchObject({
      coverUrl: url("new.png"),
    });
  });

  it("never republishes a grant from the same or another showcase, even while public", async () => {
    const { admin, input, publish, document } = await fixture();
    const { id } = await publish();
    await post("update", { id, visibility: "public" });
    const other = await publish();
    const replacement = await createTestProject(admin.id);
    const next = { ...createNodeFlowDocument(), nodes: [document.nodes[1]] };
    await db.update(projects).set({ canvasData: next }).where(eq(projects.id, replacement.id));
    await post("update", { id: other.id, resnapshotProjectId: replacement.id });
    await db.delete(aiImages).where(eq(aiImages.r2Key, "projects/demo/music.mp3"));
    await expect(assertMediaResourceAccess(admin.id, [url("music.mp3")])).resolves.toBeUndefined();
    const before = await db.select().from(flowShowcases).orderBy(flowShowcases.id);
    await post("publish", input, 403);
    for (const target of [id, other.id]) {
      await post("update", { id: target, resnapshotProjectId: input.projectId }, 403);
    }
    await post("update", { id: other.id, coverUrl: url("music.mp3") }, 403);
    expect(await db.select().from(flowShowcases).orderBy(flowShowcases.id)).toEqual(before);
    await post("delete", { id });
    await post("publish", input, 403);
  });

  it("allows official public assets in the snapshot without an upload", async () => {
    const { input, document, publish } = await fixture();
    const asset = publicMediaAssets["/gpt-image-25/lamp-sketch.webp"]!;
    document.nodes[0].imageDisplayMetadata!.url = asset.url;
    await db
      .update(projects)
      .set({ canvasData: storeMediaKeys(document) })
      .where(eq(projects.id, input.projectId));
    const { id } = await publish();
    const [stored] = await db.select().from(flowShowcases).where(eq(flowShowcases.id, id));
    expect(stored.mediaKeys).toContain(new URL(asset.url).pathname.slice(1));
  });

  it.each(["admin@example.com", ""])(
    "restricts mixed visibility and revokes access immediately with ADMIN_EMAILS=%s",
    async (emails) => {
      const { admin, viewer, publish } = await fixture();
      const hidden = await publish();
      const { id } = await publish();
      const visible = await post("update", { id, visibility: "public", coverUrl: url("new.png") });
      session.user = viewer;
      vi.stubEnv("ADMIN_EMAILS", emails);
      expect(await post("list", {})).toEqual({ items: [visible] });
      await post("get", { id: hidden.id }, 404);
      await post("use", { id: hidden.id }, 404);
      await post("get", { id });
      await post("use", { id });
      await expect(assertMediaResourceAccess(viewer.id, [card.coverUrl])).rejects.toMatchObject({
        status: 403,
      });
      await expect(assertMediaResourceAccess(viewer.id, [url("new.png")])).resolves.toBeUndefined();

      session.user = admin;
      vi.stubEnv("ADMIN_EMAILS", admin.email);
      await post("update", { id, visibility: "admin" });
      session.user = viewer;
      vi.stubEnv("ADMIN_EMAILS", emails);
      expect(await post("list", {})).toEqual({ items: [] });
      await post("get", { id }, 404);
      await post("use", { id }, 404);
      await expect(assertMediaResourceAccess(viewer.id, [url("new.png")])).rejects.toMatchObject({
        status: 403,
      });
      await expect(assertMediaResourceAccess(viewer.id, [url("frame.png")])).rejects.toMatchObject({
        status: 403,
      });
    },
  );

  it("requires a session and hides restricted rows and mutations from non-admins", async () => {
    const { viewer, input, publish } = await fixture();
    const { id } = await publish();
    session.user = null;
    for (const path of ["list", "get", "use"]) await post(path, path === "list" ? {} : { id }, 401);
    await post("publish", input, 401);
    await post("update", { id, visibility: "public" }, 401);
    await post("delete", { id }, 401);
    session.user = viewer;
    await post("publish", input, 403);
    await post("update", { id, visibility: "public" }, 403);
    await post("delete", { id }, 403);
    expect(await post("list", {})).toEqual({ items: [] });
    await post("get", { id }, 404);
    await post("use", { id }, 404);
  });

  it("publishes a normalized snapshot, orders summaries, and clones into a valid private project", async () => {
    const { admin, document, publish } = await fixture();
    const first = await publish();
    const latest = await publish();
    const top = await publish(-1);
    expect(first).toMatchObject({
      ...card,
      visibility: "admin",
      nodeCount: 5,
      nodeTypeCounts: { image: 1, video: 1, audio: 1, playlist: 1, text: 1 },
    });
    expect(await post("list", {})).toEqual({ items: [top, latest, first] });
    const { id } = first;
    const [stored] = await db.select().from(flowShowcases).where(eq(flowShowcases.id, id));
    expect(stored.filmUrl).toBe("projects/demo/film.mp4");
    expect(stored.coverUrl).toBe("projects/demo/cover.png");
    expect(stored.document.nodes[0].media?.url).toBe("projects/demo/frame.png");
    expect(stored.mediaKeys.sort()).toEqual(files.map((name) => `projects/demo/${name}`).sort());
    const original = flowShowcaseDetailSchema.parse(await post("get", { id }));
    expect(original.document.groups).toEqual(document.groups);
    expect(original.document.stacks).toEqual(document.stacks);
    expect(original.document.timeline).toEqual(document.timeline);
    expect(original.document.nodes[0].imageDisplayMetadata).toEqual(
      document.nodes[0].imageDisplayMetadata,
    );
    expect(original.document.nodes.slice(1)).toEqual(document.nodes.slice(1));
    vi.stubEnv("R2_CDN_DOMAIN", "img.berryon.ai");
    const detail = flowShowcaseDetailSchema.parse(await post("get", { id }));
    expect(detail.filmUrl).toBe("https://img.berryon.ai/projects/demo/film.mp4");
    expect(detail.document.timeline?.audio?.musicUrl).toBe(
      "https://img.berryon.ai/projects/demo/music.mp3",
    );
    expect(detail.document.edges).toEqual(document.edges);
    expect(detail.document.runs).toEqual([]);
    for (const node of detail.document.nodes) {
      expect(node.origin).toBeNull();
      expect(node).not.toHaveProperty("resultPreview");
      expect(node).not.toHaveProperty("resultHistory");
    }
    const { projectId } = useFlowShowcaseResultSchema.parse(await post("use", { id }));
    const response = await app.request(`/api/projects/${projectId}`);
    expect(response.status).toBe(200);
    const { data } = (await response.json()) as { data: { canvasData: unknown } };
    expect(data).toMatchObject({
      name: card.copy.en.title,
      userId: admin.id,
      isPublic: false,
      defaultChatComposerMode: "agent",
    });
    expect(nodeFlowDocumentSchema.parse(data.canvasData)).toEqual({
      ...detail.document,
      revision: 0,
    });
    const [clone] = await db.select().from(projects).where(eq(projects.id, projectId));
    expect(clone.canvasData).toEqual({ ...stored.document, revision: 0 });
  });

  it("grants only visible media and recomputes access after card edits, resnapshot and deletion", async () => {
    const { admin, viewer, publish, document } = await fixture();
    const { id } = await publish();
    const otherAdmin = await createTestUser({ email: "other@example.com" });
    vi.stubEnv("ADMIN_EMAILS", `${admin.email},${otherAdmin.email}`);
    const denied = { status: 403, code: "GENERATION_INPUT_REUPLOAD_REQUIRED" };
    await expect(assertMediaResourceAccess(otherAdmin.id, files.map(url))).resolves.toBeUndefined();
    await expect(assertMediaResourceAccess(viewer.id, [url("frame.png")])).rejects.toMatchObject(
      denied,
    );
    await post("update", { id, visibility: "public" });
    session.user = viewer;
    expect(await post("list", {})).toMatchObject({ items: [{ id }] });
    expect(await post("get", { id })).toMatchObject({ id });
    const { projectId } = useFlowShowcaseResultSchema.parse(await post("use", { id }));
    const [clone] = await db.select().from(projects).where(eq(projects.id, projectId));
    expect(clone.userId).toBe(viewer.id);
    await expect(assertMediaResourceAccess(viewer.id, files.map(url))).resolves.toBeUndefined();
    for (const name of ["unused.png", "private.png"])
      await expect(assertMediaResourceAccess(viewer.id, [url(name)])).rejects.toMatchObject(denied);

    session.user = admin;
    await post("update", { id, coverUrl: url("new.png") });
    await expect(assertMediaResourceAccess(viewer.id, [card.coverUrl])).rejects.toMatchObject(
      denied,
    );
    const replacement = await createTestProject(admin.id);
    const next = { ...createNodeFlowDocument(), nodes: [document.nodes[1]] };
    await db.update(projects).set({ canvasData: next }).where(eq(projects.id, replacement.id));
    const result = await post("update", { id, resnapshotProjectId: replacement.id });
    expect(result).toMatchObject({
      nodeCount: 1,
      nodeTypeCounts: { image: 0, video: 1 },
      coverUrl: url("new.png"),
    });
    await expect(assertMediaResourceAccess(viewer.id, [url("frame.png")])).rejects.toMatchObject(
      denied,
    );
    await expect(
      assertMediaResourceAccess(viewer.id, [url("new.png"), card.filmUrl, url("clip.mp4")]),
    ).resolves.toBeUndefined();
    expect(await post("delete", { id })).toEqual({ id });
    await expect(assertMediaResourceAccess(viewer.id, [url("clip.mp4")])).rejects.toMatchObject(
      denied,
    );
    await post("get", { id }, 404);
  });

  it("rejects invalid, empty, oversized and foreign projects and inaccessible card media", async () => {
    const { viewer, admin, input, publish, document } = await fixture();
    const { id } = await publish();
    const foreign = await createTestProject(viewer.id);
    await post("publish", { ...input, projectId: foreign.id }, 404);
    await post("update", { id, resnapshotProjectId: foreign.id }, 404);
    await post("publish", { ...input, filmUrl: url("private.mp4") }, 403);
    await post("update", { id, coverUrl: url("private.png") }, 403);
    const project = await createTestProject(admin.id);
    await post("publish", { ...input, projectId: project.id }, 400);
    const empty = createNodeFlowDocument();
    const large = {
      ...empty,
      nodes: Array.from({ length: 10 }, (_, i) => ({
        ...document.nodes[1],
        id: String(i),
        draft: { prompt: "树".repeat(10_000), count: 1 },
      })),
    };
    for (const canvasData of [empty, large]) {
      await db.update(projects).set({ canvasData }).where(eq(projects.id, project.id));
      await post("publish", { ...input, projectId: project.id }, 400);
      await post("update", { id, resnapshotProjectId: project.id }, 400);
    }
  });
});
