import { randomUUID } from "node:crypto";
import {
  BERRYON_ACCOUNT_LIMITS,
  createNodeFlowDocument,
  generateImageSchema,
  nodeFlowDocumentSchema,
  type SharedFlow,
} from "@repo/shared";
import { eq } from "drizzle-orm";
import { Hono } from "hono";
import { beforeEach, expect, it, vi } from "vitest";
import { db } from "../../db";
import { aiImages, projects, userStorageUsage } from "../../db/schema";
import {
  assertMediaResourceAccess,
  readVerifiedImageDimensions,
} from "../../lib/media-resource-access";
import { resolveMediaKeys } from "../../lib/media-storage-normalize";
import { streamReviewMedia } from "../../lib/r2";
import type { IR2Service } from "../../services/types";
import { createTestProject, createTestUser } from "../../test/setup";
import route from "./index";

const session = vi.hoisted(() => ({ user: null as null | { id: string } }));
vi.mock("../../lib/mock-session", () => ({
  getSessionOrMock: async () => (session.user ? session : null),
}));
vi.mock("../../lib/r2", async (original) => ({
  ...(await original<typeof import("../../lib/r2")>()),
  streamReviewMedia: vi.fn(),
}));
const storage = { copyObject: vi.fn(), headObject: vi.fn(), delete: vi.fn() };
const app = new Hono()
  .use("*", async (c, next) => {
    c.set("r2Service", storage as unknown as IR2Service);
    await next();
  })
  .route("/", route);
const key = "projects/private/owner.png";
const url = `https://cdn.berryon.ai/${key}`;
const post = async <T = { token: string }>(path: string, input: object, status = 200) => {
  const response = await app.request(`/flow/${path}`, {
    method: "POST",
    body: JSON.stringify(input),
    headers: { "Content-Type": "application/json" },
  });
  const body = (await response.json()) as { data: T };
  expect(response.status, JSON.stringify(body)).toBe(status);
  return body.data;
};
async function fixture(foreign = false) {
  const owner = await createTestUser();
  const viewer = await createTestUser();
  const { id: projectId } = await createTestProject(owner.id, {
    description: "private agent chat",
  });
  const taskId = randomUUID(),
    assetId = randomUUID(),
    runId = randomUUID();
  const document = nodeFlowDocumentSchema.parse({
    ...createNodeFlowDocument(),
    nodes: [
      {
        id: "frame",
        title: "Frame",
        type: "image",
        position: { x: 10, y: 20 },
        media: { id: assetId, url },
        origin: null,
        draft: {
          prompt: "Visible",
          count: 1,
          promptParts: [{ type: "asset", assetId, title: "Reference", media: { url } }],
        },
      },
    ],
    runs: [
      {
        id: runId,
        nodeId: "frame",
        taskId,
        status: "failed",
        inputs: [],
        results: [],
        error: "private provider failure",
        request: {
          kind: "image",
          input: generateImageSchema.parse({ projectId, prompt: "hidden request" }),
        },
      },
    ],
  });
  await db
    .update(projects)
    .set({ canvasData: document, editorType: "flow" })
    .where(eq(projects.id, projectId));
  await db.insert(aiImages).values({
    userId: foreign ? viewer.id : owner.id,
    projectId,
    r2Key: key,
    r2Url: url,
    width: 10,
    height: 10,
    fileSize: 512,
  });
  session.user = owner;
  const link = (action: string, status = 200) => post("link", { projectId, action }, status);
  const { token } = await link("enable");
  const access = { projectId, token };
  const input = { ...access, mutationId: randomUUID() };
  return {
    owner,
    viewer,
    access,
    input,
    link,
    secrets: [
      assetId,
      taskId,
      runId,
      owner.id,
      owner.email,
      key,
      token,
      "private provider failure",
      "hidden request",
      "private agent chat",
      "balance",
      "assetId",
      "taskId",
      "request",
      "origin",
      "runs",
    ],
  };
}
beforeEach(() => {
  vi.clearAllMocks();
  storage.headObject.mockResolvedValue({ size: 512, contentType: "image/png" });
  vi.mocked(streamReviewMedia).mockImplementation(async () => new Response("media"));
});
it("isolates link administration, hides private fields, and revokes the document and media together", async () => {
  const { owner, viewer, access, link, input, secrets } = await fixture();
  session.user = viewer;
  for (const action of ["settings", "disable", "enable", "allow"]) await link(action, 404);
  await post("copy", input, 403);
  session.user = null;
  await post("copy", input, 401);
  const view = await post<SharedFlow>("view", access);
  expect(view.nodes[0]).toMatchObject({ prompt: "Visible", media: expect.any(String) });
  for (const secret of secrets) expect(JSON.stringify(view)).not.toContain(secret);
  const path = `/flow/media?projectId=${access.projectId}&media=${view.nodes[0].media}`;
  expect((await app.request(path)).status).toBe(200);
  expect(streamReviewMedia).toHaveBeenCalledWith(key, undefined, expect.anything());
  expect((await app.request(path.replace(access.projectId, randomUUID()))).status).toBe(404);
  await post("view", { ...access, token: "bad" }, 404);
  await post("view", { ...access, projectId: randomUUID() }, 404);
  session.user = owner;
  await link("disable");
  await post("view", access, 404);
  expect((await app.request(path)).status).toBe(404);
  const next = await link("enable");
  expect(next.token).not.toBe(access.token);
  await post("view", access, 404);
  await db.update(projects).set({ deletedAt: new Date() }).where(eq(projects.id, access.projectId));
  await post("view", { ...access, ...next }, 404);
});
it("deduplicates media and concurrent copies, authorizes the new owner and meters once", async () => {
  const { owner, viewer, link, input, secrets } = await fixture();
  await link("allow");
  session.user = viewer;
  const copy = () => post<{ projectId: string }>("copy", input);
  const [first, second] = await Promise.all([copy(), copy()]);
  expect(first).toEqual(second);
  expect(await copy()).toEqual(first);
  const [project] = await db.select().from(projects).where(eq(projects.id, first.projectId));
  expect(project).toMatchObject({ userId: viewer.id, isPublic: false, editorType: "flow" });
  const document = nodeFlowDocumentSchema.parse(resolveMediaKeys(project.canvasData));
  for (const secret of secrets.slice(0, 7)) expect(JSON.stringify(document)).not.toContain(secret);
  await assertMediaResourceAccess(viewer.id, [document.nodes[0].media!.url]);
  expect(await readVerifiedImageDimensions(document.nodes[0].media!.url)).toEqual({
    width: 10,
    height: 10,
  });
  expect(
    await db.select().from(userStorageUsage).where(eq(userStorageUsage.userId, viewer.id)),
  ).toMatchObject([{ canvasUploadBytes: 512, canvasUploadCount: 1 }]);
  session.user = owner;
  await link("disable");
  session.user = viewer;
  await post("copy", input, 404);
});
it("does not grant foreign media even if the viewer owns it", async () => {
  const { viewer, link, input, access } = await fixture(true);
  await link("allow");
  session.user = viewer;
  expect((await post<SharedFlow>("view", access)).nodes[0].media).toBeNull();
  await post("copy", input, 409);
  expect(storage.copyObject).not.toHaveBeenCalled();
});
it("cleans up failed copies on quota rejection and revocation during transfer", async () => {
  const { owner, viewer, link, input } = await fixture();
  await link("allow");
  session.user = viewer;
  await db
    .insert(userStorageUsage)
    .values({ userId: viewer.id, totalBytes: BERRYON_ACCOUNT_LIMITS.workspaceStorageLimitBytes });
  await post("copy", input, 402);
  await db.delete(userStorageUsage).where(eq(userStorageUsage.userId, viewer.id));
  storage.copyObject.mockImplementationOnce(async () => {
    session.user = owner;
    await link("disable");
    session.user = viewer;
  });
  await post("copy", input, 404);
  expect(storage.delete).toHaveBeenCalledTimes(2);
  expect(await db.select().from(projects).where(eq(projects.userId, viewer.id))).toHaveLength(0);
});
