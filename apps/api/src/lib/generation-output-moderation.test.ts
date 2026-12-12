import sharp from "sharp";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { env } from "../env";
import {
  isOutputModerationEnabled,
  moderateGeneratedImages,
  normalizeForModeration,
  OUTPUT_BLOCKED_ERROR_CODE,
  OUTPUT_BLOCKED_ERROR_MESSAGE,
  resolveOutputModerationFailure,
  shouldOutputFailClosed,
} from "./generation-output-moderation";

vi.mock("../env", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../env")>();
  return {
    ...actual,
    env: {
      ...actual.env,
      DEEPSEEK_API_KEY: undefined,
      DEEPSEEK_BASE_URL: undefined,
      DEEPSEEK_MODEL: "deepseek-flash",
      AGENT_V2_DEEPSEEK_PROTOCOL: "openai-chat-completions",
    },
  };
});

const originalEnv = { ...process.env };

function moderationBody(sexual: boolean) {
  return { results: [{ flagged: sexual, categories: { sexual }, category_scores: { sexual } }] };
}

async function image(width: number) {
  return await sharp({
    create: { width, height: width, channels: 3, background: { r: 120, g: 80, b: 40 } },
  })
    .jpeg()
    .toBuffer();
}

function stubModeration(verdicts: boolean[] | "error") {
  const bodies: string[] = [];
  let call = 0;
  vi.stubGlobal(
    "fetch",
    vi.fn(async (_url: string, init: RequestInit) => {
      const body = JSON.parse(String(init.body)) as {
        input: { type: string; image_url: { url: string } }[];
      };
      expect(body.input).toHaveLength(1);
      bodies.push(body.input[0]?.image_url.url ?? "");
      if (verdicts === "error") return new Response("boom", { status: 503 });
      const verdict = verdicts[Math.min(call, verdicts.length - 1)];
      call += 1;
      return new Response(JSON.stringify(moderationBody(verdict ?? false)));
    }),
  );
  return bodies;
}

beforeEach(() => {
  process.env = {
    ...originalEnv,
    APIMART_API_KEY: "test-key",
    GENERATION_PROMPT_MODERATION_IN_TEST: "1",
  };
  delete process.env.GENERATION_OUTPUT_MODERATION_FAIL_CLOSED;
});

afterEach(() => {
  process.env = { ...originalEnv };
  env.DEEPSEEK_API_KEY = undefined;
  vi.unstubAllGlobals();
});

describe("output moderation normalisation", () => {
  it("shrinks a large image to the moderation edge and re-encodes as JPEG", async () => {
    const normalized = await normalizeForModeration(await image(2048));
    const metadata = await sharp(normalized).metadata();
    expect(metadata.width).toBe(768);
    expect(metadata.format).toBe("jpeg");
    // The point of normalising: the payload stays small enough for a fast moderation call.
    expect(normalized.length).toBeLessThan(400 * 1024);
  });

  it("does not enlarge images that are already smaller", async () => {
    const metadata = await sharp(await normalizeForModeration(await image(256))).metadata();
    expect(metadata.width).toBe(256);
  });
});

describe("generated image moderation", () => {
  it("sends one normalised data URI per image", async () => {
    const bodies = stubModeration([false]);
    const result = await moderateGeneratedImages([
      { imageData: await image(1024) },
      { imageData: await image(512) },
    ]);
    expect(result).toEqual({ kind: "clear" });
    expect(bodies).toHaveLength(2);
    for (const body of bodies) expect(body.startsWith("data:image/jpeg;base64,")).toBe(true);
  });

  it("blocks when any image is flagged", async () => {
    stubModeration([false, true]);
    await expect(
      moderateGeneratedImages([{ imageData: await image(512) }, { imageData: await image(512) }]),
    ).resolves.toEqual({ kind: "blocked" });
  });

  it("blocks a score below the provider flag, which is where nude silhouettes land", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(
            JSON.stringify({
              results: [
                {
                  flagged: false,
                  categories: { sexual: false },
                  category_scores: { sexual: 0.5997 },
                },
              ],
            }),
          ),
      ),
    );
    await expect(moderateGeneratedImages([{ imageData: await image(512) }])).resolves.toEqual({
      kind: "blocked",
    });
  });

  it("treats undecodable bytes and transport errors as unavailable, not clean", async () => {
    stubModeration([false]);
    await expect(
      moderateGeneratedImages([{ imageData: Buffer.from("not an image") }]),
    ).resolves.toEqual({ kind: "unavailable", reason: "normalize_failed" });
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("boom", { status: 503 })),
    );
    await expect(moderateGeneratedImages([{ imageData: await image(256) }])).resolves.toEqual({
      kind: "unavailable",
      reason: "http_503",
    });
  });

  it("clears an empty result set without calling the endpoint", async () => {
    const bodies = stubModeration([false]);
    await expect(moderateGeneratedImages([])).resolves.toEqual({ kind: "clear" });
    expect(bodies).toHaveLength(0);
  });
});

describe("output moderation decision", () => {
  it("reports the failure that fails the task and refunds the user", async () => {
    stubModeration([true]);
    await expect(
      resolveOutputModerationFailure([{ imageData: await image(512) }]),
    ).resolves.toEqual({
      errorCode: OUTPUT_BLOCKED_ERROR_CODE,
      errorMessage: OUTPUT_BLOCKED_ERROR_MESSAGE,
    });
    expect(OUTPUT_BLOCKED_ERROR_CODE).toBe("GENERATION_OUTPUT_BLOCKED");
  });

  it("continues on an outage by default and refuses when fail-closed is set", async () => {
    stubModeration("error");
    const images = [{ imageData: await image(256) }];
    await expect(resolveOutputModerationFailure(images)).resolves.toBeNull();
    await expect(
      resolveOutputModerationFailure(images, { requireVerdict: true }),
    ).resolves.toMatchObject({ errorCode: "GENERATION_OUTPUT_MODERATION_UNAVAILABLE" });

    process.env.GENERATION_OUTPUT_MODERATION_FAIL_CLOSED = "1";
    expect(shouldOutputFailClosed()).toBe(true);
    await expect(resolveOutputModerationFailure(images)).resolves.toEqual({
      errorCode: OUTPUT_BLOCKED_ERROR_CODE,
      errorMessage: OUTPUT_BLOCKED_ERROR_MESSAGE,
    });
  });

  it("is inert without a key and in tests unless opted in", async () => {
    const bodies = stubModeration([true]);
    const images = [{ imageData: await image(256) }];
    delete process.env.GENERATION_PROMPT_MODERATION_IN_TEST;
    expect(isOutputModerationEnabled()).toBe(false);
    await expect(resolveOutputModerationFailure(images)).resolves.toBeNull();
    expect(bodies).toHaveLength(0);

    process.env.GENERATION_PROMPT_MODERATION_IN_TEST = "1";
    delete process.env.APIMART_API_KEY;
    expect(isOutputModerationEnabled()).toBe(false);
    await expect(resolveOutputModerationFailure(images)).resolves.toBeNull();
    expect(bodies).toHaveLength(0);
  });
});

describe("written-policy review of generated images", () => {
  function route(policy: Record<string, boolean> | "outage", providerSexual = false) {
    const policyBodies: unknown[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string | URL, init: RequestInit) => {
        if (String(url).includes("/v1/moderations"))
          return new Response(JSON.stringify(moderationBody(providerSexual)));
        policyBodies.push(JSON.parse(String(init.body)));
        if (policy === "outage") return new Response("down", { status: 503 });
        return Response.json({
          id: "c",
          created: 1,
          model: "deepseek-flash",
          choices: [
            {
              index: 0,
              finish_reason: "stop",
              message: {
                role: "assistant",
                content: JSON.stringify({
                  categories: policy,
                  category_scores: { nudity: 0, sexual: 0, "sexual/minors": 0 },
                }),
              },
            },
          ],
          usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 },
        });
      }),
    );
    return policyBodies;
  }
  const clean = { nudity: false, sexual: false, "sexual/minors": false };

  beforeEach(() => {
    env.DEEPSEEK_API_KEY = "deepseek-key";
  });

  it("withholds nudity the provider endpoint clears, sending the 768px JPEG", async () => {
    const bodies = route({ ...clean, nudity: true });
    await expect(moderateGeneratedImages([{ imageData: await image(1024) }])).resolves.toEqual({
      kind: "blocked",
    });
    expect(JSON.stringify(bodies[0])).toContain("data:image/jpeg;base64,");
  });

  it("clears when both reviewers clear", async () => {
    route(clean);
    await expect(moderateGeneratedImages([{ imageData: await image(512) }])).resolves.toEqual({
      kind: "clear",
    });
  });

  it("keeps the provider verdict when the policy reviewer is down", async () => {
    route("outage");
    await expect(moderateGeneratedImages([{ imageData: await image(512) }])).resolves.toEqual({
      kind: "clear",
    });
    route("outage", true);
    await expect(moderateGeneratedImages([{ imageData: await image(512) }])).resolves.toEqual({
      kind: "blocked",
    });
  });

  it("skips Sharp raster decoding for pure vector SVGs and text carriers", async () => {
    const bodies = stubModeration([false]);
    const result = await moderateGeneratedImages([
      {
        imageData: Buffer.from(
          '<svg xmlns="http://www.w3.org/2000/svg"><rect width="10" height="10"/></svg>',
        ),
        mimeType: "image/svg+xml",
      },
      {
        imageData: await image(4),
        mimeType: "image/png",
        layerMetadata: { editable: { kind: "text" } },
      },
    ]);
    expect(result).toEqual({ kind: "clear" });
    expect(bodies).toHaveLength(0);
  });
});
