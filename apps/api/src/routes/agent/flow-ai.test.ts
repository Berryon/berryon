import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "../../db";
import { balanceLedger } from "../../db/schema";
import { getBalanceMicroUsd } from "../../lib/balance-service";
import { GenerationTaskSubmissionError } from "../../lib/generation-task-service-helpers";
import { resetRateLimitStore } from "../../lib/rate-limit";
import { createTestUser } from "../../test/setup";
import { createFlowAiRoute, type FlowAiRouteOptions } from "./flow-ai";

const upstreamImages = [
  "https://cdn.berryon.ai/assets/a.png",
  "https://cdn.berryon.ai/assets/b.png",
];
const request = { projectId: "project", instruction: "Compare the images" };

beforeEach(() => {
  resetRateLimitStore();
  vi.stubEnv("SELF_HOST_MODE", "false");
});
afterEach(() => vi.unstubAllEnvs());

function setup(options: FlowAiRouteOptions = {}) {
  const verifyAccess = vi
    .fn<NonNullable<FlowAiRouteOptions["verifyAccess"]>>()
    .mockResolvedValue({ error: null });
  const verifyMedia = vi
    .fn<NonNullable<FlowAiRouteOptions["verifyMedia"]>>()
    .mockResolvedValue(undefined);
  const resolveCredentials = vi.fn(async () => ({ openaiApiKey: "test-key" }));
  const generateText = vi.fn(async () => ({ text: "Comparison" }));
  const planGraph = vi.fn(async () => ({ reply: "Done", operations: [] }));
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
    executor: { generateText, planGraph },
    planningEnabled: true,
    ...options,
  });
  const post = (images?: string[], approvedMicroUsd?: number) =>
    app.request("/text", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...request, upstreamImages: images, approvedMicroUsd }),
    });
  const plan = () =>
    app.request("/plan", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ projectId: "project", message: "Plan" }),
    });
  return { post, plan, verifyAccess, verifyMedia, resolveCredentials, generateText, planGraph };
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

describe("Flow AI usage", () => {
  const platform = async () => ({ openaiApiKey: "  " });

  it("checks the full text quote against the cap before execution and charges only the current price", async () => {
    const chargeFlowAi = vi.fn();
    const { post, generateText } = setup({
      resolveCredentials: platform,
      isBalanceBlocked: async () => false,
      chargeFlowAi,
    });
    const stale = await post(upstreamImages, 4799);
    expect(stale.status).toBe(409);
    expect(await stale.json()).toMatchObject({
      error: { code: "QUOTE_CHANGED", details: { microUsd: 4800 } },
    });
    expect(generateText).not.toHaveBeenCalled();
    expect(chargeFlowAi).not.toHaveBeenCalled();
    expect((await post(upstreamImages, 5000)).status).toBe(200);
    expect(generateText).toHaveBeenCalledWith(
      { ...request, upstreamImages, upstreamTexts: [], mode: "generate" },
      { openaiApiKey: "  " },
    );
    expect(chargeFlowAi).toHaveBeenCalledWith({
      userId: "user",
      projectId: "project",
      endpoint: "text",
      imageCount: 2,
      amountMicroUsd: 4800,
    });
  });

  it("keeps the planner off by default without disabling text", async () => {
    const { plan, post, planGraph, resolveCredentials } = setup({ planningEnabled: undefined });
    expect((await plan()).status).toBe(404);
    expect(resolveCredentials).not.toHaveBeenCalled();
    expect(planGraph).not.toHaveBeenCalled();
    expect((await post()).status).toBe(200);
  });

  it("requires enough balance for every reference before calling the model", async () => {
    await createTestUser({ id: "user", balanceMicroUsd: 4_799 });
    const { post, generateText } = setup({ resolveCredentials: platform });
    expect((await post(upstreamImages)).status).toBe(402);
    expect(generateText).not.toHaveBeenCalled();
    expect(await getBalanceMicroUsd("user")).toBe(4_799);
  });

  it("never overdraws the last text charge when concurrent requests pass preflight", async () => {
    await createTestUser({ id: "user", balanceMicroUsd: 2_400 });
    const { post } = setup({ resolveCredentials: platform, isBalanceBlocked: async () => false });
    const responses = await Promise.all([post(), post()]);
    expect(responses.map((response) => response.status).sort()).toEqual([200, 402]);
    expect(await getBalanceMicroUsd("user")).toBe(0);
    expect(await db.select().from(balanceLedger)).toHaveLength(1);
  });

  it("blocks both endpoints before model execution on a drained balance", async () => {
    const chargeFlowAi = vi.fn();
    const { post, plan, generateText, planGraph } = setup({
      resolveCredentials: platform,
      isBalanceBlocked: async () => true,
      chargeFlowAi,
    });
    for (const res of [await post(), await plan()]) {
      expect(res.status).toBe(402);
      expect(await res.json()).toMatchObject({ error: { code: "INSUFFICIENT_BALANCE" } });
    }
    expect(generateText).not.toHaveBeenCalled();
    expect(planGraph).not.toHaveBeenCalled();
    expect(chargeFlowAi).not.toHaveBeenCalled();
  });

  it("persists the base price, image surcharges and plan debit with project metadata", async () => {
    await createTestUser({ id: "user", balanceMicroUsd: 12_000 });
    const { post, plan } = setup({ resolveCredentials: platform });
    expect((await post()).status).toBe(200);
    expect((await post(upstreamImages)).status).toBe(200);
    expect((await plan()).status).toBe(200);
    expect(await getBalanceMicroUsd("user")).toBe(0);
    expect((await plan()).status).toBe(402);
    const entries = await db.select().from(balanceLedger);
    expect(entries).toHaveLength(3);
    expect(entries).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          type: "flow_ai",
          amountMicroUsd: -2400,
          metadata: { endpoint: "text", imageCount: 0, projectId: "project" },
        }),
        expect.objectContaining({
          type: "flow_ai",
          amountMicroUsd: -4800,
          metadata: { endpoint: "text", imageCount: 2, projectId: "project" },
        }),
        expect.objectContaining({
          type: "flow_ai",
          amountMicroUsd: -4800,
          metadata: { endpoint: "plan", projectId: "project" },
        }),
      ]),
    );
  });

  it("does not charge failed model calls", async () => {
    const chargeFlowAi = vi.fn();
    const { post, plan, generateText, planGraph } = setup({
      resolveCredentials: platform,
      isBalanceBlocked: async () => false,
      chargeFlowAi,
    });
    generateText.mockRejectedValueOnce(new Error("text unavailable"));
    planGraph.mockRejectedValueOnce(new Error("plan unavailable"));
    expect((await post()).status).toBe(500);
    expect((await plan()).status).toBe(500);
    expect(chargeFlowAi).not.toHaveBeenCalled();
  });

  it.each(["openaiApiKey", "deepseekApiKey", "anthropicApiKey", "self-host"])(
    "exempts %s from platform charges",
    async (key) => {
      if (key === "self-host") vi.stubEnv("SELF_HOST_MODE", "true");
      const isBalanceBlocked = vi.fn(async () => true);
      const chargeFlowAi = vi.fn();
      const { post, plan } = setup({
        resolveCredentials: async () => (key === "self-host" ? undefined : { [key]: "personal" }),
        isBalanceBlocked,
        chargeFlowAi,
      });
      expect((await post(undefined, 0)).status).toBe(200);
      expect((await plan()).status).toBe(200);
      expect(isBalanceBlocked).not.toHaveBeenCalled();
      expect(chargeFlowAi).not.toHaveBeenCalled();
    },
  );

  it("shares 30 calls per minute across both endpoints even with BYOK", async () => {
    const { post, plan, generateText, planGraph } = setup();
    for (let i = 0; i < 30; i++) expect((await (i % 2 ? plan() : post())).status).toBe(200);
    const rejected = await plan();
    expect(rejected.status).toBe(429);
    expect(rejected.headers.get("Retry-After")).toMatch(/^[1-9]\d*$/);
    expect(generateText).toHaveBeenCalledTimes(15);
    expect(planGraph).toHaveBeenCalledTimes(15);
  });
});
