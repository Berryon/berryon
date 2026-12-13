import { describe, expect, it, vi } from "vitest";
import { GenerationTaskSubmissionError } from "../../lib/generation-task-service-helpers";
import { createFlowAiRoute, type FlowAiRouteOptions } from "./flow-ai";

const upstreamImages = [
  "https://cdn.berryon.ai/assets/a.png",
  "https://cdn.berryon.ai/assets/b.png",
];
const request = { projectId: "project", instruction: "Compare the images" };

function setup() {
  const verifyAccess = vi
    .fn<NonNullable<FlowAiRouteOptions["verifyAccess"]>>()
    .mockResolvedValue({ error: null });
  const verifyMedia = vi
    .fn<NonNullable<FlowAiRouteOptions["verifyMedia"]>>()
    .mockResolvedValue(undefined);
  const resolveCredentials = vi.fn(async () => ({ openaiApiKey: "test-key" }));
  const generateText = vi.fn(async () => ({ text: "Comparison" }));
  const app = createFlowAiRoute({
    getSession: async () => ({
      user: { id: "user", name: "Test", email: "test@example.com" },
      session: {
        id: "session",
        userId: "user",
        token: "token",
        expiresAt: new Date(),
        createdAt: new Date(),
        updatedAt: new Date(),
        ipAddress: null,
        userAgent: null,
      },
    }),
    verifyAccess,
    verifyMedia,
    resolveCredentials,
    executor: { generateText, planGraph: vi.fn() },
  });
  const post = (images?: string[]) =>
    app.request("/text", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...request, upstreamImages: images }),
    });
  return { post, verifyAccess, verifyMedia, resolveCredentials, generateText };
}

describe("POST /text image access", () => {
  it("checks project access before media access", async () => {
    const { post, verifyAccess, verifyMedia, generateText } = setup();
    verifyAccess.mockResolvedValue({ error: new Response(null, { status: 403 }) });
    expect((await post(upstreamImages)).status).toBe(403);
    expect(verifyMedia).not.toHaveBeenCalled();
    expect(generateText).not.toHaveBeenCalled();
  });

  it.each([
    {
      error: new GenerationTaskSubmissionError(
        "Upload again",
        400,
        "GENERATION_INPUT_REUPLOAD_REQUIRED",
      ),
      status: 400,
      message: "Upload again",
      code: "GENERATION_INPUT_REUPLOAD_REQUIRED",
    },
    {
      error: new Error("Private lookup failure"),
      status: 403,
      message: "Media resource is not accessible",
      code: "FORBIDDEN",
    },
  ])(
    "returns $status before reading credentials or invoking the model",
    async ({ error, status, message, code }) => {
      const { post, verifyMedia, resolveCredentials, generateText } = setup();
      verifyMedia.mockRejectedValue(error);
      const response = await post(upstreamImages);
      expect(response.status).toBe(status);
      expect(await response.json()).toEqual({ success: false, error: { message, code } });
      expect(verifyMedia).toHaveBeenCalledWith("user", upstreamImages);
      expect(resolveCredentials).not.toHaveBeenCalled();
      expect(generateText).not.toHaveBeenCalled();
    },
  );

  it("passes the authorized references through in order", async () => {
    const { post, verifyMedia, resolveCredentials, generateText } = setup();
    const response = await post(upstreamImages);
    expect(response.status).toBe(200);
    expect(verifyMedia).toHaveBeenCalledWith("user", upstreamImages);
    expect(verifyMedia).toHaveBeenCalledBefore(resolveCredentials);
    expect(generateText).toHaveBeenCalledWith(
      { ...request, upstreamImages, upstreamTexts: [], mode: "generate" },
      { openaiApiKey: "test-key" },
    );
  });

  it("skips media access for text-only requests", async () => {
    const { post, verifyMedia, generateText } = setup();
    expect((await post()).status).toBe(200);
    expect(verifyMedia).not.toHaveBeenCalled();
    expect(generateText).toHaveBeenCalledOnce();
  });
});
