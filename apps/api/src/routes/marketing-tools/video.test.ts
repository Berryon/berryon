import { Hono } from "hono";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { servicesMiddleware } from "../../middleware/services";
import { createMockServices } from "../../test/mocks";

const mocks = vi.hoisted(() => ({
  session: vi.fn(),
  validateUrls: vi.fn(),
  rateLimit: vi.fn(),
  selfHost: vi.fn(),
  getBalance: vi.fn(),
  avatarConfigured: vi.fn(),
  reviewAvatar: vi.fn(),
  submitTask: vi.fn(),
  replay: vi.fn(),
}));

vi.mock("../../lib/mock-session", () => ({
  getSessionOrMock: mocks.session,
}));
vi.mock("./task-response", () => ({
  validateMarketingToolUrls: mocks.validateUrls,
}));
vi.mock("../ai-images/helpers", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../ai-images/helpers")>()),
  checkAIRateLimit: mocks.rateLimit,
}));
vi.mock("../../lib/self-host-mode", () => ({
  isSelfHostMode: mocks.selfHost,
}));
vi.mock("../../lib/balance-service", () => ({
  getBalanceMicroUsd: mocks.getBalance,
}));
vi.mock("../../lib/apimart-private-avatar", () => ({
  isApimartPrivateAvatarConfigured: mocks.avatarConfigured,
  reviewPrivateAvatar: mocks.reviewAvatar,
}));
vi.mock("../../lib/generation-task-service", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../lib/generation-task-service")>()),
  submitGenerationTask: mocks.submitTask,
  replayPrivateAvatarTask: mocks.replay,
}));

import videoRoute from "./video";

describe("POST /api/marketing-tools/video/private-avatar", () => {
  const services = createMockServices();
  const app = new Hono()
    .use("*", servicesMiddleware({ aiService: services.aiService, r2Service: services.r2Service }))
    .route("/", videoRoute);

  const validBody = {
    prompt: "A joyful portrait clip",
    model: "seedance-2.0",
    duration: 4,
    resolution: "480p",
    aspectRatio: "9:16",
    referenceImages: ["https://img.berryon.ai/users/user-1/marketing-tools/uploads/a.png"],
    consent: true,
    toolSlug: "hotel-lobby-ai",
  };

  beforeEach(() => {
    vi.resetAllMocks();
    mocks.session.mockResolvedValue({ user: { id: "user-1" }, session: { id: "s-1" } });
    mocks.validateUrls.mockResolvedValue(null);
    mocks.rateLimit.mockReturnValue(null);
    mocks.selfHost.mockReturnValue(false);
    mocks.getBalance.mockResolvedValue(0);
    mocks.avatarConfigured.mockReturnValue(true);
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it("checks the cap before submitting photos for private-avatar review", async () => {
    const res = await app.request("/private-avatar", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ...validBody, approvedMicroUsd: 316799 }),
    });
    expect(res.status).toBe(409);
    expect(await res.json()).toMatchObject({
      error: { code: "QUOTE_CHANGED", details: { microUsd: 316800 } },
    });
    expect(mocks.reviewAvatar).not.toHaveBeenCalled();
    expect(mocks.submitTask).not.toHaveBeenCalled();
  });

  it("keeps the cap out of the video payload and still rejects unknown fields", async () => {
    const { consent: _consent, ...request } = validBody;
    const post = (extra: object) =>
      app.request("/", {
        method: "POST",
        headers: { "content-type": "application/json", "idempotency-key": "video-1" },
        body: JSON.stringify({ ...request, ...extra }),
      });
    expect((await post({ approvedMicroUsd: -1 })).status).toBe(400);
    expect((await post({ unknownField: true })).status).toBe(400);
    expect(mocks.submitTask).not.toHaveBeenCalled();
    mocks.submitTask.mockResolvedValue({ id: "task-1", status: "queued" });
    expect((await post({ approvedMicroUsd: 316800 })).status).toBe(201);
    const [submission, options] = mocks.submitTask.mock.calls[0];
    expect(submission.request).not.toHaveProperty("approvedMicroUsd");
    expect(options).toMatchObject({
      approvedMicroUsd: 316800,
      approvalIsCap: true,
      idempotencyKey: "video-1",
    });
  });

  it("rejects drained Cloud accounts with 402 before calling reviewPrivateAvatar", async () => {
    const res = await app.request("/private-avatar", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ...validBody, approvedMicroUsd: 316800 }),
    });

    expect(res.status).toBe(402);
    const body = (await res.json()) as {
      error: { code: string; details: { requiredMicroUsd: number; balanceMicroUsd: number } };
    };
    expect(body.error.code).toBe("INSUFFICIENT_BALANCE");
    expect(body.error.details.requiredMicroUsd).toBeGreaterThan(0);
    expect(body.error.details.balanceMicroUsd).toBe(0);
    expect(mocks.reviewAvatar).not.toHaveBeenCalled();
    expect(mocks.submitTask).not.toHaveBeenCalled();
  });

  it("proceeds to reviewPrivateAvatar when Cloud balance covers the quoted video", async () => {
    mocks.getBalance.mockResolvedValue(10_000_000);
    mocks.reviewAvatar.mockResolvedValue({
      kind: "approved",
      assetUrls: ["asset://private-avatar/approved-1"],
    });
    mocks.submitTask.mockResolvedValue({ id: "task-1", status: "queued" });

    const res = await app.request("/private-avatar", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ...validBody, approvedMicroUsd: 316800 }),
    });

    expect(res.status).toBe(201);
    expect(mocks.submitTask.mock.calls[0][1]).toMatchObject({
      approvedMicroUsd: 316800,
      approvalIsCap: true,
    });
    expect(mocks.reviewAvatar).toHaveBeenCalledOnce();
    expect(mocks.submitTask).toHaveBeenCalledOnce();
  });
});
