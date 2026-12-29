import { randomUUID } from "node:crypto";
import { MAX_UPLOAD_SIZE } from "@repo/shared";
import { eq } from "drizzle-orm";
import { Hono } from "hono";
import sharp from "sharp";
import { afterEach, describe, expect, it, vi } from "vitest";
import { getDb } from "../../db";
import { aiImages, assets, generationTasks, mediaUploads } from "../../db/schema";
import { servicesMiddleware } from "../../middleware/services";
import { createMockServices } from "../../test/mocks";
import { createTestUser } from "../../test/setup";

let currentSessionUserId = `marketing-tool-upload-test-user-${randomUUID()}`;

vi.mock("../../lib/generation-runtime-dispatch", () => ({ dispatchGenerationTask: vi.fn() }));

vi.mock("../../lib/mock-session", () => ({
  getSessionOrMock: vi.fn().mockImplementation(async () => ({
    user: {
      id: currentSessionUserId,
      name: "Test User",
      email: `${currentSessionUserId}@example.com`,
    },
    session: {
      id: `test-session-${currentSessionUserId}`,
    },
  })),
  isMockSessionEnabled: vi.fn().mockReturnValue(false),
}));

import { mediaCdnUrl } from "../../lib/media-url";
import { publicResources } from "../../lib/public-media-by-key";
import marketingToolsRoute from ".";
import {
  getMarketingToolUploadKeyFromUrl,
  validateMarketingToolImageUrl,
  validateMarketingToolUrls,
} from "./upload";

function createTestApp() {
  const services = createMockServices();
  const app = new Hono();

  app.use(
    "*",
    servicesMiddleware({
      aiService: services.aiService,
      r2Service: services.r2Service,
    }),
  );
  app.route("/marketing-tools", marketingToolsRoute);

  return { app, ...services };
}

async function createSignedInUser() {
  currentSessionUserId = `marketing-tool-upload-test-user-${randomUUID()}`;
  return createTestUser({ id: currentSessionUserId, balanceMicroUsd: 10_000_000 });
}

function post(app: Hono, path: string, body: Record<string, unknown>) {
  return app.request(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

async function createQueuedMarketingTask(userId: string) {
  const db = getDb();
  const taskId = randomUUID();

  await db.insert(generationTasks).values({
    id: taskId,
    projectId: null,
    userId,
    source: "marketing_tool",
    type: "image_generate",
    status: "queued",
    priority: 0,
    requestPayload: {
      operation: "generate",
      payload: {
        prompt: "Create a comparison infographic",
        model: "gpt-image-2",
      },
    },
    provider: "fal",
    providerModel: "gpt-image-2",
    reservedMicroUsd: 50,
    reservationStatus: "reserved",
    attemptCount: 0,
  } as any);

  return taskId;
}

async function createResult(userId: string, mediaType: "image" | "video" = "image") {
  const id = randomUUID();
  const r2Key = `generation-results/${randomUUID()}/a/0`;
  const url = mediaCdnUrl(r2Key);
  await getDb()
    .insert(aiImages)
    .values({
      id,
      userId,
      mediaType,
      r2Key,
      r2Url: url,
      width: 800,
      height: 600,
      fileSize: 1500,
      mimeType: mediaType === "video" ? "video/mp4" : "image/png",
      duration: mediaType === "video" ? 5 : null,
      coverR2Url: mediaType === "video" ? `${url}_cover.webp` : null,
    });
  return { mediaId: id, mediaType, url };
}

afterEach(() => vi.unstubAllEnvs());

describe("Studio history and media access", () => {
  it("includes image facts only for owned results, with an empty map for empty pages", async () => {
    const user = await createSignedInUser();
    const { app } = createTestApp();
    const history = async () => (await post(app, "/marketing-tools/history", {})).json();
    expect(await history()).toEqual({
      success: true,
      data: { tasks: [], nextCursor: null, mediaFacts: {} },
    });
    const own = await createResult(user.id);
    const other = await createResult((await createTestUser()).id);
    const taskId = await createQueuedMarketingTask(user.id);
    await getDb()
      .update(generationTasks)
      .set({
        status: "succeeded",
        results: [own, other],
        requestPayload: {
          operation: "generate",
          metadata: { marketingTool: { toolSlug: "model-generator" } },
          payload: { model: "gpt-image-2", prompt: "summer" },
        },
      })
      .where(eq(generationTasks.id, taskId));
    const result = await history();
    expect(result).toMatchObject({
      data: {
        tasks: [{ id: taskId, generation: { kind: "image", prompt: "summer", remixable: true } }],
      },
    });
    expect(result).toHaveProperty("data.mediaFacts", {
      [own.mediaId]: { width: 800, height: 600, fileSize: 1500, mimeType: "image/png" },
    });
    expect(result).not.toHaveProperty("data.tasks.0.requestPayload");
  });

  it("accepts owned completed images and library assets on local storage and rejects foreign or invalid media", async () => {
    vi.stubEnv("SELF_HOST_MODE", "true");
    vi.stubEnv("S3_PUBLIC_URL", "http://localhost:8080/media");
    vi.stubEnv("S3_FORCE_PATH_STYLE", "true");
    vi.stubEnv("S3_BUCKET_NAME", "studio");
    const { id: userId } = await createSignedInUser();
    const { r2Service, app } = createTestApp();
    const own = await createResult(userId);
    const other = await createResult((await createTestUser()).id);
    const video = await createResult(userId, "video");
    const key = `assets/${randomUUID()}`;
    const assetUrl = mediaCdnUrl(key);
    await getDb().insert(assets).values({
      userId,
      title: "photo",
      type: "image",
      mimeType: "image/png",
      r2Key: key,
      r2Url: assetUrl,
      fileSize: 240,
    });
    const validate = (...urls: string[]) => validateMarketingToolUrls({ userId, urls, r2Service });
    expect(await validate(own.url, assetUrl)).toBeNull();
    expect(await validate(own.url, other.url)).toMatch(/confirmed/);
    expect(await validate(video.url)).toBeTruthy();
    for (const [path, body] of [
      ["generate", { toolSlug: "model-generator", prompt: "sun", referenceImages: [other.url] }],
      ["upscale", { toolSlug: "ai-image-upscaler", imageUrl: other.url }],
      ["remove-background", { toolSlug: "ai-background-remover", imageUrl: other.url }],
    ] as const) {
      const res = await post(app, `/marketing-tools/${path}`, body);
      expect(res.status).toBe(400);
      expect(await res.json()).toMatchObject({
        error: { message: expect.stringMatching(/confirmed/) },
      });
    }
    await getDb().update(aiImages).set({ status: "pending" }).where(eq(aiImages.id, own.mediaId));
    expect(await validate(own.url)).toBeTruthy();
    await getDb().update(assets).set({ mimeType: "video/mp4" }).where(eq(assets.r2Key, key));
    expect(await validate(assetUrl)).toMatch(/image resource/);
  });

  it("keeps generated results above the upload limit and official images usable", async () => {
    const { id: userId } = await createSignedInUser();
    const { r2Service } = createTestApp();
    const large = await createResult(userId);
    await getDb()
      .update(aiImages)
      .set({ fileSize: MAX_UPLOAD_SIZE * 2 })
      .where(eq(aiImages.id, large.mediaId));
    const official = [...publicResources].find(([, item]) => item.contentType.startsWith("image/"));
    const officialVideo = [...publicResources].find(([, item]) =>
      item.contentType.startsWith("video/"),
    );
    const validate = (...urls: string[]) => validateMarketingToolUrls({ userId, urls, r2Service });
    expect(await validate(large.url, mediaCdnUrl(official![0]))).toBeNull();
    if (officialVideo)
      expect(await validate(mediaCdnUrl(officialVideo[0]))).toMatch(/image resource/);
  });

  it.each(["generate", "upscale", "remove-background"])(
    "submits %s with an owned generated image over HTTP",
    async (path) => {
      vi.stubEnv("SELF_HOST_MODE", "true");
      vi.stubEnv("S3_PUBLIC_URL", "http://localhost:8080/media");
      vi.stubEnv("APIMART_API_KEY", "test-key");
      vi.stubEnv("FAL_KEY", "test-key");
      const user = await createSignedInUser();
      const { app } = createTestApp();
      const { url: imageUrl } = await createResult(user.id);
      const body =
        path === "generate"
          ? { toolSlug: "model-generator", prompt: "sun", referenceImages: [imageUrl] }
          : {
              toolSlug: path === "upscale" ? "ai-image-upscaler" : "ai-background-remover",
              imageUrl,
            };
      const result = await post(app, `/marketing-tools/${path}`, body);
      expect(await result.json()).toMatchObject({
        success: true,
        data: { task: { id: expect.any(String) } },
      });
      expect(result.status).toBe(201);
    },
  );

  it("continues and imports only succeeded video results owned by the caller", async () => {
    const { id: userId } = await createSignedInUser();
    const { app } = createTestApp();
    const video = await createResult(userId, "video");
    const other = await createResult((await createTestUser()).id, "video");
    const taskId = await createQueuedMarketingTask(userId);
    const send = (path: string, mediaId = video.mediaId) =>
      post(app, `/marketing-tools/${path}`, { taskId, mediaId });
    await getDb()
      .update(generationTasks)
      .set({
        type: "video_generate",
        providerModel: "seedance-2.0",
        results: [video, other],
        requestPayload: {
          operation: "video_generate",
          metadata: { marketingTool: { toolSlug: "model-generator" } },
          payload: { prompt: "a wave", model: "seedance-2.0", duration: 5 },
        },
      })
      .where(eq(generationTasks.id, taskId));
    expect((await send("continue")).status).toBe(404);
    await getDb()
      .update(generationTasks)
      .set({ status: "succeeded" })
      .where(eq(generationTasks.id, taskId));
    expect(await (await send("continue")).json()).toMatchObject({
      data: {
        mediaId: video.mediaId,
        canvasUrl: `/canvas/new?importMedia=${video.mediaId}&marketingTask=${taskId}`,
      },
    });
    expect(await (await send("import-media")).json()).toMatchObject({
      data: {
        media: {
          id: video.mediaId,
          mediaType: "video",
          r2Url: video.url,
          coverUrl: `${video.url}_cover.webp`,
          duration: 5,
        },
      },
    });
    expect(await (await post(app, "/marketing-tools/history", {})).json()).toMatchObject({
      data: { tasks: [{ generation: { kind: "video", prompt: "a wave" } }], mediaFacts: {} },
    });
    await getDb()
      .update(generationTasks)
      .set({
        requestPayload: {
          operation: "video_generate",
          metadata: { marketingTool: { toolSlug: "ai-dance-generator" } },
          payload: { prompt: "internal wording", model: "seedance-2.0", duration: 5 },
        },
      })
      .where(eq(generationTasks.id, taskId));
    expect(await (await send("import-media")).json()).toMatchObject({
      data: { media: { prompt: "Ai dance generator" } },
    });
    for (const path of ["continue", "import-media"]) {
      expect((await send(path, other.mediaId)).status).toBe(404);
      expect((await send(path, randomUUID())).status).toBe(404);
    }
    await createSignedInUser();
    for (const path of ["continue", "import-media"]) expect((await send(path)).status).toBe(404);
  });
});

describe("marketing tool upload and status contracts", () => {
  it("presigns and confirms marketing tool uploads under a user-owned prefix", async () => {
    vi.stubEnv("SELF_HOST_MODE", "true");
    vi.stubEnv("S3_PUBLIC_URL", "http://127.0.0.1:43117/media");
    const user = await createSignedInUser();
    const { app, r2Service } = createTestApp();

    const presignRes = await post(app, "/marketing-tools/upload", {
      contentType: "image/png",
      fileSize: 2048,
      filename: "source.png",
    });

    expect(presignRes.status).toBe(200);
    const presignJson: any = await presignRes.json();
    expect(presignJson.success).toBe(true);
    expect(presignJson.data.key).toContain(`users/${user.id}/marketing-tools/uploads/`);
    expect(presignJson.data.cdnUrl).toBe(mediaCdnUrl(presignJson.data.key));

    const bytes = await sharp({ create: { width: 16, height: 8, channels: 3, background: "red" } })
      .png()
      .toBuffer();
    const [receipt] = await getDb()
      .select()
      .from(mediaUploads)
      .where(eq(mediaUploads.r2Key, presignJson.data.key));
    r2Service.setObject(receipt!.stagingKey, bytes);

    const confirmRes = await post(app, "/marketing-tools/upload/confirm", {
      contentType: "image/png",
      fileSize: 2048,
      filename: "source.png",
      key: presignJson.data.key,
    });

    expect(confirmRes.status).toBe(200);
    const confirmJson: any = await confirmRes.json();
    expect(confirmJson.success).toBe(true);
    r2Service.setHeadSize(presignJson.data.key, bytes.length);
    expect(
      await validateMarketingToolImageUrl({
        r2Service,
        url: confirmJson.data.cdnUrl,
        userId: user.id,
      }),
    ).toBeNull();
    expect(confirmJson.data).toMatchObject({
      cdnUrl: presignJson.data.cdnUrl,
      fileSize: bytes.length,
      key: presignJson.data.key,
    });
  });

  it("rejects oversized marketing tool upload presign requests", async () => {
    await createSignedInUser();
    const { app } = createTestApp();

    const res = await post(app, "/marketing-tools/upload", {
      contentType: "image/png",
      fileSize: MAX_UPLOAD_SIZE + 1,
      filename: "too-large.png",
    });

    expect(res.status).toBe(400);
  });

  it("rejects base64 reference images for marketing generation", async () => {
    await createSignedInUser();
    const { app } = createTestApp();

    const res = await post(app, "/marketing-tools/generate", {
      toolSlug: "ai-watermark-remover",
      promptSlug: "automatic-watermark-cleanup",
      prompt: "Clean the image.",
      model: "gpt-image-2",
      aspectRatio: "1:1",
      imageSize: "1K",
      referenceImages: ["data:image/png;base64,abc123"],
    });

    expect(res.status).toBe(400);
    const json: any = await res.json();
    expect(json.success).toBe(false);
  });

  it("accepts references confirmed under the canonical or a legacy media host", async () => {
    const user = await createSignedInUser();
    const { app, r2Service } = createTestApp();

    const presignRes = await post(app, "/marketing-tools/upload", {
      contentType: "image/png",
      fileSize: 2048,
      filename: "reference.png",
    });
    const presignJson: any = await presignRes.json();
    const key = presignJson.data.key as string;

    const bytes = await sharp({ create: { width: 16, height: 8, channels: 3, background: "red" } })
      .png()
      .toBuffer();
    const [receipt] = await getDb().select().from(mediaUploads).where(eq(mediaUploads.r2Key, key));
    r2Service.setObject(receipt!.stagingKey, bytes);
    const confirmRes = await post(app, "/marketing-tools/upload/confirm", {
      contentType: "image/png",
      fileSize: 2048,
      filename: "reference.png",
      key,
    });
    expect(confirmRes.status).toBe(200);
    r2Service.setHeadSize(key, bytes.length);

    // Uploads confirmed before the canonical-host cutover keep their legacy URL; both must work.
    for (const host of [
      "cdn.berryon.ai",
      "img.berryon.ai",
      "img.berryon.art",
      "media.berryon.ai",
      "media.berryon.art",
    ]) {
      const url = `https://${host}/${key}`;
      expect(getMarketingToolUploadKeyFromUrl(url, user.id)).toBe(key);
      await expect(
        validateMarketingToolImageUrl({ r2Service, url, userId: user.id }),
      ).resolves.toBeNull();
    }

    // The host allowlist must not relax the prefix (ownership) or confirmation checks.
    expect(
      getMarketingToolUploadKeyFromUrl(
        `https://cdn.berryon.ai/users/other/marketing-tools/uploads/a.png`,
        user.id,
      ),
    ).toBeNull();
    expect(getMarketingToolUploadKeyFromUrl(`https://cdn.evil.example/${key}`, user.id)).toBeNull();
    await expect(
      validateMarketingToolImageUrl({
        r2Service,
        url: `http://cdn.berryon.ai/${key}`,
        userId: user.id,
      }),
    ).resolves.toBe("Image URL must be a valid Berryon media resource");
  });

  it.each([
    ["true", true],
    ["false", false],
  ])("accepts local storage URLs only with self-host %s", (selfHost, accepted) => {
    vi.stubEnv("SELF_HOST_MODE", selfHost);
    vi.stubEnv("S3_PUBLIC_URL", "http://127.0.0.1:43117/media");
    const key = "users/owner/marketing-tools/uploads/a.png";
    const read = (url: string) => getMarketingToolUploadKeyFromUrl(url, "owner");
    expect(read(`http://127.0.0.1:43117/media/${key}`)).toBe(accepted ? key : null);
    expect(read(`http://127.0.0.1:9999/media/${key}`)).toBeNull();
    expect(
      read(`http://127.0.0.1:43117/media/users/other/marketing-tools/uploads/a.png`),
    ).toBeNull();
  });

  it("returns lightweight marketing status without request payload or queue metadata", async () => {
    const user = await createSignedInUser();
    const { app } = createTestApp();
    const taskId = await createQueuedMarketingTask(user.id);

    const res = await post(app, "/marketing-tools/status", {
      taskIds: [taskId],
    });

    expect(res.status).toBe(200);
    const json: any = await res.json();
    expect(json.success).toBe(true);
    expect(json.data.tasks).toHaveLength(1);
    expect(json.data.tasks[0]).toMatchObject({
      id: taskId,
      source: "marketing_tool",
      status: "queued",
      queuePosition: null,
      etaSeconds: null,
    });
    expect(json.data.tasks[0]).not.toHaveProperty("requestPayload");
  });
});
