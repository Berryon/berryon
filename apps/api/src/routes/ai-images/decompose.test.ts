import { Hono } from "hono";
import { beforeEach, describe, expect, it, vi } from "vitest";
import decomposeRoute from "./decompose";

const mocks = vi.hoisted(() => ({
  session: vi.fn(),
  limit: vi.fn(),
  submit: vi.fn(),
}));

vi.mock("../../lib/mock-session", () => ({ getSessionOrMock: mocks.session }));
vi.mock("./helpers", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./helpers")>()),
  checkAIRateLimit: mocks.limit,
  getGenerationIdempotencyKey: () => undefined,
}));
vi.mock("../../lib/generation-task-service", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../lib/generation-task-service")>()),
  submitGenerationTask: mocks.submit,
}));

const PROJECT_ID = "00000000-0000-4000-8000-000000000001";
const IMAGE_URL = "https://img.berryon.ai/projects/p/images/source.png";

function createTestApp() {
  const app = new Hono();
  app.use("*", async (c, next) => {
    c.set("aiService", {
      isConfigured: () => true,
      canExecuteModel: () => true,
    } as never);
    await next();
  });
  app.route("/", decomposeRoute);
  return app;
}

describe("POST /ai-images/decompose", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.session.mockResolvedValue({ user: { id: "user-1" } });
    mocks.limit.mockReturnValue(null);
    mocks.submit.mockResolvedValue({ id: "task-1", status: "queued" });
  });

  it("defaults model to nano-banana-3 and accepts mode and custom prompt", async () => {
    const app = createTestApp();
    const res = await app.request("/", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        projectId: PROJECT_ID,
        imageUrl: IMAGE_URL,
        mode: "quality",
        prompt: "Separate the bottle from the marble counter",
      }),
    });

    expect(res.status).toBe(201);
    expect(mocks.submit).toHaveBeenCalledWith(
      expect.objectContaining({
        type: "image_decompose",
        request: expect.objectContaining({
          model: "nano-banana-3",
          mode: "quality",
          prompt: "Separate the bottle from the marble counter",
        }),
      }),
      expect.any(Object),
    );
  });

  it("rejects textMode for nano-banana-3 and seedream-5-pro, and rejects mode for bria-ad-delayer", async () => {
    const app = createTestApp();

    const nb3WithTextMode = await app.request("/", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        projectId: PROJECT_ID,
        imageUrl: IMAGE_URL,
        textMode: "font",
      }),
    });
    expect(nb3WithTextMode.status).toBe(400);

    const seedreamWithTextMode = await app.request("/", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        projectId: PROJECT_ID,
        imageUrl: IMAGE_URL,
        model: "seedream-5-pro",
        textMode: "svg",
      }),
    });
    expect(seedreamWithTextMode.status).toBe(400);

    const briaWithMode = await app.request("/", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        projectId: PROJECT_ID,
        imageUrl: IMAGE_URL,
        model: "bria-ad-delayer",
        mode: "fast",
      }),
    });
    expect(briaWithMode.status).toBe(400);
    expect(mocks.submit).not.toHaveBeenCalled();
  });
});
