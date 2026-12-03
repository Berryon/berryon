import { Hono } from "hono";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { servicesMiddleware } from "../../middleware/services";
import { createMockServices } from "../../test/mocks";
import marketingToolsRoute from ".";
import { bigHeadPhotoPrompt } from "./big-head-photo-recipe";

const { submitGenerationTask, assertMediaResourceAccess } = vi.hoisted(() => ({
  submitGenerationTask: vi.fn(),
  assertMediaResourceAccess: vi.fn(),
}));
vi.mock("../../db", () => ({ db: {} }));
vi.mock("../../lib/mock-session", async (original) => ({
  ...(await original<typeof import("../../lib/mock-session")>()),
  getSessionOrMock: vi.fn(async () => ({ user: { id: "big-head-owner" } })),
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

function assertPrompt(prompt: string) {
  if (!prompt.startsWith(bigHeadPhotoPrompt)) {
    throw new Error("big head prompt must start with the normalized recipe");
  }
  if (!prompt.includes("User refinements (preserve the effect): override with another effect")) {
    throw new Error("big head refinements must be appended after the recipe");
  }
}

const key = "users/big-head-owner/marketing-tools/uploads/portrait.jpg";
// References confirmed before the canonical-host cutover still live on the legacy hosts.
const REFERENCE_HOSTS = ["cdn.berryon.ai", "img.berryon.ai"] as const;
const photo = `https://${REFERENCE_HOSTS[0]}/${key}`;
const photoOn = (host: string) => `https://${host}/${key}`;

function generate(options: Record<string, unknown>) {
  const { r2Service, aiService } = createMockServices();
  r2Service.setHeadSize(key, 4000);
  const app = new Hono();
  app.use("*", servicesMiddleware({ r2Service, aiService }));
  app.route("/marketing-tools", marketingToolsRoute);
  return app.request("/marketing-tools/generate", {
    method: "POST",
    headers: { "Content-Type": "application/json", "Idempotency-Key": "big-head-submission" },
    body: JSON.stringify({ toolSlug: "big-head-photo-maker", ...options }),
  });
}

describe("big head photo submission", () => {
  beforeEach(() => {
    submitGenerationTask.mockReset().mockResolvedValue({ id: "big-head-task", status: "queued" });
    assertMediaResourceAccess.mockReset().mockResolvedValue(undefined);
  });

  it.each(REFERENCE_HOSTS)(
    "keeps the source aspect ratio and the fixed reference recipe for %s references",
    async (host) => {
      const reference = photoOn(host);
      const response = await generate({
        referenceImages: [reference],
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
      expect(assertMediaResourceAccess).toHaveBeenCalledWith("big-head-owner", [reference]);
      const submitted = submitGenerationTask.mock.calls[0]?.[0] as {
        request: { prompt: string; width?: number; height?: number };
      };
      assertPrompt(submitted.request.prompt);
      if (submitted.request.width !== undefined || submitted.request.height !== undefined) {
        throw new Error("big head submissions must leave dimensions to the source photo");
      }
      expect(submitGenerationTask).toHaveBeenCalledWith(
        expect.objectContaining({
          type: "image_generate",
          source: "marketing_tool",
          userId: "big-head-owner",
          metadata: {
            marketingTool: {
              toolSlug: "big-head-photo-maker",
              promptSlug: "big-head-small-body",
            },
          },
          request: expect.objectContaining({
            referenceImages: [reference],
            model: "gpt-image-2.6-flare",
            aspectRatio: "auto",
            quality: "medium",
            imageSize: "1K",
            numberOfImages: 1,
          }),
        }),
        { idempotencyKey: "big-head-submission" },
      );
    },
  );

  it.each([
    {},
    { referenceImages: [photo, photo] },
    { referenceImages: [photo.replace("big-head-owner", "other-owner")] },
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
