import { FLOW_SHOTS_MICRO_USD } from "@repo/shared";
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

const shotList = {
  cast: [{ name: "Lin", look: "green apron" }],
  shots: [{ scene: "A shop", motion: "", line: "", speaker: "", seconds: 4, cast: ["Lin"] }],
};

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
  const writeShots = vi.fn(async () => shotList);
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
    executor: { generateText, writeShots },
    ...options,
  });
  const post = (images?: string[], approvedMicroUsd?: number) =>
    app.request("/text", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...request, upstreamImages: images, approvedMicroUsd }),
    });
  const postScript = (body: Record<string, unknown> = {}) =>
    app.request("/shots", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ projectId: "project", script: "INT. SHOP", ...body }),
    });
  return {
    post,
    postScript,
    verifyAccess,
    verifyMedia,
    resolveCredentials,
    generateText,
    writeShots,
  };
}

describe("POST /shots", () => {
  it("charges one fixed price, only after the shot list exists", async () => {
    const chargeFlowAi = vi.fn(async () => undefined);
    const options = {
      resolveCredentials: async () => undefined,
      isBalanceBlocked: async () => false,
      chargeFlowAi,
    };
    const { postScript, writeShots } = setup(options);
    const response = await postScript({ approvedMicroUsd: FLOW_SHOTS_MICRO_USD });
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ data: shotList });
    expect(writeShots).toHaveBeenCalledWith(
      { projectId: "project", script: "INT. SHOP" },
      undefined,
    );
    expect(chargeFlowAi).toHaveBeenCalledWith({
      userId: "user",
      projectId: "project",
      endpoint: "shots",
      amountMicroUsd: FLOW_SHOTS_MICRO_USD,
    });

    chargeFlowAi.mockClear();
    writeShots.mockRejectedValue(new Error("truncated"));
    expect((await postScript()).status).toBe(500);
    expect(chargeFlowAi).not.toHaveBeenCalled();
  });

  it("stops before the model for a stranger, an empty script, an old price or no balance", async () => {
    const paid = { resolveCredentials: async () => undefined };
    const stranger = setup(paid);
    stranger.verifyAccess.mockResolvedValue({ error: new Response(null, { status: 403 }) });
    expect((await stranger.postScript()).status).toBe(403);
    const open = setup({ ...paid, isBalanceBlocked: async () => true });
    expect((await open.postScript({ script: "  " })).status).toBe(400);
    expect((await open.postScript({ script: "x".repeat(12_001) })).status).toBe(400);
    expect((await open.postScript({ approvedMicroUsd: 1 })).status).toBe(409);
    expect((await open.postScript()).status).toBe(402);
    expect(stranger.writeShots).not.toHaveBeenCalled();
    expect(open.writeShots).not.toHaveBeenCalled();
  });
});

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

  it("blocks text before model execution on a drained balance", async () => {
    const chargeFlowAi = vi.fn();
    const { post, generateText } = setup({
      resolveCredentials: platform,
      isBalanceBlocked: async () => true,
      chargeFlowAi,
    });
    const res = await post();
    expect(res.status).toBe(402);
    expect(await res.json()).toMatchObject({ error: { code: "INSUFFICIENT_BALANCE" } });
    expect(generateText).not.toHaveBeenCalled();
    expect(chargeFlowAi).not.toHaveBeenCalled();
  });

  it("persists the base price and image surcharges with project metadata", async () => {
    await createTestUser({ id: "user", balanceMicroUsd: 7_200 });
    const { post } = setup({ resolveCredentials: platform });
    expect((await post()).status).toBe(200);
    expect((await post(upstreamImages)).status).toBe(200);
    expect(await getBalanceMicroUsd("user")).toBe(0);
    expect((await post()).status).toBe(402);
    const entries = await db.select().from(balanceLedger);
    expect(entries).toHaveLength(2);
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
      ]),
    );
  });

  it("does not charge failed model calls", async () => {
    const chargeFlowAi = vi.fn();
    const { post, generateText } = setup({
      resolveCredentials: platform,
      isBalanceBlocked: async () => false,
      chargeFlowAi,
    });
    generateText.mockRejectedValueOnce(new Error("text unavailable"));
    expect((await post()).status).toBe(500);
    expect(chargeFlowAi).not.toHaveBeenCalled();
  });

  it.each(["openaiApiKey", "deepseekApiKey", "anthropicApiKey", "self-host"])(
    "exempts %s from platform charges",
    async (key) => {
      if (key === "self-host") vi.stubEnv("SELF_HOST_MODE", "true");
      const isBalanceBlocked = vi.fn(async () => true);
      const chargeFlowAi = vi.fn();
      const { post } = setup({
        resolveCredentials: async () => (key === "self-host" ? undefined : { [key]: "personal" }),
        isBalanceBlocked,
        chargeFlowAi,
      });
      expect((await post(undefined, 0)).status).toBe(200);
      expect(isBalanceBlocked).not.toHaveBeenCalled();
      expect(chargeFlowAi).not.toHaveBeenCalled();
    },
  );

  it("allows 30 calls per minute even with BYOK", async () => {
    const { post, generateText } = setup();
    for (let i = 0; i < 30; i++) expect((await post()).status).toBe(200);
    const rejected = await post();
    expect(rejected.status).toBe(429);
    expect(rejected.headers.get("Retry-After")).toMatch(/^[1-9]\d*$/);
    expect(generateText).toHaveBeenCalledTimes(30);
  });
});
