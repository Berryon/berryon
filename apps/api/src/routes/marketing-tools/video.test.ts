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
}));

vi.mock("../../lib/mock-session", () => ({
  getSessionOrMock: mocks.session,
}));
vi.mock("./task-response", () => ({
  validateMarketingToolUrls: mocks.validateUrls,
}));
vi.mock("../ai-images/helpers", () => ({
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

  it("rejects drained Cloud accounts with 402 before calling reviewPrivateAvatar", async () => {
    const res = await app.request("/private-avatar", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(validBody),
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
      body: JSON.stringify(validBody),
    });

    expect(res.status).toBe(201);
    expect(mocks.reviewAvatar).toHaveBeenCalledOnce();
    expect(mocks.submitTask).toHaveBeenCalledOnce();
  });
});
