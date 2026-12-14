import { Hono } from "hono";
import sharp from "sharp";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as byok from "../../lib/media-byok-context";

const mocks = vi.hoisted(() => ({
  blocked: vi.fn(),
  byok: vi.fn(),
  falConfigured: vi.fn(),
  downloadFalFile: vi.fn(),
  subscribe: vi.fn(),
  session: vi.fn(),
  assertAccess: vi.fn(),
  mediaKey: vi.fn(),
  readR2Bytes: vi.fn(),
  readUprightSize: vi.fn(),
  resolveUpstream: vi.fn(),
  checkRateLimit: vi.fn(),
  verifyProjectAccess: vi.fn(),
}));

vi.mock("../../lib/agent-run-billing", () => ({
  isAgentRunBalanceBlocked: mocks.blocked,
}));
vi.mock("../../lib/byok-store", () => ({
  getByokOverridesForUser: mocks.byok,
}));
vi.mock("../../lib/fal-ai", () => ({
  isFalConfigured: mocks.falConfigured,
}));
vi.mock("../../lib/fal-ai-utils", () => ({
  downloadFalFile: mocks.downloadFalFile,
}));
vi.mock("../../lib/mock-session", () => ({
  getSessionOrMock: mocks.session,
}));
vi.mock("../../lib/media-resource-access", () => ({
  assertMediaResourceAccess: mocks.assertAccess,
  mediaResourceKey: mocks.mediaKey,
}));
vi.mock("../../lib/r2", () => ({
  readR2Bytes: mocks.readR2Bytes,
}));
vi.mock("../../lib/resolve-upstream-media-url", () => ({
  resolveUpstreamFalMediaUrl: mocks.resolveUpstream,
}));
vi.mock("../agent/pin-locator", () => ({
  readUprightImageSize: mocks.readUprightSize,
}));
vi.mock("./helpers", () => ({
  checkAIRateLimit: mocks.checkRateLimit,
  verifyProjectAccess: mocks.verifyProjectAccess,
}));

import mockupSurfaceRoute from "./mockup-surface";

describe("POST /api/ai-images/mockup-surface", () => {
  const app = new Hono().route("/", mockupSurfaceRoute);

  async function createTinyPng(): Promise<Buffer> {
    return sharp({
      create: {
        width: 2,
        height: 2,
        channels: 4,
        background: { r: 128, g: 128, b: 128, alpha: 1 },
      },
    })
      .png()
      .toBuffer();
  }

  function post(imageUrl: string) {
    return app.request("/", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ projectId: "proj-1", imageUrl }),
    });
  }

  beforeEach(async () => {
    vi.restoreAllMocks();
    vi.stubEnv("SELF_HOST_MODE", "false");
    const tinyPng = await createTinyPng();
    mocks.session
      .mockReset()
      .mockResolvedValue({ user: { id: "user-1" }, session: { id: "sess-1" } });
    mocks.checkRateLimit.mockReset().mockReturnValue(null);
    mocks.verifyProjectAccess.mockReset().mockResolvedValue({ error: null });
    mocks.assertAccess.mockReset().mockResolvedValue(undefined);
    mocks.mediaKey.mockReset().mockImplementation((url: string) => new URL(url).pathname.slice(1));
    mocks.readR2Bytes.mockReset().mockResolvedValue(tinyPng);
    mocks.readUprightSize.mockReset().mockResolvedValue({ width: 64, height: 48 });
    mocks.byok.mockReset().mockResolvedValue(undefined);
    mocks.falConfigured.mockReset().mockReturnValue(true);
    mocks.blocked.mockReset().mockResolvedValue(false);
    mocks.resolveUpstream.mockReset().mockResolvedValue("https://fal.media/resolved.png");
    mocks.subscribe
      .mockReset()
      .mockResolvedValue({ data: { image: { url: "https://fal.media/map.png" } } });
    mocks.downloadFalFile
      .mockReset()
      .mockImplementation(async () => new Response(new Uint8Array(tinyPng), { status: 200 }));
    vi.spyOn(byok, "getFalClient").mockImplementation(
      () => ({ subscribe: mocks.subscribe }) as unknown as ReturnType<typeof byok.getFalClient>,
    );
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("returns client-fallback without calling fal on drained cloud balance and does not cache the fallback", async () => {
    mocks.blocked.mockResolvedValueOnce(true).mockResolvedValueOnce(false);
    const targetUrl = "https://media.example.com/images/drained-case.png";

    const blockedResponse = await post(targetUrl);
    expect(blockedResponse.status).toBe(200);
    expect(await blockedResponse.json()).toEqual({
      success: true,
      data: {
        depthMapDataUrl: null,
        foregroundAlphaDataUrl: null,
        width: 64,
        height: 48,
        mode: "client-fallback",
      },
    });
    expect(mocks.blocked).toHaveBeenCalledWith("user-1");
    expect(mocks.resolveUpstream).not.toHaveBeenCalled();
    expect(mocks.subscribe).not.toHaveBeenCalled();

    const recoveredResponse = await post(targetUrl);
    expect(recoveredResponse.status).toBe(200);
    const recoveredJson = (await recoveredResponse.json()) as {
      data: { mode: string; depthMapDataUrl: string | null; foregroundAlphaDataUrl: string | null };
    };
    expect(recoveredJson.data.mode).toBe("ai-depth");
    expect(recoveredJson.data.depthMapDataUrl).toMatch(/^data:image\/png;base64,/);
    expect(recoveredJson.data.foregroundAlphaDataUrl).toMatch(/^data:image\/png;base64,/);
    expect(mocks.subscribe).toHaveBeenCalledTimes(2);
  });

  it("keeps cloud balance enforcement active even if a personal key override is injected", async () => {
    mocks.byok.mockResolvedValueOnce({ falApiKey: "fal-user-key" });
    mocks.blocked.mockResolvedValueOnce(true);

    const response = await post("https://media.example.com/images/cloud-byok-ignored.png");
    expect(response.status).toBe(200);
    const json = (await response.json()) as { data: { mode: string } };
    expect(json.data.mode).toBe("client-fallback");
    expect(mocks.blocked).toHaveBeenCalledWith("user-1");
    expect(mocks.subscribe).not.toHaveBeenCalled();
  });

  it("uses personal falApiKey and skips balance check in self-host mode", async () => {
    vi.stubEnv("SELF_HOST_MODE", "true");
    mocks.byok.mockResolvedValueOnce({ falApiKey: "fal-user-key" });
    mocks.blocked.mockResolvedValueOnce(true);
    mocks.subscribe.mockImplementation(async () => {
      expect(byok.getActiveFalApiKey()).toBe("fal-user-key");
      return { data: { image: { url: "https://fal.media/map.png" } } };
    });

    const response = await post("https://media.example.com/images/self-host-case.png");
    expect(response.status).toBe(200);
    const json = (await response.json()) as { data: { mode: string } };
    expect(json.data.mode).toBe("ai-depth");
    expect(mocks.blocked).not.toHaveBeenCalled();
    expect(mocks.subscribe).toHaveBeenCalledTimes(2);
  });
});
