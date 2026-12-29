import { describe, expect, it } from "vitest";
import {
  angleImageSchema,
  angleOutputSize,
  generateImageSchema,
  generateImageTaskSchema,
  generateVideoSchema,
  generateVideoTaskSchema,
  marketingPrivateAvatarVideoGenerateSchema,
  marketingVideoGenerateSchema,
} from "./ai-image";

const baseRequest = {
  prompt: "Two people laugh inside an orange photo booth.",
  model: "seedance-2.0" as const,
  duration: 4,
  aspectRatio: "9:16" as const,
  resolution: "480p" as const,
};

const referenceImage = (name: string) =>
  `https://img.berryon.ai/users/user-1/marketing-tools/uploads/${name}.png`;

describe("angle image", () => {
  it("accepts only camera settings and resource references", () => {
    const input = {
      projectId: "00000000-0000-4000-8000-000000000001",
      imageData: referenceImage("source"),
      horizontal: -180,
      vertical: -30,
      zoom: 10,
    };
    expect(angleImageSchema.parse({ ...input, outputSize: { width: 4000, height: 4000 } })).toEqual(
      input,
    );
    for (const extra of [
      { horizontal: 181 },
      { vertical: -31 },
      { vertical: 91 },
      { zoom: 11 },
      { imageData: "data:image/png;base64,AAAA" },
    ])
      expect(angleImageSchema.safeParse({ ...input, ...extra }).success).toBe(false);
  });
  it("fits a single MP on the model grid in either orientation", () => {
    for (const [width, height] of [
      [1344, 768],
      [768, 1344],
      [4096, 4096],
      [4000, 500],
      [384, 512],
    ]) {
      const size = angleOutputSize({ width, height })!;
      expect(size.width * size.height).toBeLessThanOrEqual(1_000_000);
      expect((size.width % 16) + (size.height % 16)).toBe(0);
      expect(Math.abs(size.width / size.height / (width / height) - 1)).toBeLessThan(0.02);
    }
    expect(angleOutputSize({ width: 0, height: 1 })).toBeNull();
  });
});

describe("marketingVideoGenerateSchema", () => {
  it("accepts a text-to-video request without reference images", () => {
    const parsed = marketingVideoGenerateSchema.parse(baseRequest);

    expect(parsed.referenceImages).toBeUndefined();
    expect(parsed.videoInputMode).toBeUndefined();
  });

  it("accepts one or two reference images for reference mode", () => {
    for (const referenceImages of [
      [referenceImage("one")],
      [referenceImage("one"), referenceImage("two")],
    ]) {
      const parsed = marketingVideoGenerateSchema.parse({
        ...baseRequest,
        referenceImages,
        videoInputMode: "reference",
      });

      expect(parsed.referenceImages).toEqual(referenceImages);
      expect(parsed.videoInputMode).toBe("reference");
    }
  });

  it("accepts an optional kebab-case toolSlug for page attribution", () => {
    expect(marketingVideoGenerateSchema.parse(baseRequest).toolSlug).toBeUndefined();
    expect(
      marketingVideoGenerateSchema.parse({ ...baseRequest, toolSlug: "santa-caught-on-camera" })
        .toolSlug,
    ).toBe("santa-caught-on-camera");
    for (const toolSlug of ["", "Santa Cam", "santa_cam"]) {
      expect(marketingVideoGenerateSchema.safeParse({ ...baseRequest, toolSlug }).success).toBe(
        false,
      );
    }
  });

  it("rejects more than two reference images", () => {
    const parsed = marketingVideoGenerateSchema.safeParse({
      ...baseRequest,
      referenceImages: [referenceImage("one"), referenceImage("two"), referenceImage("three")],
    });

    expect(parsed.success).toBe(false);
    expect(parsed.error?.issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          message: "Maximum 2 reference images allowed",
          path: ["referenceImages"],
        }),
      ]),
    );
  });

  it("rejects reference images that are not HTTPS resource URLs", () => {
    const parsed = marketingVideoGenerateSchema.safeParse({
      ...baseRequest,
      referenceImages: ["http://img.berryon.ai/users/user-1/source.png"],
    });

    expect(parsed.success).toBe(false);
    expect(parsed.error?.issues).toEqual(
      expect.arrayContaining([expect.objectContaining({ path: ["referenceImages", 0] })]),
    );
  });

  it("carries an explicit silent-audio request", () => {
    for (const generateAudio of [false, true]) {
      const parsed = marketingVideoGenerateSchema.parse({ ...baseRequest, generateAudio });

      expect(parsed.generateAudio).toBe(generateAudio);
    }
    expect(
      marketingVideoGenerateSchema.safeParse({ ...baseRequest, generateAudio: "no" }).success,
    ).toBe(false);
  });

  it("keeps the strict contract and the duration refine", () => {
    expect(
      marketingVideoGenerateSchema.safeParse({ ...baseRequest, projectId: "not-allowed" }).success,
    ).toBe(false);
    expect(marketingVideoGenerateSchema.safeParse({ ...baseRequest, duration: 3 }).success).toBe(
      false,
    );
  });
});

describe("generateVideoTaskSchema", () => {
  it("preserves the generateAudio flag for persisted task payloads", () => {
    for (const generateAudio of [false, true]) {
      const parsed = generateVideoTaskSchema.parse({ ...baseRequest, generateAudio });

      expect(parsed.generateAudio).toBe(generateAudio);
    }
    expect(generateVideoTaskSchema.safeParse({ ...baseRequest, generateAudio: "no" }).success).toBe(
      false,
    );
  });
});

const assetReference = (name: string) => `asset://asset-${name}`;

describe("private-avatar schemas", () => {
  const privateAvatarRequest = {
    ...baseRequest,
    consent: true as const,
    generateAudio: false,
    referenceImages: [referenceImage("one"), referenceImage("two")],
    toolSlug: "hotel-lobby-ai",
  };

  it("accepts one or two uploaded photos with literal consent", () => {
    for (const referenceImages of [
      [referenceImage("one")],
      [referenceImage("one"), referenceImage("two")],
    ]) {
      const parsed = marketingPrivateAvatarVideoGenerateSchema.parse({
        ...privateAvatarRequest,
        referenceImages,
      });
      expect(parsed.referenceImages).toEqual(referenceImages);
      expect(parsed.generateAudio).toBe(false);
      expect(parsed.consent).toBe(true);
    }
  });

  it("carries the owning trend-page slug for task attribution", () => {
    for (const toolSlug of ["hotel-lobby-ai", "ai-christmas-video", "video2", "x".repeat(100)]) {
      const parsed = marketingPrivateAvatarVideoGenerateSchema.parse({
        ...privateAvatarRequest,
        toolSlug,
      });

      expect(parsed.toolSlug).toBe(toolSlug);
    }
    // Surrounding whitespace is normalized before the kebab-case check.
    expect(
      marketingPrivateAvatarVideoGenerateSchema.parse({
        ...privateAvatarRequest,
        toolSlug: "  hotel-lobby-ai  ",
      }).toolSlug,
    ).toBe("hotel-lobby-ai");
  });

  it("rejects missing, blank, non-kebab, or overlong tool slugs", () => {
    for (const patch of [
      { toolSlug: undefined },
      { toolSlug: "" },
      { toolSlug: "   " },
      { toolSlug: "Hotel-Lobby-AI" },
      { toolSlug: "hotel lobby ai" },
      { toolSlug: "hotel_lobby_ai" },
      { toolSlug: "hotel--lobby" },
      { toolSlug: "-hotel-lobby" },
      { toolSlug: "hotel-lobby-" },
      { toolSlug: "x".repeat(101) },
      { toolSlug: 7 },
    ]) {
      expect(
        marketingPrivateAvatarVideoGenerateSchema.safeParse({
          ...privateAvatarRequest,
          ...patch,
        }).success,
      ).toBe(false);
    }
  });

  it("rejects missing consent, photo counts outside 1-2, and the wrong model", () => {
    for (const patch of [
      { consent: undefined },
      { consent: false },
      { referenceImages: [] },
      {
        referenceImages: [referenceImage("one"), referenceImage("two"), referenceImage("three")],
      },
      { model: "seedance-2.5" },
    ]) {
      expect(
        marketingPrivateAvatarVideoGenerateSchema.safeParse({
          ...privateAvatarRequest,
          ...patch,
        }).success,
      ).toBe(false);
    }
  });

  it("keeps the client body strict and free of server-only asset refs", () => {
    expect(
      marketingPrivateAvatarVideoGenerateSchema.safeParse({
        ...privateAvatarRequest,
        referenceAssets: [assetReference("a")],
      }).success,
    ).toBe(false);
  });

  it("only lets the internal task request carry private-avatar asset refs", () => {
    const internal = generateVideoTaskSchema.parse({
      ...baseRequest,
      referenceAssets: [assetReference("a"), assetReference("b")],
    });
    expect(internal.referenceAssets).toEqual([assetReference("a"), assetReference("b")]);
    expect(
      generateVideoTaskSchema.safeParse({
        ...baseRequest,
        referenceAssets: ["https://img.berryon.ai/not-an-asset.png"],
      }).success,
    ).toBe(false);

    // Public canvas and marketing video schemas must ignore/reject the field.
    const publicCanvas = generateVideoSchema.parse({
      ...baseRequest,
      projectId: "00000000-0000-4000-8000-000000000001",
      referenceAssets: [assetReference("a")],
    });
    expect(publicCanvas).not.toHaveProperty("referenceAssets");
    expect(
      marketingVideoGenerateSchema.safeParse({
        ...baseRequest,
        referenceAssets: [assetReference("a")],
      }).success,
    ).toBe(false);
  });
});

describe("animated GIF image generation", () => {
  const gifBase = {
    projectId: "00000000-0000-4000-8000-000000000001",
    prompt: "A looping paper boat on a moonlit lake",
    model: "gpt-image-2.6-flare" as const,
    aspectRatio: "1:1" as const,
    imageSize: "1K" as const,
    numberOfImages: 1,
    quality: "medium" as const,
    outputFormat: "gif" as const,
    frameCount: 16,
    frameDurationMs: 100,
    width: 640,
    height: 640,
  };

  it("accepts animated GIF output for gif-capable models", () => {
    const parsed = generateImageSchema.parse(gifBase);

    expect(parsed.outputFormat).toBe("gif");
    expect(parsed.frameCount).toBe(16);
    expect(parsed.frameDurationMs).toBe(100);
    expect(
      generateImageSchema.parse({ ...gifBase, model: "gpt-image-2.6-sunburst" }).outputFormat,
    ).toBe("gif");
  });

  it("rejects GIF for non-gif models, edits, and batch requests", () => {
    expect(
      generateImageSchema.safeParse({ ...gifBase, model: "gpt-image-2.5-flare" }).success,
    ).toBe(false);
    expect(
      generateImageSchema.safeParse({
        ...gifBase,
        referenceImages: ["https://img.berryon.ai/reference.png"],
      }).success,
    ).toBe(false);
    expect(generateImageSchema.safeParse({ ...gifBase, numberOfImages: 2 }).success).toBe(false);
    expect(
      generateImageSchema.safeParse({
        ...gifBase,
        moodboardId: "00000000-0000-4000-8000-000000000002",
      }).success,
    ).toBe(false);
  });

  it("rejects frame counts/durations outside the provider schema", () => {
    for (const patch of [
      { frameCount: 1 },
      { frameCount: 65 },
      { frameDurationMs: 15 },
      { frameDurationMs: 25 },
      { frameDurationMs: 2001 },
    ]) {
      expect(generateImageSchema.safeParse({ ...gifBase, ...patch }).success).toBe(false);
    }
  });

  it("rejects GIF requests outside the total animation pixel budget", () => {
    expect(generateImageSchema.safeParse({ ...gifBase, width: 630, height: 640 }).success).toBe(
      false,
    );
    expect(generateImageSchema.safeParse({ ...gifBase, width: 1024, height: 1024 }).success).toBe(
      false,
    );
    expect(generateImageSchema.safeParse({ ...gifBase, width: 720, height: 720 }).success).toBe(
      true,
    );
  });
});

describe("Seedance 2.6 family public video requests", () => {
  const request = {
    model: "seedance-2.6-flash",
    prompt: "A fox crosses a sunlit forest",
    duration: 5,
    aspectRatio: "16:9",
  } as const;
  const images = (count: number) =>
    Array.from({ length: count }, (_, index) => `https://img.berryon.ai/ref-${index}.png`);

  it.each([
    ["seedance-2.6", 30],
    ["seedance-2.6-flash", 10],
  ] as const)("accepts %s with %i reference images and rejects one more", (model, limit) => {
    const parse = (count: number) =>
      marketingVideoGenerateSchema.safeParse({
        ...request,
        model,
        videoInputMode: "reference",
        referenceImages: images(count),
      }).success;
    expect(parse(limit)).toBe(true);
    expect(parse(limit + 1)).toBe(false);
  });

  it("rejects reference clips and unsupported durations", () => {
    for (const extra of [
      { referenceVideos: ["https://img.berryon.ai/clip.mp4"] },
      { referenceAudios: ["https://img.berryon.ai/voice.mp3"] },
      { duration: 3 },
      { duration: 31 },
    ]) {
      expect(marketingVideoGenerateSchema.safeParse({ ...request, ...extra }).success).toBe(false);
    }
  });
});

it.each([
  ["muse-image-2", ["1K", "2K"]],
  ["flux-3.1-image", ["1K", "2K", "4K"]],
  ["flux-3.1-image-fast", ["1K", "2K", "4K"]],
])("validates %s before submission and replay", (model, sizes) => {
  const base = {
    model,
    projectId: "00000000-0000-4000-8000-000000000001",
    prompt: "studio photo",
    aspectRatio: "auto",
    referenceImages: Array.from({ length: 10 }, (_, n) => referenceImage(String(n))),
  };
  for (const schema of [generateImageSchema, generateImageTaskSchema]) {
    expect(schema.safeParse(base).success).toBe(true);
    for (const imageSize of ["0.5K", "1K", "2K", "3K", "4K", "8K"])
      expect(schema.safeParse({ ...base, imageSize }).success).toBe(sizes.includes(imageSize));
    for (const invalid of [
      { width: 2048, height: 1536 },
      { numberOfImages: 2 },
      { referenceImages: ["https://example.com/file.pdf?token=1"] },
      { referenceImages: ["https://example.com/file.mp4"] },
      { referenceImages: ["https://example.com/file.mp3"] },
      { referenceImages: [...base.referenceImages, referenceImage("extra")] },
      { quality: "high" },
      { outputFormat: "gif" },
      { background: "transparent" },
      { aspectRatio: "1:4" },
    ])
      expect(schema.safeParse({ ...base, ...invalid }).success).toBe(false);
  }
});
