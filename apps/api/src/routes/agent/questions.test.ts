import { Hono } from "hono";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { servicesMiddleware } from "../../middleware/services";
import { createMockServices } from "../../test/mocks";

const mocks = vi.hoisted(() => ({
  session: vi.fn(),
  verifyAccess: vi.fn(),
  rateLimit: vi.fn(),
  blocked: vi.fn(),
  getQuestion: vi.fn(),
  continueQuestion: vi.fn(),
}));

vi.mock("../../lib/mock-session", () => ({
  getSessionOrMock: mocks.session,
}));
vi.mock("../ai-images/helpers", () => ({
  verifyProjectAccess: mocks.verifyAccess,
}));
vi.mock("../../lib/rate-limit", () => ({
  checkRateLimit: mocks.rateLimit,
}));
vi.mock("../../lib/agent-run-billing", () => ({
  isAgentRunBalanceBlocked: mocks.blocked,
}));
vi.mock("./agent-question-persistence", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./agent-question-persistence")>()),
  getAgentQuestion: mocks.getQuestion,
}));
vi.mock("./question-continuation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./question-continuation")>()),
  continueAgentQuestion: mocks.continueQuestion,
}));

import questionsRoute from "./questions";

describe("POST /api/agent/questions/continue", () => {
  const services = createMockServices();
  const app = new Hono()
    .use("*", servicesMiddleware({ aiService: services.aiService, r2Service: services.r2Service }))
    .route("/", questionsRoute);

  const validBody = {
    projectId: "11111111-1111-4111-8111-111111111111",
    runId: "22222222-2222-4222-8222-222222222222",
    questionId: "33333333-3333-4333-8333-333333333333",
  };

  const pendingContinuation = {
    needsContinuation: true,
    attempts: 0,
    runStatus: "running",
    assistantMessageId: "m-1",
    assistantSegments: [],
    assistantCreatedAt: new Date("2026-01-01T00:00:00Z"),
    question: { runId: validBody.runId },
  };

  beforeEach(() => {
    vi.resetAllMocks();
    mocks.session.mockResolvedValue({ user: { id: "user-1" }, session: { id: "s-1" } });
    mocks.verifyAccess.mockResolvedValue({ error: null });
    mocks.rateLimit.mockReturnValue({ limited: false, remaining: 29, resetMs: 60_000 });
    mocks.blocked.mockResolvedValue(false);
    mocks.getQuestion.mockResolvedValue(pendingContinuation);
    mocks.continueQuestion.mockResolvedValue({ claimed: true });
  });

  it("blocks /continue with 402 when Cloud balance was drained between answer and continue", async () => {
    mocks.blocked.mockResolvedValueOnce(true);

    const res = await app.request("/continue", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(validBody),
    });

    expect(res.status).toBe(402);
    expect(await res.json()).toMatchObject({ error: { code: "INSUFFICIENT_BALANCE" } });
    expect(mocks.continueQuestion).not.toHaveBeenCalled();
  });

  it("returns 429 with Retry-After when continuation rate limit is exceeded", async () => {
    mocks.rateLimit.mockReturnValueOnce({ limited: true, remaining: 0, resetMs: 4_200 });

    const res = await app.request("/continue", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(validBody),
    });

    expect(res.status).toBe(429);
    expect(res.headers.get("Retry-After")).toBe("5");
    expect(mocks.continueQuestion).not.toHaveBeenCalled();
  });
});
