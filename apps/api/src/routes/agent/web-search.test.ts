import fc from "fast-check";
import sharp from "sharp";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { env } from "../../env";
import { isReferenceUrlAllowedForProject, isResourceKeyAllowedForProject } from "./prompt-messages";
import type { EmitActionContext, SSEStream } from "./tool-execution";
import { computeDeepSeekRegion, handleWebSearch, webSearchInputSchema } from "./web-search";

const mockRecordAgentRunUsage = vi.fn(async () => undefined);
const mockAssertMediaResourceAccess = vi.fn(async () => undefined);
const mockReadR2Bytes = vi.fn<() => Promise<Buffer>>();

vi.mock("../../db", () => ({ db: {} }));
vi.mock("../../lib/agent-run-usage", () => ({
  recordAgentRunUsage: (...args: unknown[]) => mockRecordAgentRunUsage(...(args as [])),
}));
vi.mock("../../lib/media-resource-access", () => ({
  assertMediaResourceAccess: (...args: unknown[]) => mockAssertMediaResourceAccess(...(args as [])),
  mediaResourceKey: (url: string) => {
    const parsed = new URL(url);
    return parsed.pathname.replace(/^\/+/, "");
  },
}));
vi.mock("../../lib/r2", () => ({
  readR2Bytes: (...args: unknown[]) => mockReadR2Bytes(...(args as [])),
}));

const HERO_URL = "https://cdn.berryon.ai/projects/proj-1/hero.jpg";
const OTHER_URL = "https://cdn.berryon.ai/projects/proj-1/other.png";

function makeContext(overrides: Partial<EmitActionContext> = {}): EmitActionContext {
  return {
    aiService: {} as EmitActionContext["aiService"],
    runId: "run-1",
    userId: "user-1",
    projectId: "proj-1",
    toolResultTexts: [],
    canvasContext: {
      shapes: [
        {
          id: "shape:hero",
          type: "image",
          x: 0,
          y: 0,
          w: 2400,
          h: 1200,
          props: { assetUrl: HERO_URL, mediaType: "image" },
        },
        {
          id: "shape:other",
          type: "image",
          x: 100,
          y: 100,
          w: 200,
          h: 200,
          props: { assetUrl: OTHER_URL, mediaType: "image" },
        },
      ],
      selectedShapeIds: [],
      viewportBounds: { x: 0, y: 0, w: 1920, h: 1080 },
    },
    referenceCatalog: [
      {
        id: "ref-hero",
        url: HERO_URL,
        label: "Hero",
        shapeId: "shape:hero",
        source: "canvas_shape",
        currentTurn: true,
      },
      {
        id: "ref-other",
        url: OTHER_URL,
        label: "Other",
        shapeId: "shape:other",
        source: "canvas_shape",
        currentTurn: true,
      },
    ],
    ...overrides,
  };
}

function makeStream(): SSEStream {
  return { writeSSE: vi.fn(async () => undefined) };
}

describe("webSearchInputSchema", () => {
  it("validates mode-specific required and forbidden fields", () => {
    expect(webSearchInputSchema.safeParse({ query: "bauhaus poster" }).success).toBe(true);
    expect(webSearchInputSchema.safeParse({ mode: "text" }).success).toBe(false);
    expect(webSearchInputSchema.safeParse({ mode: "text_to_image" }).success).toBe(false);
    expect(
      webSearchInputSchema.safeParse({
        mode: "text_to_image",
        query: "bauhaus",
        referenceId: "ref-hero",
      }).success,
    ).toBe(false);
    expect(
      webSearchInputSchema.safeParse({
        mode: "text_to_image",
        query: "bauhaus",
        timeRange: "week",
      }).success,
    ).toBe(false);
    expect(webSearchInputSchema.safeParse({ mode: "image_to_image" }).success).toBe(false);
    expect(
      webSearchInputSchema.safeParse({
        mode: "image_to_image",
        referenceId: "ref-hero",
        pinNumber: 1,
        region: { xMin: 0.1, yMin: 0.1, xMax: 0.5, yMax: 0.5 },
      }).success,
    ).toBe(false);
    expect(
      webSearchInputSchema.safeParse({
        mode: "image_to_image",
        referenceId: "ref-hero",
        region: { xMin: 0.6, yMin: 0.1, xMax: 0.4, yMax: 0.5 },
      }).success,
    ).toBe(false);
    expect(
      webSearchInputSchema.safeParse({
        mode: "image_to_image",
        referenceId: "ref-hero",
      }).success,
    ).toBe(true);
  });
});

describe("handleWebSearch", () => {
  let prevKey: string | undefined;
  let prevBaseUrl: string | undefined;

  beforeEach(() => {
    prevKey = env.DEEPSEEK_API_KEY;
    prevBaseUrl = env.DEEPSEEK_BASE_URL;
    env.DEEPSEEK_API_KEY = "test-search-key";
    env.DEEPSEEK_BASE_URL = undefined;
    mockRecordAgentRunUsage.mockClear();
    mockAssertMediaResourceAccess.mockClear();
    mockReadR2Bytes.mockReset();
  });

  afterEach(() => {
    env.DEEPSEEK_API_KEY = prevKey;
    env.DEEPSEEK_BASE_URL = prevBaseUrl;
    vi.unstubAllGlobals();
  });

  it("preserves text search payload and bills only non-empty results", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        Response.json({
          results: [
            {
              title: "Design Note",
              url: "https://example.com/note",
              summary: "Concise verified summary.",
            },
          ],
        }),
      )
      .mockResolvedValueOnce(Response.json({ results: [] }));
    vi.stubGlobal("fetch", fetchMock);

    const ctx = makeContext();
    const first = await handleWebSearch(
      { toolUseId: "tc-1", name: "web_search", input: { query: "swiss typography" } },
      makeStream(),
      ctx,
    );
    expect(JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body))).toEqual({
      query: "swiss typography",
      count: 5,
      need_content: false,
    });
    expect(first.status).toBe("success");
    expect(first.labelKey).toBe("canvas.agent.tools.webSearch");
    expect(first.webSearch).toEqual({
      sources: [{ title: "Design Note", url: "https://example.com/note" }],
      retrievedAt: expect.any(String),
    });
    expect(first.webSearch).not.toHaveProperty("mode");
    expect(mockRecordAgentRunUsage).toHaveBeenCalledTimes(1);

    const second = await handleWebSearch(
      { toolUseId: "tc-2", name: "web_search", input: { query: "empty topic" } },
      makeStream(),
      ctx,
    );
    expect(second.status).toBe("success");
    expect(second.webSearch?.sources).toEqual([]);
    expect(mockRecordAgentRunUsage).toHaveBeenCalledTimes(1);
  });

  it("supports text_to_image search and filters non-public URLs", async () => {
    const fetchMock = vi.fn<typeof fetch>(async () =>
      Response.json({
        results: [
          {
            title: "Red Poster",
            url: "https://example.com/poster",
            site_name: "Poster Archive",
            snippet: "Minimal Swiss grid poster.",
            image: {
              image_alt: "Red geometric poster on cream paper",
              url: "https://ephemeral.example/image/secret",
            },
          },
          {
            title: "Local Host",
            url: "http://127.0.0.1/private",
            snippet: "Should be filtered out.",
          },
        ],
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const ctx = makeContext();
    const result = await handleWebSearch(
      {
        toolUseId: "tc-img",
        name: "web_search",
        input: { mode: "text_to_image", query: "swiss grid poster" },
      },
      makeStream(),
      ctx,
    );
    expect(JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body))).toEqual({
      type: "text_to_image",
      query: "swiss grid poster",
      count: 5,
      need_content: false,
    });
    expect(result.status).toBe("success");
    expect(result.labelKey).toBe("canvas.agent.tools.webSearchImages");
    expect(result.webSearch).toEqual({
      mode: "text_to_image",
      sources: [
        {
          title: "Red Poster",
          url: "https://example.com/poster",
          siteName: "Poster Archive",
          imageAlt: "Red geometric poster on cream paper",
        },
      ],
      retrievedAt: expect.any(String),
    });
    expect(ctx.toolResultTexts[0]?.text).not.toContain("ephemeral.example");
    expect(ctx.toolResultTexts[0]?.text).not.toContain("127.0.0.1");
  });

  it("normalizes EXIF-oriented oversized images and sends base64 plus region", async () => {
    const sourceJpeg = await sharp({
      create: {
        width: 2400,
        height: 1200,
        channels: 3,
        background: { r: 220, g: 80, b: 60 },
      },
    })
      .withMetadata({ orientation: 6 })
      .jpeg()
      .toBuffer();
    mockReadR2Bytes.mockResolvedValueOnce(sourceJpeg);

    const fetchMock = vi.fn<typeof fetch>(async () =>
      Response.json({
        results: [
          {
            title: "Matching Chair",
            url: "https://example.com/chair",
            site_name: "Furniture DB",
            image: { image_alt: "Bentwood dining chair" },
          },
        ],
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const ctx = makeContext();
    const result = await handleWebSearch(
      {
        toolUseId: "tc-i2i",
        name: "web_search",
        input: {
          mode: "image_to_image",
          referenceId: "ref-hero",
          query: "dining chair",
          region: { xMin: 0.2, yMin: 0.1, xMax: 0.8, yMax: 0.9 },
        },
      },
      makeStream(),
      ctx,
    );

    expect(mockAssertMediaResourceAccess).toHaveBeenCalledWith("user-1", [HERO_URL]);
    const sentBody = JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body)) as {
      type: string;
      query: string;
      image: { base64: string; region: Record<string, number> };
    };
    expect(sentBody.type).toBe("image_to_image");
    expect(sentBody.query).toBe("dining chair");
    expect(sentBody.image.region).toEqual({ x_min: 0.2, y_min: 0.1, x_max: 0.8, y_max: 0.9 });
    const decoded = Buffer.from(sentBody.image.base64, "base64");
    const decodedMeta = await sharp(decoded).metadata();
    expect(decodedMeta.format).toBe("webp");
    expect(decodedMeta.width).toBe(1024);
    expect(decodedMeta.height).toBe(2048);
    expect(decodedMeta.orientation).toBeUndefined();
    expect(result.status).toBe("success");
    expect(result.labelKey).toBe("canvas.agent.tools.webSearchByImage");
    expect(result.webSearch?.mode).toBe("image_to_image");
  });

  it("derives pin area and point-pin regions and releases budget on pin mismatch", async () => {
    const smallPng = await sharp({
      create: {
        width: 200,
        height: 200,
        channels: 3,
        background: { r: 40, g: 120, b: 180 },
      },
    })
      .png()
      .toBuffer();
    mockReadR2Bytes.mockResolvedValue(smallPng);

    const fetchMock = vi.fn<typeof fetch>(async () =>
      Response.json({
        results: [{ title: "Match", url: "https://example.com/match", snippet: "Found it." }],
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const ctx = makeContext({
      imagePins: {
        carried: false,
        pins: [
          {
            id: "pin-1",
            number: 1,
            image: { url: HERO_URL, shapeId: "shape:hero" },
            x: 0.5,
            y: 0.5,
            area: { x1: 0.5, y1: 0.5, x2: 0.51, y2: 0.51 },
          },
          {
            id: "pin-2",
            number: 2,
            image: { url: HERO_URL, shapeId: "shape:hero" },
            x: 0.05,
            y: 0.95,
          },
        ],
      },
    });

    const mismatch = await handleWebSearch(
      {
        toolUseId: "tc-bad",
        name: "web_search",
        input: { mode: "image_to_image", referenceId: "ref-other", pinNumber: 1 },
      },
      makeStream(),
      ctx,
    );
    expect(mismatch.status).toBe("error");
    expect(mismatch.errorCode).toBe("WEB_SEARCH_PIN_MISMATCH");
    expect(ctx.webSearchBudget?.attempts).toBe(0);

    const areaRes = await handleWebSearch(
      {
        toolUseId: "tc-pin-1",
        name: "web_search",
        input: { mode: "image_to_image", pinNumber: 1 },
      },
      makeStream(),
      ctx,
    );
    expect(areaRes.status).toBe("success");
    const areaBody = JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body)) as {
      image: { region: { x_min: number; y_min: number; x_max: number; y_max: number } };
    };
    expect(areaBody.image.region.x_max - areaBody.image.region.x_min).toBeCloseTo(0.08, 3);
    expect(areaBody.image.region.y_max - areaBody.image.region.y_min).toBeCloseTo(0.08, 3);

    const pointRes = await handleWebSearch(
      {
        toolUseId: "tc-pin-2",
        name: "web_search",
        input: { mode: "image_to_image", pinNumber: 2 },
      },
      makeStream(),
      ctx,
    );
    expect(pointRes.status).toBe("success");
    const pointBody = JSON.parse(String(fetchMock.mock.calls[1]?.[1]?.body)) as {
      image: { region: { x_min: number; y_min: number; x_max: number; y_max: number } };
    };
    expect(pointBody.image.region).toEqual({ x_min: 0, y_min: 0.64, x_max: 0.36, y_max: 1 });

    const third = await handleWebSearch(
      {
        toolUseId: "tc-3",
        name: "web_search",
        input: { query: "extra search" },
      },
      makeStream(),
      ctx,
    );
    expect(third.status).toBe("error");
    expect(third.errorCode).toBe("MODEL_WEB_SEARCH_ALREADY_USED");
  });

  it("maps HTTP 400 Content Exists Risk to WEB_SEARCH_BLOCKED", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(JSON.stringify({ error: { message: "Content Exists Risk" } }), {
            status: 400,
          }),
      ),
    );

    const result = await handleWebSearch(
      { toolUseId: "tc-blocked", name: "web_search", input: { query: "flagged topic" } },
      makeStream(),
      makeContext(),
    );
    expect(result.status).toBe("error");
    expect(result.errorCode).toBe("WEB_SEARCH_BLOCKED");
  });

  it("blocks normalized cross-project resource keys and releases budget before reading bytes", async () => {
    const prevPublicUrl = process.env.S3_PUBLIC_URL;
    const prevForcePath = process.env.S3_FORCE_PATH_STYLE;
    const prevBucket = process.env.S3_BUCKET_NAME;
    process.env.S3_PUBLIC_URL = "https://s3.example.com";
    process.env.S3_FORCE_PATH_STYLE = "true";
    process.env.S3_BUCKET_NAME = "berryon-media";
    try {
      expect(isResourceKeyAllowedForProject("projects/proj-1/hero.jpg", "proj-1")).toBe(true);
      expect(isResourceKeyAllowedForProject("projects/proj-2/secret.jpg", "proj-1")).toBe(false);
      expect(isResourceKeyAllowedForProject("/projects/proj-2/secret.jpg", "proj-1")).toBe(false);
      expect(isResourceKeyAllowedForProject("projects/proj-1/../proj-2/secret.jpg", "proj-1")).toBe(
        false,
      );
      expect(
        isReferenceUrlAllowedForProject(
          "https://cdn.berryon.ai//projects/proj-2/secret.jpg",
          "proj-1",
        ),
      ).toBe(false);
      expect(
        isReferenceUrlAllowedForProject(
          "https://cdn.berryon.ai/projects%2fproj-2%2fsecret.jpg",
          "proj-1",
        ),
      ).toBe(false);
      expect(
        isReferenceUrlAllowedForProject(
          "https://cdn.berryon.ai/projects/proj-1/%2e%2e/proj-2/secret.jpg",
          "proj-1",
        ),
      ).toBe(false);
      expect(
        isReferenceUrlAllowedForProject(
          "https://s3.example.com/berryon-media/projects/proj-2/secret.jpg",
          "proj-1",
        ),
      ).toBe(false);
      expect(
        isReferenceUrlAllowedForProject(
          "https://s3.example.com/berryon-media/projects/proj-1/hero.jpg",
          "proj-1",
        ),
      ).toBe(true);
    } finally {
      if (prevPublicUrl === undefined) delete process.env.S3_PUBLIC_URL;
      else process.env.S3_PUBLIC_URL = prevPublicUrl;
      if (prevForcePath === undefined) delete process.env.S3_FORCE_PATH_STYLE;
      else process.env.S3_FORCE_PATH_STYLE = prevForcePath;
      if (prevBucket === undefined) delete process.env.S3_BUCKET_NAME;
      else process.env.S3_BUCKET_NAME = prevBucket;
    }

    const fetchMock = vi.fn<typeof fetch>();
    vi.stubGlobal("fetch", fetchMock);
    const foreignPinCtx = makeContext({
      imagePins: {
        carried: false,
        pins: [
          {
            id: "pin-foreign",
            number: 1,
            image: { url: "https://cdn.berryon.ai//projects/proj-2/secret.jpg" },
            x: 0.5,
            y: 0.5,
          },
        ],
      },
    });
    const denied = await handleWebSearch(
      {
        toolUseId: "tc-foreign",
        name: "web_search",
        input: { mode: "image_to_image", pinNumber: 1 },
      },
      makeStream(),
      foreignPinCtx,
    );
    expect(denied.status).toBe("error");
    expect(denied.errorCode).toBe("WEB_SEARCH_IMAGE_FORBIDDEN");
    expect(foreignPinCtx.webSearchBudget?.attempts).toBe(0);
    expect(mockReadR2Bytes).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("rounds expanded regions outward so minimum pixel span holds", () => {
    const exact2048 = computeDeepSeekRegion(
      { xMin: 0.5, yMin: 0.5, xMax: 0.501, yMax: 0.501 },
      2048,
      2048,
    );
    expect(exact2048).toBeDefined();
    expect(exact2048!.x_max - exact2048!.x_min).toBeGreaterThanOrEqual(0.008 - 1e-9);
    expect(exact2048!.y_max - exact2048!.y_min).toBeGreaterThanOrEqual(0.008 - 1e-9);
    expect((exact2048!.x_max - exact2048!.x_min) * 2048).toBeGreaterThanOrEqual(16);
    expect((exact2048!.y_max - exact2048!.y_min) * 2048).toBeGreaterThanOrEqual(16);

    fc.assert(
      fc.property(
        fc.integer({ min: 10, max: 2048 }),
        fc.integer({ min: 10, max: 2048 }),
        fc.double({ min: 0, max: 0.99, noNaN: true, noDefaultInfinity: true }),
        fc.double({ min: 0.0001, max: 1, noNaN: true, noDefaultInfinity: true }),
        fc.double({ min: 0, max: 0.99, noNaN: true, noDefaultInfinity: true }),
        fc.double({ min: 0.0001, max: 1, noNaN: true, noDefaultInfinity: true }),
        (width, height, xMin, dx, yMin, dy) => {
          const xMax = Math.min(1, xMin + dx);
          const yMax = Math.min(1, yMin + dy);
          const region = computeDeepSeekRegion({ xMin, yMin, xMax, yMax }, width, height);
          if (!region) return;
          expect(region.x_min).toBeGreaterThanOrEqual(0);
          expect(region.y_min).toBeGreaterThanOrEqual(0);
          expect(region.x_max).toBeLessThanOrEqual(1);
          expect(region.y_max).toBeLessThanOrEqual(1);
          expect(region.x_max).toBeGreaterThan(region.x_min);
          expect(region.y_max).toBeGreaterThan(region.y_min);
          expect((region.x_max - region.x_min) * width).toBeGreaterThanOrEqual(
            Math.min(width, 16) - 1e-6,
          );
          expect((region.y_max - region.y_min) * height).toBeGreaterThanOrEqual(
            Math.min(height, 16) - 1e-6,
          );
        },
      ),
    );
  });
});
