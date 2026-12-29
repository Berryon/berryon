import { randomUUID } from "node:crypto";
import { Hono } from "hono";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { getDb } from "../../db";
import { balanceLedger, generationTasks } from "../../db/schema";
import { createTestUser } from "../../test/setup";
import marketingTools from "./index";

const mocks = vi.hoisted(() => ({
  review: vi.fn(),
  validate: vi.fn(),
  session: vi.fn(),
}));
vi.mock("../../lib/mock-session", () => ({ getSessionOrMock: mocks.session }));
vi.mock("../../lib/apimart-private-avatar", () => ({
  reviewPrivateAvatar: mocks.review,
  isApimartPrivateAvatarConfigured: () => true,
}));
vi.mock("./upload", () => ({
  marketingToolUploadRoute: new Hono(),
  validateMarketingToolUrls: mocks.validate,
  validateMarketingToolImageUrl: mocks.validate,
}));
vi.mock("../../lib/media-resource-access", async (original) => ({
  ...(await original<typeof import("../../lib/media-resource-access")>()),
  assertMediaResourceAccess: async () => {},
  readVerifiedImageDimensions: async () => ({ width: 1000, height: 1000 }),
}));
vi.mock("../../lib/generation-runtime-dispatch", () => ({
  dispatchGenerationTask: vi.fn(),
}));

const app = new Hono()
  .use("*", async (c, next) => {
    c.set("aiService", {
      isConfigured: () => true,
      canExecuteModel: () => true,
      canExecuteProvider: () => true,
    } as never);
    await next();
  })
  .route("/", marketingTools);
const imageUrl = "https://img.berryon.ai/users/user/marketing-tools/uploads/input.png";
const video = {
  prompt: "a portrait by a lake",
  toolSlug: "model-generator",
  duration: 4,
  resolution: "480p",
  aspectRatio: "9:16",
  model: "seedance-2.0",
};
const avatar = { ...video, consent: true, referenceImages: [imageUrl] };
const cases = [
  { path: "/generate", body: { toolSlug: "model-generator", prompt: "Snowy hills" } },
  { path: "/upscale", body: { toolSlug: "ai-image-upscaler", imageUrl } },
  { path: "/remove-background", body: { toolSlug: "ai-background-remover", imageUrl } },
  { path: "/layerize", body: { toolSlug: "image-layer-separator", imageUrl } },
  { path: "/video", body: video },
  { path: "/video/private-avatar", body: avatar },
];

function post(path: string, body: object, key: string = randomUUID()) {
  return app.request(path, {
    method: "POST",
    headers: { "content-type": "application/json", "idempotency-key": key },
    body: JSON.stringify(body),
  });
}
beforeEach(async () => {
  vi.stubEnv("SELF_HOST_MODE", "false");
  const account = await createTestUser({ balanceMicroUsd: 316800 });
  mocks.session.mockResolvedValue({ user: account });
  mocks.review
    .mockReset()
    .mockResolvedValue({ kind: "approved", assetUrls: ["asset://asset-abc"] });
  mocks.validate.mockReset().mockResolvedValue(null);
});
afterEach(() => vi.unstubAllEnvs());

it.each(cases)("blocks new paid $path without an approved price", async ({ path, body }) => {
  const response = await post(path, body);
  const value = await response.json();
  expect(value).toMatchObject({
    error: { code: "QUOTE_CHANGED", message: expect.stringMatching(/refresh/i) },
  });
  expect(response.status).toBe(409);
  expect(mocks.review).not.toHaveBeenCalled();
  expect(await getDb().select().from(generationTasks)).toHaveLength(0);
  expect(await getDb().select().from(balanceLedger)).toHaveLength(0);
});

it("recovers accepted private-avatar attempts before balance, quote and paid review", async () => {
  const path = "/video/private-avatar";
  const key = randomUUID();
  const first = await post(path, { ...avatar, approvedMicroUsd: 316800 }, key);
  const value = await first.json();
  const [stored] = await getDb().select().from(generationTasks);
  expect(value).toMatchObject({ success: true, data: { task: { reservedMicroUsd: 316800 } } });
  mocks.validate.mockResolvedValue("expired image");
  for (const approvedMicroUsd of [undefined, 1, 316800]) {
    const replay = await post(path, { ...avatar, approvedMicroUsd }, key);
    expect(await replay.json()).toMatchObject({ data: { task: { id: stored.id } } });
  }
  for (const changed of [
    { prompt: "a different scene" },
    { referenceImages: [imageUrl.replace("input", "other")] },
    { duration: 6 },
  ]) {
    const conflict = await post(path, { ...avatar, ...changed, approvedMicroUsd: 316800 }, key);
    expect(await conflict.json()).toMatchObject({ error: { code: "IDEMPOTENCY_KEY_REUSED" } });
  }
  const normal = await post("/video", { ...video, approvedMicroUsd: 316800 }, key);
  expect(await normal.json()).toMatchObject({ error: { code: "IDEMPOTENCY_KEY_REUSED" } });
  expect(mocks.validate).toHaveBeenCalledOnce();
  expect(mocks.review).toHaveBeenCalledOnce();
  expect(await getDb().select().from(generationTasks)).toHaveLength(1);
  expect(await getDb().select().from(balanceLedger)).toHaveLength(1);
});

it("returns an accepted ordinary task even if a replay omits the cap", async () => {
  const key = randomUUID();
  const first = await post("/video", { ...video, approvedMicroUsd: 316800 }, key);
  const value = await first.json();
  const [stored] = await getDb().select().from(generationTasks);
  expect(value).toMatchObject({ success: true });
  const replay = await post("/video", video, key);
  expect(await replay.json()).toMatchObject({ data: { task: { id: stored.id } } });
  const collision = await post("/video/private-avatar", avatar, key);
  expect(await collision.json()).toMatchObject({ error: { code: "IDEMPOTENCY_KEY_REUSED" } });
  expect(mocks.review).not.toHaveBeenCalled();
  expect(await getDb().select().from(balanceLedger)).toHaveLength(1);
});

it("does not require a balance approval for self-host marketing tasks", async () => {
  vi.stubEnv("SELF_HOST_MODE", "true");
  const response = await post("/video", video);
  expect(await response.json()).toMatchObject({ data: { task: { reservedMicroUsd: 0 } } });
  expect(await getDb().select().from(balanceLedger)).toHaveLength(0);
});
