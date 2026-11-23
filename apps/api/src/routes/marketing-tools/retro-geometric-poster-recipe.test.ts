import { Hono } from "hono";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { servicesMiddleware } from "../../middleware/services";
import { createMockServices } from "../../test/mocks";
import marketingToolsRoute from ".";
import { retroGeometricPosterPrompt } from "./retro-geometric-poster-recipe";

const { submitGenerationTask, assertMediaResourceAccess } = vi.hoisted(() => ({
  submitGenerationTask: vi.fn(),
  assertMediaResourceAccess: vi.fn(),
}));
vi.mock("../../db", () => ({ db: {} }));
vi.mock("../../lib/mock-session", async (original) => ({
  ...(await original<typeof import("../../lib/mock-session")>()),
  getSessionOrMock: vi.fn(async () => ({ user: { id: "poster-owner" } })),
}));
vi.mock("../../lib/media-resource-access", async (original) => ({
  ...(await original<typeof import("../../lib/media-resource-access")>()),
  assertMediaResourceAccess,
}));
vi.mock("../../lib/generation-task-service", async (original) => ({
  ...(await original<typeof import("../../lib/generation-task-service")>()),
  submitGenerationTask,
}));
vi.mock("../ai-images/helpers", async (original) => ({
  ...(await original<typeof import("../ai-images/helpers")>()),
  checkAIRateLimit: vi.fn(() => undefined),
}));

const key = "users/poster-owner/marketing-tools/uploads/landscape.jpg";
const photo = `https://${process.env.R2_CDN_DOMAIN || "img.berryon.ai"}/${key}`;

function generate(options: Record<string, unknown>) {
  const { r2Service, aiService } = createMockServices();
  r2Service.setHeadSize(key, 4000);
  const app = new Hono();
  app.use("*", servicesMiddleware({ r2Service, aiService }));
  app.route("/marketing-tools", marketingToolsRoute);
  return app.request("/marketing-tools/generate", {
    method: "POST",
    headers: { "Content-Type": "application/json", "Idempotency-Key": "poster-submission" },
    body: JSON.stringify({ toolSlug: "retro-geometric-poster-maker", ...options }),
  });
}

describe("retro geometric poster submission", () => {
  beforeEach(() => {
    submitGenerationTask.mockReset().mockResolvedValue({ id: "poster-task", status: "queued" });
    assertMediaResourceAccess.mockReset().mockResolvedValue(undefined);
  });

  it("creates one fixed-format poster using the confirmed source, shared recipe and submission key", async () => {
    const response = await generate({
      referenceImages: [photo],
      model: "nano-banana-2",
      aspectRatio: "16:9",
      quality: "high",
      imageSize: "4K",
      width: 1536,
      height: 864,
      numberOfImages: 4,
      prompt: "override with another effect",
    });
    expect(response.status).toBe(201);
    expect(assertMediaResourceAccess).toHaveBeenCalledWith("poster-owner", [photo]);
    expect(submitGenerationTask).toHaveBeenCalledWith(
      expect.objectContaining({
        type: "image_generate",
        source: "marketing_tool",
        userId: "poster-owner",
        metadata: {
          imageComposition: "retro_geometric_poster",
          marketingTool: {
            toolSlug: "retro-geometric-poster-maker",
            promptSlug: "retro-geometric-poster",
          },
        },
        request: expect.objectContaining({
          prompt: retroGeometricPosterPrompt,
          referenceImages: [photo],
          model: "gpt-image-2.5-flare",
          aspectRatio: "3:4",
          quality: "medium",
          imageSize: "1K",
          width: 960,
          height: 1280,
          numberOfImages: 1,
        }),
      }),
      { idempotencyKey: "poster-submission" },
    );
  });

  it.each([
    {},
    { referenceImages: [photo, photo] },
    { referenceImages: [photo.replace("poster-owner", "other-owner")] },
    { referenceImages: [photo], promptSlug: "other-style" },
  ])("rejects invalid source or style options before submission %j", async (options) => {
    expect((await generate(options)).status).toBe(400);
    expect(submitGenerationTask).not.toHaveBeenCalled();
  });

  it("rejects an unconfirmed source before submitting", async () => {
    assertMediaResourceAccess.mockRejectedValueOnce(new Error("Not confirmed"));
    expect((await generate({ referenceImages: [photo] })).status).toBe(400);
    expect(submitGenerationTask).not.toHaveBeenCalled();
  });
});
