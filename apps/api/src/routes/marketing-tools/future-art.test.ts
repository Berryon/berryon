import { Hono } from "hono";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { servicesMiddleware } from "../../middleware/services";
import { createMockServices } from "../../test/mocks";

const { submitGenerationTask, assertMediaResourceAccess } = vi.hoisted(() => ({
  submitGenerationTask: vi.fn(),
  assertMediaResourceAccess: vi.fn(),
}));

vi.mock("../../db", () => ({ db: {} }));
vi.mock("../../lib/mock-session", () => ({
  getSessionOrMock: vi.fn(async () => ({ user: { id: "future-art-test-user" } })),
  isMockSessionEnabled: vi.fn(() => false),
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

import marketingToolsRoute from ".";
import { futureArtPrompt } from "./future-art-recipe";

const key = "users/future-art-test-user/marketing-tools/uploads/subject.png";
const photo = `https://${process.env.R2_CDN_DOMAIN || "img.berryon.ai"}/${key}`;
const legacyPhoto = `https://img.berryon.ai/${key}`;

function makeGenerateRequest() {
  const { aiService, r2Service } = createMockServices();
  r2Service.setHeadSize(key, 1024);
  const app = new Hono();
  app.use("*", servicesMiddleware({ aiService, r2Service }));
  app.route("/marketing-tools", marketingToolsRoute);
  return (input: Record<string, unknown>) =>
    app.request("/marketing-tools/generate", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Idempotency-Key": "future-art-pilot-submission",
      },
      body: JSON.stringify({
        toolSlug: "ai-future-art-generator",
        promptSlug: "future-art",
        ...input,
      }),
    });
}

describe("Future Art marketing generation", () => {
  beforeEach(() => {
    submitGenerationTask.mockReset().mockResolvedValue({ id: "future-art-task", status: "queued" });
    assertMediaResourceAccess.mockReset().mockResolvedValue(undefined);
  });

  it("applies the server design to text generation and forwards the idempotency key", async () => {
    const response = await makeGenerateRequest()({
      prompt: "A ceramic coffee cup",
      model: "nano-banana-2",
      width: 1280,
      height: 768,
      numberOfImages: 4,
    });
    expect(response.status).toBe(201);
    expect(submitGenerationTask).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: "future-art-test-user",
        source: "marketing_tool",
        metadata: {
          marketingTool: { toolSlug: "ai-future-art-generator", promptSlug: "future-art" },
        },
        request: expect.objectContaining({
          prompt: `${futureArtPrompt}\n\nUser refinements (preserve the effect): A ceramic coffee cup`,
          model: "gpt-image-2.5-flare",
          aspectRatio: "1:1",
          width: 1024,
          height: 1024,
          numberOfImages: 1,
        }),
      }),
      { idempotencyKey: "future-art-pilot-submission" },
    );
  });

  it.each([
    ["1:1", 1024, 1024],
    ["3:4", 960, 1280],
    ["16:9", 1536, 864],
  ])("preserves the chosen text framing %s", async (aspectRatio, width, height) => {
    const response = await makeGenerateRequest()({
      prompt: "A ceramic coffee cup",
      aspectRatio,
      width: 1280,
      height: 768,
    });
    expect(response.status).toBe(201);
    expect(submitGenerationTask.mock.calls[0]![0].request).toMatchObject({
      model: "gpt-image-2.5-flare",
      aspectRatio,
      width,
      height,
    });
  });

  it("accepts a photo confirmed on a legacy media host", async () => {
    const response = await makeGenerateRequest()({
      referenceImages: [legacyPhoto],
      aspectRatio: "16:9",
      width: 1536,
      height: 864,
    });
    expect(response.status).toBe(201);
    expect(assertMediaResourceAccess).toHaveBeenCalledWith("future-art-test-user", [legacyPhoto]);
  });

  it.each([{ prompt: undefined }, { prompt: "Keep the handle visible" }])(
    "accepts one owned input photo with the optional brief $prompt",
    async ({ prompt }) => {
      const response = await makeGenerateRequest()({
        prompt,
        referenceImages: [photo],
        aspectRatio: "16:9",
        width: 1536,
        height: 864,
      });
      expect(response.status).toBe(201);
      expect(assertMediaResourceAccess).toHaveBeenCalledWith("future-art-test-user", [photo]);
      const { request } = submitGenerationTask.mock.calls[0]![0];
      expect(request).toMatchObject({ aspectRatio: "auto", referenceImages: [photo] });
      expect(request.width).toBeUndefined();
      expect(request.height).toBeUndefined();
      expect(request.prompt).toBe(
        prompt
          ? `${futureArtPrompt}\n\nUser refinements (preserve the effect): ${prompt}`
          : futureArtPrompt,
      );
    },
  );

  it.each([
    {},
    { referenceImages: [photo, photo] },
    { referenceImages: [photo.replace("future-art-test-user", "another-user")] },
    { promptSlug: "another-style", prompt: "A vase" },
    { aspectRatio: "4:5", prompt: "A vase" },
    { aspectRatio: "auto", prompt: "A vase" },
  ])("rejects invalid inputs before submission %j", async (input) => {
    expect((await makeGenerateRequest()(input)).status).toBe(400);
    expect(submitGenerationTask).not.toHaveBeenCalled();
  });

  it("rejects an unconfirmed photo before submission", async () => {
    assertMediaResourceAccess.mockRejectedValueOnce(new Error("Upload unconfirmed"));
    expect((await makeGenerateRequest()({ referenceImages: [photo] })).status).toBe(400);
    expect(submitGenerationTask).not.toHaveBeenCalled();
  });
});
