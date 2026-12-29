import { Hono } from "hono";
import { beforeEach, describe, expect, it, vi } from "vitest";
import marketingTools from "./index";

const submit = vi.hoisted(() => vi.fn());
vi.mock("../../lib/generation-task-service", () => ({
  submitGenerationTask: submit,
  GenerationTaskSubmissionError: class extends Error {},
}));
vi.mock("../../lib/mock-session", () => ({
  getSessionOrMock: async () => ({ user: { id: "user" } }),
}));
vi.mock("./upload", () => ({
  marketingToolUploadRoute: new Hono(),
  validateMarketingToolUrls: async () => null,
  validateMarketingToolImageUrl: async () => null,
}));
vi.mock("./image-to-prompt", () => ({ default: new Hono() }));
vi.mock("./video", () => ({ default: new Hono() }));
vi.mock("../ai-images/helpers", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../ai-images/helpers")>()),
  checkAIRateLimit: () => null,
}));

const app = new Hono()
  .use("*", async (c, next) => {
    c.set("aiService", { isConfigured: () => true } as never);
    await next();
  })
  .route("/", marketingTools);
const imageUrl = "https://img.berryon.ai/users/user/marketing-tools/uploads/input.png";
const cases = [
  { path: "/generate", body: { toolSlug: "model-generator", prompt: "Snowy hills" } },
  { path: "/upscale", body: { toolSlug: "ai-image-upscaler", imageUrl } },
  { path: "/remove-background", body: { toolSlug: "ai-background-remover", imageUrl } },
  { path: "/layerize", body: { toolSlug: "image-layer-separator", imageUrl } },
];
beforeEach(() => {
  submit.mockReset().mockResolvedValue({ id: "task", status: "queued" });
});

it.each(cases.slice(0, 3))("$path hides unexpected errors from the browser", async (entry) => {
  submit.mockRejectedValueOnce(new Error("connect ECONNREFUSED db.internal:5432"));
  const response = await app.request(entry.path, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(entry.body),
  });
  expect(response.status).toBe(500);
  expect(await response.text()).not.toMatch(/ECONNREFUSED|db\.internal/);
});

describe.each(cases)("$path", ({ path, body }) => {
  const post = (approvedMicroUsd: number) =>
    app.request(path, {
      method: "POST",
      headers: { "content-type": "application/json", "idempotency-key": "key" },
      body: JSON.stringify({ ...body, approvedMicroUsd }),
    });

  it("forwards even a zero cap without making it part of the provider payload", async () => {
    expect((await post(0)).status).toBe(201);
    const [submission, options] = submit.mock.calls[0];
    expect(submission.request).not.toHaveProperty("approvedMicroUsd");
    expect(options).toMatchObject({
      approvedMicroUsd: 0,
      approvalIsCap: true,
      idempotencyKey: "key",
    });
  });

  it("rejects fractional caps before submitting", async () => {
    expect((await post(0.5)).status).toBe(400);
    expect(submit).not.toHaveBeenCalled();
  });
});
