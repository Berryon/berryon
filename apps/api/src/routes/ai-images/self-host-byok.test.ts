import { eq } from "drizzle-orm";
import { Hono } from "hono";
import sharp from "sharp";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { db } from "../../db";
import { aiImages, generationTasks } from "../../db/schema";
import { userByokKeys } from "../../db/schema-byok";
import { env } from "../../env";
import { updateByokSettingsForUser } from "../../lib/byok-store";
import { retryGenerationTasks } from "../../lib/generation-task-service";
import * as byok from "../../lib/media-byok-context";
import * as r2 from "../../lib/r2";
import { getDefaultAIService, servicesMiddleware } from "../../middleware/services";
import { createTestProject, createTestUser } from "../../test/setup";
import decompose from "./decompose";
import editVideo from "./edit-video";
import expand from "./expand";
import generate from "./generate";
import inpaint from "./inpaint";
import mockup from "./mockup-surface";
import remove from "./remove-background";
import upscale from "./upscale";
import video from "./video";

const session = vi.hoisted(() => vi.fn());
vi.mock("../../lib/mock-session", () => ({
  getSessionOrMock: session,
  isMockSessionEnabled: () => false,
}));
const app = new Hono()
  .use("*", servicesMiddleware())
  .route("/mockup", mockup)
  .route("/generate", generate)
  .route("/video", video)
  .route("/decompose", decompose)
  .route("/edit-video", editVideo)
  .route("/inpaint", inpaint)
  .route("/remove-background", remove)
  .route("/expand", expand)
  .route("/upscale", upscale);

const origin = "http://localhost:8080/media";
const imageData = `${origin}/projects/p/images/source.png`;
const videoUrl = `${origin}/projects/p/videos/source.mp4`;
let userId: string;
let projectId: string;
const saved = { FAL_KEY: env.FAL_KEY, APIMART_API_KEY: env.APIMART_API_KEY };
beforeEach(async () => {
  vi.stubEnv("SELF_HOST_MODE", "true");
  vi.stubEnv("S3_PUBLIC_URL", origin);
  vi.stubEnv("FAL_KEY", "");
  vi.stubEnv("APIMART_API_KEY", "");
  Object.assign(env, { FAL_KEY: undefined, APIMART_API_KEY: undefined });
  const owner = await createTestUser();
  session.mockResolvedValue({ user: owner });
  userId = owner.id;
  projectId = (await createTestProject(userId)).id;
  for (const r2Url of [imageData, videoUrl]) {
    await db.insert(aiImages).values({
      projectId,
      userId,
      prompt: "fixture",
      r2Key: r2Url.slice(origin.length + 1),
      r2Url,
      width: 512,
      height: 512,
      fileSize: 1234,
      status: "completed",
      mimeType: r2Url === imageData ? "image/png" : "video/mp4",
      mediaType: r2Url === imageData ? "image" : "video",
    });
  }
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  Object.assign(env, saved);
});
function submit(path: string, params: object) {
  return app.request(path, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ projectId, prompt: "A studio photograph", ...params }),
  });
}

it.each([
  ["APIMART_API_KEY", "apimart"],
  ["FAL_KEY", "fal"],
] as const)("queues both starter models with only %s", async (key, provider) => {
  vi.stubEnv(key, "instance-media-key");
  Object.assign(env, { [key]: "instance-media-key" });
  for (const [path, params] of [
    ["/generate", { model: "nano-banana-2", aspectRatio: "1:1", imageSize: "1K" }],
    ["/video", { model: "kling-v3-pro", aspectRatio: "16:9", duration: 5 }],
  ] as const) {
    const response = await submit(path, { ...params, approvedMicroUsd: 0 });
    expect(response.status, await response.text()).toBe(201);
  }
  const tasks = await db.select().from(generationTasks).where(eq(generationTasks.userId, userId));
  expect(tasks).toHaveLength(2);
  for (const task of tasks) {
    expect(task).toMatchObject({
      provider,
      executionEngine: "legacy_worker",
      status: "queued",
      reservedMicroUsd: 0,
    });
    expect(JSON.stringify(task)).not.toContain("instance-media-key");
  }
});

it.each([
  ["/generate", "fal", { model: "nano-banana-2", aspectRatio: "1:1" }],
  [
    "/generate",
    "fal",
    { model: "nano-banana-3", aspectRatio: "1:1", referenceImages: [imageData] },
  ],
  ["/generate", "apimart", { model: "seedream-4.5", aspectRatio: "1:1", imageSize: "2K" }],
  ["/generate", "apimart", { model: "nano-banana-2.1", aspectRatio: "1:1" }],
  ["/generate", "apimart", { model: "flux-3-image", aspectRatio: "1:1" }],
  [
    "/video",
    "fal",
    {
      model: "veo-3.1-fast-generate-preview",
      aspectRatio: "16:9",
      duration: 4,
      startImage: imageData,
      videoInputMode: "first-frame",
    },
  ],
  [
    "/video",
    "fal",
    {
      model: "happywan",
      aspectRatio: "16:9",
      duration: 5,
      resolution: "720p",
      videoInputMode: "reference",
      referenceImages: [imageData],
      referenceVideos: [videoUrl],
      referenceVideoSeconds: [5],
    },
  ],
  [
    "/edit-video",
    "fal",
    { videoUrl, inputWidth: 512, inputHeight: 512, inputDuration: 5, referenceImages: [imageData] },
  ],
  [
    "/video",
    "apimart",
    { model: "veo-3.1-fast-generate-preview", aspectRatio: "16:9", duration: 4 },
  ],
  ["/inpaint", "apimart", { imageData, maskData: imageData }],
  [
    "/expand",
    "fal",
    {
      imageData,
      sourceWidth: 512,
      sourceHeight: 512,
      targetWidth: 768,
      targetHeight: 512,
      offsetX: 0,
      offsetY: 0,
    },
  ],
  ["/upscale", "fal", { imageData }],
  ["/remove-background", "fal", { imageData }],
  ["/edit-video", "apimart", { videoUrl, inputWidth: 512, inputHeight: 512, inputDuration: 5 }],
  ["/decompose", "fal", { imageUrl: imageData, model: "bria-ad-delayer", textMode: "font" }],
] as const)("admits %s with only a personal %s key", async (path, provider, params) => {
  expect(getDefaultAIService().isConfigured()).toBe(false);
  await updateByokSettingsForUser(
    userId,
    provider === "fal" ? { falApiKey: "personal-fal" } : { apimartApiKey: "personal-apimart" },
  );
  const response = await submit(path, params);
  const body = await response.json();
  expect(response.status, JSON.stringify(body)).toBe(201);
  const [task] = await db.select().from(generationTasks);
  expect(task).toMatchObject({ provider, executionEngine: "legacy_worker", status: "queued" });
  expect(JSON.stringify(task)).not.toContain("personal-");
  if (path === "/decompose") {
    expect(task.requestPayload).toMatchObject({ payload: { textMode: "font" } });
    await db
      .update(generationTasks)
      .set({ status: "failed" })
      .where(eq(generationTasks.id, task.id));
    await retryGenerationTasks({ userId, taskIds: [task.id], aiService: getDefaultAIService() });
    const [retry] = await db
      .select()
      .from(generationTasks)
      .where(eq(generationTasks.status, "queued"));
    expect(retry).toMatchObject({
      provider: "fal",
      requestPayload: { payload: { textMode: "font" } },
    });
  }
});
it("names the provider a tool still needs", async () => {
  await updateByokSettingsForUser(userId, { apimartApiKey: "personal-apimart" });
  const res = await submit("/remove-background", { imageData });
  expect(res.status).toBe(422);
  expect(await res.json()).toMatchObject({
    error: { code: "MEDIA_KEY_REQUIRED", details: { provider: "fal" } },
  });
});
it("does not fall back to a configured server key on decrypt failure", async () => {
  vi.stubEnv("FAL_KEY", "server-key");
  await db
    .insert(userByokKeys)
    .values({ userId, provider: "fal", encryptedKey: "broken-ciphertext" });
  const res = await submit("/remove-background", { imageData });
  expect(res.status).toBe(503);
  expect(await res.json()).toMatchObject({
    error: {
      code: "MODEL_PROVIDER_UNAVAILABLE",
      message: expect.stringContaining("Could not decrypt"),
    },
  });
  expect(await db.select().from(generationTasks)).toHaveLength(0);
});

it("checks access before staging one image for both personal fal mockup calls", async () => {
  await updateByokSettingsForUser(userId, { falApiKey: "mockup-key" });
  const bytes = await sharp({ create: { width: 50, height: 40, channels: 3, background: "black" } })
    .png()
    .toBuffer();
  const read = vi.spyOn(r2, "readR2Bytes").mockResolvedValue(bytes);
  const upload = vi.fn().mockResolvedValue("https://fal.media/staged.png");
  const subscribe = vi.fn().mockResolvedValue({ data: {} });
  vi.spyOn(byok, "getFalClient").mockImplementation(() => {
    expect(byok.getActiveFalApiKey()).toBe("mockup-key");
    return { storage: { upload }, subscribe } as unknown as ReturnType<typeof byok.getFalClient>;
  });
  function request(imageUrl: string) {
    return app.request("/mockup", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ projectId, imageUrl }),
    });
  }
  expect((await request(`${imageData}-not-owned`)).status).toBe(403);
  expect(read).not.toHaveBeenCalled();
  expect(upload).not.toHaveBeenCalled();
  const response = await request(imageData);
  expect(await response.json()).toMatchObject({
    data: { width: 50, height: 40, mode: "client-fallback" },
  });
  expect(read).toHaveBeenCalledOnce();
  expect(upload).toHaveBeenCalledOnce();
  expect(subscribe.mock.calls.map(([, options]) => options.input.image_url)).toEqual([
    "https://fal.media/staged.png",
    "https://fal.media/staged.png",
  ]);
});
it("selects a personal fal key over a server-only APIMart key for a shared model", async () => {
  vi.stubEnv("APIMART_API_KEY", "server");
  await updateByokSettingsForUser(userId, { falApiKey: "personal-fal" });
  const res = await submit("/generate", { model: "nano-banana-2", aspectRatio: "1:1" });
  expect(await res.json()).toMatchObject({ data: { task: { provider: "fal" } } });
});

it.each([
  ["/inpaint", { imageData, maskData: imageData }, 422],
  ["/upscale", { imageData, engine: "nano-banana-3", targetResolution: "4K" }, 422],
  ["/video", { model: "minimax-h3", aspectRatio: "16:9", duration: 4 }, 400],
  [
    "/video",
    {
      model: "happywan",
      aspectRatio: "16:9",
      duration: 5,
      resolution: "720p",
      videoInputMode: "reference",
      referenceVideos: [`${origin}/projects/other/videos/private.mp4`],
      referenceVideoSeconds: [5],
    },
    403,
  ],
] as const)(
  "rejects unavailable or unauthorized %s before queueing with fal only",
  async (path, params, status) => {
    await updateByokSettingsForUser(userId, { falApiKey: "personal-fal" });
    const response = await submit(path, params);
    expect(response.status, await response.text()).toBe(status);
    expect(await db.select().from(generationTasks)).toHaveLength(0);
  },
);

it("selects a compatible provider before queuing a Seedream 4.5 text batch", async () => {
  const params = { model: "seedream-4.5", aspectRatio: "1:1", imageSize: "2K", numberOfImages: 2 };
  await updateByokSettingsForUser(userId, { apimartApiKey: "personal-apimart" });
  const rejected = await submit("/generate", params);
  expect(rejected.status, await rejected.text()).toBe(400);
  expect(await db.select().from(generationTasks)).toHaveLength(0);
  await updateByokSettingsForUser(userId, {
    apimartApiKey: "personal-apimart",
    falApiKey: "personal-fal",
  });
  const accepted = await submit("/generate", params);
  expect(accepted.status, await accepted.text()).toBe(201);
  expect(await db.select().from(generationTasks)).toMatchObject([
    { provider: "fal", reservedMicroUsd: 0 },
  ]);
});

it("asks for a media key before queuing anything", async () => {
  const response = await submit("/generate", { model: "nano-banana-2", aspectRatio: "1:1" });
  expect(response.status).toBe(422);
  expect(await response.json()).toMatchObject({ error: { code: "MEDIA_KEY_REQUIRED" } });
  expect(await db.select().from(generationTasks)).toHaveLength(0);
});

it("keeps the hosted provider error", async () => {
  vi.stubEnv("SELF_HOST_MODE", "false");
  const response = await submit("/generate", {
    model: "nano-banana-2",
    aspectRatio: "1:1",
    approvedMicroUsd: 1_000_000,
  });
  expect(await response.json()).not.toMatchObject({ error: { code: "MEDIA_KEY_REQUIRED" } });
});
