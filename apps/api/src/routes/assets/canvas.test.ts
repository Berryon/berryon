import type { ApiSuccess, SaveFromCanvas } from "@repo/shared";
import { eq } from "drizzle-orm";
import { Hono } from "hono";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "../../db";
import { aiImages, assetFolders, assets, userStorageUsage } from "../../db/schema";
import { servicesMiddleware } from "../../middleware/services";
import { createMockServices } from "../../test/mocks";
import { createTestUser } from "../../test/setup";
import { canvasRoute } from "./canvas";
import { crudRoute } from "./crud";

const sessionState = vi.hoisted(() => ({ userId: null as string | null }));
vi.mock("../../lib/mock-session", () => ({
  getSessionOrMock: vi.fn(async () =>
    sessionState.userId ? { user: { id: sessionState.userId } } : null,
  ),
}));

function createTestApp() {
  const services = createMockServices();
  const copy = vi.spyOn(services.r2Service, "copyObject");
  const app = new Hono()
    .use("*", servicesMiddleware(services))
    .route("/assets", canvasRoute)
    .route("/assets", crudRoute);
  return { app, copy };
}

async function sourceMedia(userId: string, type: "image" | "video" = "image") {
  const extension = type === "video" ? "mp4" : "png";
  const key = `generated/${userId}/${crypto.randomUUID()}.${extension}`;
  const [source] = await db
    .insert(aiImages)
    .values({
      userId,
      mediaType: type,
      prompt: "Generated reference",
      r2Key: key,
      r2Url: `https://img.berryon.art/${key}`,
      mimeType: `${type}/${extension}`,
      width: 1280,
      height: 720,
      fileSize: 1024,
      duration: type === "video" ? 5 : null,
      status: "completed",
    })
    .returning();
  return source;
}

function save(app: ReturnType<typeof createTestApp>["app"], input: SaveFromCanvas) {
  return app.request("/assets/save-from-canvas", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(input),
  });
}

describe("POST /assets/save-from-canvas directory selection", () => {
  beforeEach(() => {
    sessionState.userId = null;
  });

  it.each(["image", "video"] as const)(
    "saves owned %s media directly into an owned folder and makes it searchable",
    async (type) => {
      const owner = await createTestUser();
      sessionState.userId = owner.id;
      const source = await sourceMedia(owner.id, type);
      const [folder] = await db
        .insert(assetFolders)
        .values({ userId: owner.id, name: "Results" })
        .returning();
      const { app, copy } = createTestApp();
      const response = await save(app, {
        aiImageId: source.id,
        folderId: folder.id,
        title: "Selected variant",
      });
      expect(response.status).toBe(201);
      const json = (await response.json()) as ApiSuccess<typeof assets.$inferSelect>;
      expect(json.data).toMatchObject({
        userId: owner.id,
        folderId: folder.id,
        title: "Selected variant",
        type,
        sourceAiImageId: source.id,
        duration: source.duration,
        mimeType: source.mimeType,
      });
      expect(copy).toHaveBeenCalledWith(source.r2Key, json.data.r2Key);
      const listed = await app.request("/assets/list", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ type, folderId: folder.id, search: "selected" }),
      });
      const list = (await listed.json()) as ApiSuccess<{ items: Array<{ id: string }> }>;
      expect(list.data.items.map((asset) => asset.id)).toEqual([json.data.id]);
      const usage = await db.query.userStorageUsage.findFirst({
        where: eq(userStorageUsage.userId, owner.id),
      });
      expect(usage).toMatchObject({
        totalBytes: source.fileSize,
        imageCount: type === "image" ? 1 : 0,
        videoCount: type === "video" ? 1 : 0,
      });
    },
  );

  it.each([undefined, null])(
    "keeps folderId %s compatible with unfiled saves",
    async (folderId) => {
      const owner = await createTestUser();
      sessionState.userId = owner.id;
      const source = await sourceMedia(owner.id);
      const { app } = createTestApp();
      const response = await save(app, { aiImageId: source.id, folderId });
      expect(response.status).toBe(201);
      const json = (await response.json()) as ApiSuccess<typeof assets.$inferSelect>;
      expect(json.data.folderId).toBeNull();
    },
  );

  it.each(["foreign", "missing"])("rejects a %s folder before copying any object", async (kind) => {
    const owner = await createTestUser();
    const foreign = await createTestUser();
    sessionState.userId = owner.id;
    const source = await sourceMedia(owner.id);
    const [folder] = await db
      .insert(assetFolders)
      .values({ userId: foreign.id, name: "Private folder" })
      .returning();
    const { app, copy } = createTestApp();
    const response = await save(app, {
      aiImageId: source.id,
      folderId: kind === "foreign" ? folder.id : crypto.randomUUID(),
    });
    expect(response.status).toBe(404);
    expect(copy).not.toHaveBeenCalled();
    expect(await db.select().from(assets)).toHaveLength(0);
    expect(await db.select().from(userStorageUsage)).toHaveLength(0);
  });

  it("rejects another user's source before copying it", async () => {
    const owner = await createTestUser();
    const foreign = await createTestUser();
    sessionState.userId = owner.id;
    const source = await sourceMedia(foreign.id, "video");
    const { app, copy } = createTestApp();
    expect((await save(app, { aiImageId: source.id, folderId: null })).status).toBe(404);
    expect(copy).not.toHaveBeenCalled();
  });

  it("requires authentication before copying", async () => {
    const { app, copy } = createTestApp();
    expect((await save(app, { aiImageId: crypto.randomUUID() })).status).toBe(401);
    expect(copy).not.toHaveBeenCalled();
  });
});
