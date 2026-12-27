import fc from "fast-check";
import sharp from "sharp";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { env } from "../../env";
import { isReferenceUrlAllowedForProject, isResourceKeyAllowedForProject } from "./prompt-messages";
import type { EmitActionContext, SSEStream } from "./tool-execution";
import { handleWebSearch, searchCrop, webSearchInputSchema } from "./web-search";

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
    userMessage: "帮我以图搜图，找同款",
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
      count: 10,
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

  it("combines two searches in one review, preserves attribution, and keeps expiring URLs out of history", async () => {
    const thumb = "https://search-image.deepseeksvc.com/image/";
    const bytes = await Promise.all(
      ["blue", "red"].map((background) =>
        sharp({ create: { width: 150, height: 150, channels: 3, background } })
          .png()
          .toBuffer(),
      ),
    );
    const fetchMock = vi.fn<typeof fetch>(async (url, init) => {
      if (String(url).startsWith(thumb))
        return new Response(new Uint8Array(bytes[String(url).endsWith("blue") ? 0 : 1]), {
          headers: { "content-type": "image/png" },
        });
      const { query } = JSON.parse(String(init?.body));
      return Response.json({
        results: [
          {
            url: `https://example.com/${query}`,
            title: query,
            image: { thumbnail_url: thumb + query },
          },
        ],
      });
    });
    vi.stubGlobal("fetch", fetchMock);
    const notes = {
      label: "Warm",
      light: "Soft",
      composition: "Diagonal",
      palette: "Scarlet",
      material: "Paper",
    };
    const curateImages = vi.fn(async (_brief: string) => ({
      picks: [{ index: 2, direction: 1, ...notes }],
    }));
    const userMessage = "Show me a few clearly different poster directions";
    const ctx = makeContext({ curateImages, userMessage }),
      stream = makeStream();
    const result = await handleWebSearch(
      {
        toolUseId: "two",
        name: "web_search",
        input: { mode: "text_to_image", query: "blue", alternateQuery: "red" },
      },
      stream,
      ctx,
    );
    expect(curateImages).toHaveBeenCalledTimes(1);
    expect(JSON.parse(curateImages.mock.calls[0][0])).toEqual({
      language: "English",
      goal: "variety",
      queries: ["blue", "red"],
    });
    expect(JSON.parse(ctx.toolResultTexts[0].text).remainingSearchCalls).toBe(0);
    expect(result.webSearch?.cardLanguage).toBe("en");
    expect(result.webSearch?.cards).toEqual([{ id: expect.any(String), sourceIndex: 0, notes }]);
    expect(result.webSearch?.sources[0].url).toBe("https://example.com/red");
    expect(ctx.webSearchBudget?.attempts).toBe(2);
    expect(mockRecordAgentRunUsage).toHaveBeenCalledTimes(2);
    expect(JSON.stringify([result, ctx.toolResultTexts])).not.toContain(thumb);
    expect(stream.writeSSE).toHaveBeenCalledWith({
      event: "inspiration_previews",
      data: JSON.stringify([{ id: result.webSearch?.cards?.[0].id, url: `${thumb}red` }]),
    });
  });

  it.each([undefined, "match"] as const)(
    "preserves a single look with visualGoal %s and only spends one slot",
    async (visualGoal) => {
      const thumb = "https://search-image.deepseeksvc.com/image/";
      const fetchMock = vi.fn<typeof fetch>(async (url) => {
        if (String(url).startsWith(thumb)) {
          const bytes = await sharp({
            create: {
              width: 160,
              height: 160,
              channels: 3,
              background: String(url).endsWith("1") ? "blue" : "red",
            },
          })
            .png()
            .toBuffer();
          return new Response(new Uint8Array(bytes), { headers: { "content-type": "image/png" } });
        }
        return Response.json({
          results: [1, 2].map((i) => ({
            url: `https://example.org/${i}`,
            title: "Poster",
            image: { thumbnail_url: thumb + i },
          })),
        });
      });
      vi.stubGlobal("fetch", fetchMock);
      const ctx = makeContext({
        userMessage: "想再看几张这种风格",
        curateImages: async (brief) => {
          expect(JSON.parse(brief)).toEqual({
            goal: "match",
            language: "Chinese",
            queries: ["perfume poster"],
          });
          return {
            picks: [1, 2].map((index) => ({
              index,
              direction: 1,
              label: "香水",
              light: "逆光",
              composition: "居中",
              palette: "蓝",
              material: "玻璃",
            })),
          };
        },
      });
      const result = await handleWebSearch(
        {
          name: "web_search",
          toolUseId: "single",
          input: {
            mode: "text_to_image",
            query: "perfume poster",
            ...(visualGoal ? { visualGoal, alternateQuery: "ignore" } : {}),
          },
        },
        makeStream(),
        ctx,
      );
      expect(ctx.webSearchBudget?.attempts).toBe(1);
      expect(result.webSearch?.cards).toHaveLength(2);
      expect(result.webSearch?.cardLanguage).toBe("zh");
    },
  );

  it("keeps both directions in the sources when nothing is curated", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>(async (_url, init) => {
        const { query } = JSON.parse(String(init?.body));
        return Response.json({
          results: Array.from({ length: 10 }, (_, i) => ({
            title: `${query} ${i}`,
            url: `https://example.com/${query}/${i}`,
          })),
        });
      }),
    );
    const result = await handleWebSearch(
      {
        toolUseId: "both",
        name: "web_search",
        input: { mode: "text_to_image", query: "a", alternateQuery: "b" },
      },
      makeStream(),
      makeContext(),
    );
    expect(result.webSearch?.sources.map((source) => source.title)).toEqual([
      "a 0",
      "b 0",
      "a 1",
      "b 1",
      "a 2",
    ]);
  });

  it("reviews reverse image search results as matches", async () => {
    const image = await sharp({
      create: { width: 200, height: 200, channels: 3, background: "blue" },
    })
      .png()
      .toBuffer();
    mockReadR2Bytes.mockResolvedValueOnce(image);
    const fetchMock = vi.fn<typeof fetch>(async (url) =>
      String(url).startsWith("https://search-image.deepseeksvc.com/")
        ? new Response(new Uint8Array(image), { headers: { "content-type": "image/png" } })
        : Response.json({
            results: [
              {
                title: "Match",
                url: "https://example.com/match",
                image: { thumbnail_url: "https://search-image.deepseeksvc.com/image/a" },
              },
            ],
          }),
    );
    vi.stubGlobal("fetch", fetchMock);
    const curateImages = vi.fn(async (_brief: string) => ({ picks: [] }));
    const ctx = makeContext({ curateImages });
    const result = await handleWebSearch(
      {
        toolUseId: "reverse",
        name: "web_search",
        input: { mode: "image_to_image", referenceId: "ref-hero" },
      },
      makeStream(),
      ctx,
    );
    expect(JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body)).count).toBe(10);
    expect(JSON.parse(curateImages.mock.calls[0][0])).toMatchObject({
      goal: "match",
      queries: [],
    });
    expect(result.webSearch?.cards).toBeUndefined();
  });

  it("keeps sources if one direction fails and the vision model is unavailable", async () => {
    const bytes = await sharp({
      create: { width: 150, height: 150, channels: 3, background: "blue" },
    })
      .png()
      .toBuffer();
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce(new Response("", { status: 503 }))
        .mockResolvedValueOnce(
          Response.json({
            results: [
              {
                title: "Shape",
                url: "https://example.com/shape",
                image: { thumbnail_url: "https://search-image.deepseeksvc.com/image/a" },
              },
            ],
          }),
        )
        .mockResolvedValueOnce(
          new Response(new Uint8Array(bytes), { headers: { "content-type": "image/png" } }),
        ),
    );
    const curateImages = vi.fn().mockRejectedValue(new Error("model unavailable"));
    const ctx = makeContext({ curateImages });
    const result = await handleWebSearch(
      {
        toolUseId: "partial",
        name: "web_search",
        input: { mode: "text_to_image", query: "leaf", alternateQuery: "shape" },
      },
      makeStream(),
      ctx,
    );
    expect(result.status).toBe("success");
    expect(curateImages).toHaveBeenCalledOnce();
    expect(result.webSearch?.sources).toHaveLength(1);
    expect(result.webSearch?.cards).toBeUndefined();
    expect(mockRecordAgentRunUsage).toHaveBeenCalledOnce();
    expect(JSON.parse(ctx.toolResultTexts[0].text).partialSearch).toBe(true);
  });

  it("crops after EXIF orientation and before resizing, without forwarding the original", async () => {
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
    expect(sentBody.image.region).toBeUndefined();
    const decoded = Buffer.from(sentBody.image.base64, "base64");
    const decodedMeta = await sharp(decoded).metadata();
    expect(decodedMeta.format).toBe("webp");
    expect(decodedMeta.width).toBe(720);
    expect(decodedMeta.height).toBe(1920);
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
      userMessage: "帮我识别图钉里的椅子，找同款",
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
    const sentImage = (index: number) => {
      const { image } = JSON.parse(String(fetchMock.mock.calls[index]?.[1]?.body));
      expect(Object.keys(image)).toEqual(["base64"]);
      return sharp(Buffer.from(image.base64, "base64")).metadata();
    };
    expect(await sentImage(0)).toMatchObject({ width: 16, height: 16 });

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
    expect(await sentImage(1)).toMatchObject({ width: 72, height: 72 });
    expect(JSON.parse(ctx.toolResultTexts.at(-1)!.text).searchedRegion).toEqual({
      x_min: 0,
      y_min: expect.closeTo(0.64, 8),
      x_max: 0.36,
      y_max: 1,
    });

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

  it("keeps pixels outside a tiny private selection out of the provider request", async () => {
    const source = await sharp({
      create: { width: 100, height: 100, channels: 3, background: "red" },
    })
      .composite([
        {
          input: { create: { width: 2, height: 2, channels: 3, background: "blue" } },
          left: 48,
          top: 25,
        },
      ])
      .png()
      .toBuffer();
    mockReadR2Bytes.mockResolvedValueOnce(source);
    const search = vi.fn<typeof fetch>(async () => Response.json({ results: [] }));
    vi.stubGlobal("fetch", search);
    const result = await handleWebSearch(
      {
        toolUseId: "crop",
        name: "web_search",
        input: {
          mode: "image_to_image",
          referenceId: "ref-hero",
          region: { xMin: 0.48, yMin: 0.25, xMax: 0.5, yMax: 0.27 },
        },
      },
      makeStream(),
      makeContext(),
    );
    expect(result.status).toBe("success");
    const { image } = JSON.parse(String(search.mock.calls[0]?.[1]?.body));
    const stats = await sharp(Buffer.from(image.base64, "base64")).stats();
    expect(stats.channels[0].max).toBeLessThan(10);
    expect(stats.channels[2].min).toBeGreaterThan(240);
  });

  it("does not release an unselected canvas image, a whole pinned image, or an image on a routine edit", async () => {
    const search = vi.fn<typeof fetch>();
    vi.stubGlobal("fetch", search);
    for (const ctx of [
      makeContext({ referenceCatalog: [] }),
      makeContext({ userMessage: "把图里的椅子换成蓝色" }),
      makeContext({ currentEditRequest: "不要联网搜图，直接修改" }),
      makeContext({ userMessage: "Do not reverse image search this image" }),
      makeContext({
        imagePins: {
          carried: false,
          pins: [{ id: "pin", number: 1, image: { url: HERO_URL }, x: 0.5, y: 0.5 }],
        },
      }),
    ]) {
      const result = await handleWebSearch(
        {
          toolUseId: "scope",
          name: "web_search",
          input: {
            mode: "image_to_image",
            referenceId: ctx.referenceCatalog?.length ? "ref-hero" : "shape:hero",
          },
        },
        makeStream(),
        ctx,
      );
      expect(result.errorCode).toBe("WEB_SEARCH_IMAGE_SCOPE");
      expect(ctx.webSearchBudget?.attempts).toBe(0);
    }
    expect(mockReadR2Bytes).not.toHaveBeenCalled();
    expect(search).not.toHaveBeenCalled();
  });

  it("sends a selected full image when explicitly requested and bounds the longest edge", async () => {
    mockReadR2Bytes.mockResolvedValueOnce(
      await sharp({ create: { width: 2400, height: 1200, channels: 3, background: "blue" } })
        .png()
        .toBuffer(),
    );
    const search = vi.fn<typeof fetch>(async () => Response.json({ results: [] }));
    vi.stubGlobal("fetch", search);
    const ctx = makeContext({
      referenceCatalog: [],
      userMessage: "Reverse image search this photo",
    });
    ctx.canvasContext!.selectedShapeIds = ["shape:hero"];
    const result = await handleWebSearch(
      {
        toolUseId: "whole",
        name: "web_search",
        input: { mode: "image_to_image", referenceId: "shape:hero" },
      },
      makeStream(),
      ctx,
    );
    expect(result.status).toBe("success");
    const { image } = JSON.parse(String(search.mock.calls[0]?.[1]?.body));
    expect(await sharp(Buffer.from(image.base64, "base64")).metadata()).toMatchObject({
      width: 2048,
      height: 1024,
    });
  });

  it("rounds only to intersecting pixels without growing small selections", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 10, max: 8000 }),
        fc.integer({ min: 10, max: 8000 }),
        fc.double({ min: 0, max: 0.99, noNaN: true }),
        fc.double({ min: 0.0001, max: 1, noNaN: true }),
        (width, height, min, span) => {
          const max = Math.min(1, min + span);
          const crop = searchCrop({ xMin: min, yMin: min, xMax: max, yMax: max }, width, height);
          for (const [start, length, edge] of [
            [crop.left, crop.width, width],
            [crop.top, crop.height, height],
          ]) {
            expect(start).toBeGreaterThanOrEqual(0);
            expect(length).toBeGreaterThanOrEqual(1);
            expect(start + length).toBeLessThanOrEqual(edge);
            expect(min * edge - start).toBeGreaterThanOrEqual(-1e-9);
            expect(min * edge - start).toBeLessThan(1 + 1e-9);
            expect(start + length - max * edge).toBeGreaterThanOrEqual(-1e-9);
            expect(start + length - max * edge).toBeLessThan(1 + 1e-9);
          }
        },
      ),
    );
  });
});
