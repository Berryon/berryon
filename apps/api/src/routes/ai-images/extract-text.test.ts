import { extractImageTextResponseSchema, MAX_UPLOAD_SIZE } from "@repo/shared";
import sharp from "sharp";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { resolveLlmProvider } from "../../lib/agent-model/llm-provider";
import { getActiveFalApiKey, getFalClient } from "../../lib/media-byok-context";
import extractTextRoute from "./extract-text";

vi.hoisted(() => vi.resetModules());
const m = vi.hoisted(() => ({
  env: {} as Record<string, string>,
  session: vi.fn(),
  limit: vi.fn(),
  access: vi.fn(),
  read: vi.fn(),
  self: vi.fn(),
  blocked: vi.fn(),
  byok: vi.fn(),
  adapter: vi.fn(),
  createSession: vi.fn(),
  stream: vi.fn(),
  final: vi.fn(),
  subscribe: vi.fn(),
  upload: vi.fn(),
}));
vi.mock("../../env", () => ({ env: m.env }));
vi.mock("../../lib/mock-session", () => ({ getSessionOrMock: m.session }));
vi.mock("./helpers", () => ({ checkAIRateLimit: m.limit }));
vi.mock("../../lib/media-resource-access", () => ({
  assertMediaResourceAccess: m.access,
  mediaResourceKey: () => "images/test.jpg",
}));
vi.mock("../../lib/r2", () => ({ readR2Bytes: m.read }));
vi.mock("../../lib/agent-run-billing", () => ({ isAgentRunBalanceBlocked: m.blocked }));
vi.mock("../../lib/byok-store", () => ({ getByokOverridesForUser: m.byok }));
vi.mock("../../lib/self-host-mode", () => ({ isSelfHostMode: m.self }));
vi.mock("../../lib/agent-model/factory", () => ({ createAgentModelAdapter: m.adapter }));
vi.mock("../../lib/media-byok-context", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../lib/media-byok-context")>()),
  getFalClient: vi.fn(() => ({ subscribe: m.subscribe, storage: { upload: m.upload } })),
}));
vi.mock("../../lib/fal-ai", () => ({ isFalConfigured: () => Boolean(getActiveFalApiKey()) }));

const url = "https://example.com/images/test.jpg";
function request(body: unknown = { imageUrl: url }) {
  return extractTextRoute.request("/", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}
async function responseData() {
  const response = await request();
  expect(response.status).toBe(200);
  const body = (await response.json()) as { data: unknown };
  return extractImageTextResponseSchema.parse(body.data);
}
afterEach(() => vi.unstubAllEnvs());
function report(lines: unknown[]) {
  m.final.mockResolvedValue({
    toolCalls: [{ name: "report_extracted_text_lines", input: { lines } }],
  });
}

beforeEach(async () => {
  vi.resetAllMocks();
  for (const key of Object.keys(m.env)) delete m.env[key];
  vi.stubEnv("FAL_KEY", "");
  m.session.mockResolvedValue({ user: { id: "viewer" } });
  m.read.mockResolvedValue(
    await sharp({ create: { width: 1800, height: 100, channels: 3, background: "white" } })
      .png()
      .toBuffer(),
  );
  m.adapter.mockReturnValue({ createSession: m.createSession });
  m.createSession.mockReturnValue({ streamTurn: m.stream });
  m.stream.mockReturnValue({
    async *[Symbol.asyncIterator]() {
      yield { type: "text_delta", text: "" };
    },
    final: m.final,
  });
  report(["SALE"]);
});
it("rejects invalid requests, missing sessions, throttled users and inaccessible media before reading bytes", async () => {
  expect((await request({ imageUrl: "data:text/plain,hi" })).status).toBe(400);
  m.session.mockResolvedValueOnce(null);
  expect((await request()).status).toBe(401);
  m.limit.mockReturnValueOnce(new Response(null, { status: 429 }));
  expect((await request()).status).toBe(429);
  m.access.mockRejectedValueOnce(new Error("denied"));
  expect((await request()).status).toBe(403);
  expect(m.access).toHaveBeenCalledWith("viewer", [url]);
  expect(m.byok).not.toHaveBeenCalled();
  expect(m.read).not.toHaveBeenCalled();
});
it("returns manual entry without model or OCR credentials", async () => {
  const response = await request();
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ success: true, data: { source: "fallback", lines: [] } });
  expect(m.read).not.toHaveBeenCalled();
  expect(m.blocked).not.toHaveBeenCalled();
});
it("submits a bounded JPEG to the required vision tool and normalizes reading-order lines", async () => {
  Object.assign(m.env, {
    OPENAI_API_KEY: "openai",
    OPENAI_BASE_URL: "https://example.com/v1",
    OPENAI_MODEL: "vision",
  });
  report([
    " Hello ",
    "Hello",
    "",
    " ",
    "A".repeat(250),
    ...Array.from({ length: 30 }, (_, i) => String(i)),
  ]);
  const data = await responseData();
  expect(data).toEqual({
    source: "vision",
    lines: ["Hello", "A".repeat(200), ...Array.from({ length: 22 }, (_, i) => String(i))],
  });
  expect(m.read).toHaveBeenCalledWith("images/test.jpg", MAX_UPLOAD_SIZE);
  expect(m.adapter).toHaveBeenCalledWith(m.env, undefined);
  expect(resolveLlmProvider(m.env, undefined)).toMatchObject({
    vendor: "openai",
    protocol: "openai",
    source: "env",
    apiKey: "openai",
    baseURL: "https://example.com/v1",
    model: "vision",
  });
  const config = m.createSession.mock.calls[0][0];
  expect(config.requiredToolName).toBe("report_extracted_text_lines");
  const image = config.initialMessages[0].content.find(
    (block: { type: string }) => block.type === "image",
  );
  expect(image.url).toMatch(/^data:image\/jpeg;base64,/);
  expect(await sharp(Buffer.from(image.url.split(",")[1], "base64")).metadata()).toMatchObject({
    format: "jpeg",
    width: 1536,
  });
  expect(m.stream).toHaveBeenCalledWith({ signal: expect.any(AbortSignal) });
});
it.each([
  [
    { openaiApiKey: "client", openaiBaseUrl: "https://user.example", openaiModel: "custom" },
    {
      vendor: "openai",
      protocol: "openai",
      source: "byok",
      apiKey: "client",
      baseURL: "https://user.example",
      model: "custom",
    },
  ],
  [
    {
      anthropicApiKey: "client",
      anthropicBaseUrl: "https://user.example",
      anthropicModel: "custom",
    },
    {
      vendor: "anthropic",
      protocol: "anthropic",
      source: "byok",
      apiKey: "client",
      baseURL: "https://user.example",
      model: "custom",
    },
  ],
  [
    { deepseekApiKey: "client" },
    {
      vendor: "deepseek",
      protocol: "openai",
      source: "byok",
      apiKey: "client",
      baseURL: "https://api.deepseek.com",
      model: "deepseek-chat",
    },
  ],
])("prefers self-host user credentials over server credentials", async (byok, expected) => {
  m.self.mockReturnValue(true);
  m.env.DEEPSEEK_API_KEY = "server";
  m.byok.mockResolvedValue(byok);
  expect((await responseData()).source).toBe("vision");
  expect(m.byok).toHaveBeenCalledWith("viewer");
  expect(m.adapter).toHaveBeenCalledWith(m.env, byok);
  expect(resolveLlmProvider(m.env, byok)).toEqual(expected);
});
it("keeps a server key paired with the server endpoint when only a user endpoint is present", async () => {
  m.self.mockReturnValue(true);
  m.env.OPENAI_API_KEY = "server";
  m.env.OPENAI_BASE_URL = "https://server.example";
  const byok = { openaiBaseUrl: "https://user.example" };
  m.byok.mockResolvedValue(byok);
  await request();
  expect(m.adapter).toHaveBeenCalledWith(m.env, byok);
  expect(resolveLlmProvider(m.env, byok)).toEqual({
    vendor: "openai",
    protocol: "openai",
    source: "env",
    apiKey: "server",
    baseURL: "https://server.example",
    model: undefined,
  });
});
it("falls back to the user's scoped OCR client and normalizes Florence labels", async () => {
  m.self.mockReturnValue(true);
  m.byok.mockResolvedValue({ falApiKey: "user-fal", anthropicApiKey: "user-vision" });
  m.final.mockRejectedValue(new Error("vision unavailable"));
  m.subscribe.mockImplementation(async (endpoint, options) => {
    expect(getActiveFalApiKey()).toBe("user-fal");
    expect(endpoint).toBe("fal-ai/florence-2-large/ocr-with-region");
    expect(options).toEqual({ input: { image_url: url } });
    return {
      data: {
        results: {
          quad_boxes: [{ label: "</s> 标题 " }, { label: "标题" }, { label: "   " }],
        },
      },
    };
  });
  expect(await responseData()).toEqual({ source: "ocr", lines: ["标题"] });
  expect(getFalClient).toHaveBeenCalled();
  expect(m.subscribe).toHaveBeenCalledOnce();
});
it("stages a RustFS image with the scoped client before Florence OCR", async () => {
  vi.stubEnv("S3_PUBLIC_URL", "http://localhost:8080/media");
  m.self.mockReturnValue(true);
  m.byok.mockResolvedValue({ falApiKey: "personal-ocr" });
  m.upload.mockImplementation(async () => {
    expect(getActiveFalApiKey()).toBe("personal-ocr");
    return "https://fal.media/input.png";
  });
  m.subscribe.mockResolvedValueOnce({ data: { results: { quad_boxes: [{ label: "Title" }] } } });
  const response = await request({ imageUrl: "http://localhost:8080/media/assets/a.png" });
  expect(response.status).toBe(200);
  expect(m.upload).toHaveBeenCalledOnce();
  expect(m.subscribe).toHaveBeenCalledWith("fal-ai/florence-2-large/ocr-with-region", {
    input: { image_url: "https://fal.media/input.png" },
  });
});
it("uses server OCR directly and allows manual input on failure", async () => {
  m.env.FAL_KEY = "server";
  m.subscribe.mockRejectedValueOnce(new Error("OCR unavailable"));
  expect(await responseData()).toEqual({ source: "fallback", lines: [] });
  expect(m.subscribe).toHaveBeenCalledOnce();
  expect(m.read).not.toHaveBeenCalled();
  expect(m.adapter).not.toHaveBeenCalled();
});
it("distinguishes a valid empty transcription from a missing tool report", async () => {
  m.self.mockReturnValue(true);
  m.env.ANTHROPIC_API_KEY = "server";
  report([]);
  expect(await responseData()).toEqual({ source: "vision", lines: [] });
  m.final.mockResolvedValue({ toolCalls: [] });
  expect((await responseData()).source).toBe("fallback");
});

it("returns normalized regions alongside lines from the vision tool", async () => {
  Object.assign(m.env, {
    OPENAI_API_KEY: "openai",
    OPENAI_BASE_URL: "https://example.com/v1",
    OPENAI_MODEL: "vision",
  });
  m.final.mockResolvedValueOnce({
    toolCalls: [
      {
        name: "report_extracted_text_lines",
        input: {
          lines: ["SUMMER SALE", "50% OFF"],
          regions: [
            { text: "SUMMER SALE", bbox: { x: 0.1, y: 0.2, w: 0.5, h: 0.15 } },
            { text: "50% OFF", bbox: { x: 0.2, y: 0.45, w: 0.3, h: 0.1 } },
          ],
        },
      },
    ],
  });
  const data = await responseData();
  expect(data).toEqual({
    source: "vision",
    lines: ["SUMMER SALE", "50% OFF"],
    regions: [
      { text: "SUMMER SALE", bbox: { x: 0.1, y: 0.2, w: 0.5, h: 0.15 } },
      { text: "50% OFF", bbox: { x: 0.2, y: 0.45, w: 0.3, h: 0.1 } },
    ],
  });
});

it("extracts normalized regions from Florence-2 OCR quad_boxes using Sharp image dimensions", async () => {
  m.env.FAL_KEY = "server";
  m.read.mockResolvedValueOnce(
    await sharp({ create: { width: 1000, height: 500, channels: 3, background: "white" } })
      .png()
      .toBuffer(),
  );
  m.subscribe.mockResolvedValueOnce({
    data: {
      results: {
        quad_boxes: [
          {
            label: "</s>HEADLINE",
            quad_box: [
              [100, 50],
              [500, 50],
              [500, 150],
              [100, 150],
            ],
          },
          {
            label: "SUBHEAD",
            quad_box: [200, 250, 700, 250, 700, 350, 200, 350],
          },
        ],
      },
    },
  });

  const data = await responseData();
  expect(data).toEqual({
    source: "ocr",
    lines: ["HEADLINE", "SUBHEAD"],
    regions: [
      { text: "HEADLINE", bbox: { x: 0.1, y: 0.1, w: 0.4, h: 0.2 } },
      { text: "SUBHEAD", bbox: { x: 0.2, y: 0.5, w: 0.5, h: 0.2 } },
    ],
  });
});

it("keeps repeated text regions at distinct locations while still deduplicating identical lines and exact duplicates", async () => {
  Object.assign(m.env, {
    OPENAI_API_KEY: "openai",
    OPENAI_BASE_URL: "https://example.com/v1",
    OPENAI_MODEL: "vision",
  });
  m.final.mockResolvedValueOnce({
    toolCalls: [
      {
        name: "report_extracted_text_lines",
        input: {
          lines: ["SALE", "SALE"],
          regions: [
            { text: "SALE", bbox: { x: 0.1, y: 0.1, w: 0.2, h: 0.1 } },
            { text: "SALE", bbox: { x: 0.1, y: 0.1, w: 0.2, h: 0.1 } },
            { text: "SALE", bbox: { x: 0.6, y: 0.7, w: 0.2, h: 0.1 } },
          ],
        },
      },
    ],
  });
  const data = await responseData();
  expect(data).toEqual({
    source: "vision",
    lines: ["SALE"],
    regions: [
      { text: "SALE", bbox: { x: 0.1, y: 0.1, w: 0.2, h: 0.1 } },
      { text: "SALE", bbox: { x: 0.6, y: 0.7, w: 0.2, h: 0.1 } },
    ],
  });
});

it.each(["vision", "ocr", "both"])(
  "skips platform %s when the balance is drained",
  async (service) => {
    if (service !== "ocr") m.env.OPENAI_API_KEY = "server";
    if (service !== "vision") m.env.FAL_KEY = "server";
    m.blocked.mockResolvedValue(true);
    expect(await responseData()).toEqual({ lines: [], source: "fallback" });
    expect(m.blocked).toHaveBeenCalledWith("viewer");
    expect(m.read).not.toHaveBeenCalled();
    expect(m.adapter).not.toHaveBeenCalled();
    expect(m.subscribe).not.toHaveBeenCalled();
  },
);

it("never uses platform OCR after a personal vision failure on a drained account", async () => {
  m.env.FAL_KEY = "server";
  m.byok.mockResolvedValue({ openaiApiKey: "personal" });
  m.final.mockRejectedValue(new Error("unavailable"));
  m.blocked.mockResolvedValue(true);
  expect(await responseData()).toEqual({ lines: [], source: "fallback" });
  expect(m.adapter).toHaveBeenCalledOnce();
  expect(m.subscribe).not.toHaveBeenCalled();
});
