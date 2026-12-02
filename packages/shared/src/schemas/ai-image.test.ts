import { describe, expect, it } from "vitest";
import {
  generateImageSchema,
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
