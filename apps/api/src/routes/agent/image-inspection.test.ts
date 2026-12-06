import sharp from "sharp";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  assertMediaResourceAccess,
  readVerifiedImageDimensions,
} from "../../lib/media-resource-access";
import { readR2Bytes } from "../../lib/r2";
import { handleInspectImage } from "./image-inspection";
import { styleSkillRegistry } from "./skill-registry";
import type { EmitActionContext, SSEStream } from "./tool-execution";

vi.mock("../../db", () => ({ db: {} }));
vi.mock("../../lib/r2", () => ({ readR2Bytes: vi.fn() }));
vi.mock("../../lib/media-resource-access", () => ({
  assertMediaResourceAccess: vi.fn(),
  mediaResourceKey: () => "a.png",
  readVerifiedImageDimensions: vi.fn(),
}));

const stream: SSEStream = { writeSSE: vi.fn() };
function context(): EmitActionContext {
  return {
    aiService: {} as EmitActionContext["aiService"],
    runId: "run-1",
    userId: "user-1",
    projectId: "project-1",
    toolResultTexts: [],
    referenceCatalog: [
      {
        id: "image-a",
        url: "https://img.berryon.ai/a.png",
        label: "A",
        source: "attached",
        currentTurn: true,
      },
    ],
  };
}
async function inspect(input: Record<string, unknown>, ctx = context()) {
  const result = await handleInspectImage(
    { name: "inspect_image", toolUseId: "inspect-1", input },
    stream,
    ctx,
  );
  return { result, facts: JSON.parse(ctx.toolResultTexts[0]!.text) };
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(assertMediaResourceAccess).mockResolvedValue();
  vi.mocked(readVerifiedImageDimensions).mockResolvedValue({ width: 1920, height: 1080 });
});

describe("inspect_image", () => {
  it("measures the selected reference when a region is supplied", async () => {
    const bytes = await sharp({ create: { width: 6, height: 4, channels: 3, background: "white" } })
      .png()
      .toBuffer();
    vi.mocked(readR2Bytes).mockResolvedValueOnce(bytes);
    const { facts } = await inspect({ referenceId: "image-a", region: { x: 0, y: 0, w: 1, h: 1 } });
    expect(facts).toMatchObject({
      width: 6,
      height: 4,
      ratio: 1.5,
      hasAlpha: false,
      palette: [{ hex: "#ffffff", share: 1 }],
      region: { medianColor: { hex: "#ffffff" } },
    });
    expect(readVerifiedImageDimensions).not.toHaveBeenCalled();
  });
  it("returns authoritative dimensions and legal same-ratio custom parameters at the requested size", async () => {
    const { result, facts } = await inspect({ referenceId: "image-a", imageSize: "2K" });
    expect(result.status).toBe("success");
    expect(assertMediaResourceAccess).toHaveBeenCalledWith("user-1", [
      "https://img.berryon.ai/a.png",
    ]);
    expect(facts).toMatchObject({
      width: 1920,
      height: 1080,
      exactRatio: true,
      model: {
        modelId: "gpt-image-2.6-flare",
        supportsCustomDimensions: true,
        supportedSizes: ["1K", "2K", "4K"],
      },
      suggestedParameters: { modelId: "gpt-image-2.6-flare", imageSize: "2K", aspectRatio: "16:9" },
    });
    expect(facts.suggestedParameters.width / facts.suggestedParameters.height).toBe(16 / 9);
    expect(facts.suggestedParameters.width * facts.suggestedParameters.height).toBeGreaterThan(
      2_100_000,
    );
    expect(stream.writeSSE).not.toHaveBeenCalled();
  });

  it("suggests the nearest fixed ratio and reports approximation", async () => {
    vi.mocked(readVerifiedImageDimensions).mockResolvedValue({ width: 1600, height: 1000 });
    const { facts } = await inspect({ referenceId: "image-a", modelId: "nano-banana-pro" });
    expect(facts.suggestedParameters).toEqual({
      modelId: "nano-banana-pro",
      imageSize: "1K",
      aspectRatio: "3:2",
    });
    expect(facts.exactRatio).toBe(false);
    expect(facts.ratioErrorPercent).toBeGreaterThan(0);
  });

  it("reports the approximation when source ratio exceeds model limits", async () => {
    vi.mocked(readVerifiedImageDimensions).mockResolvedValue({ width: 8000, height: 1000 });
    const { facts } = await inspect({ referenceId: "image-a" });
    expect(facts.exactRatio).toBe(false);
    expect(facts.suggestedParameters.width / facts.suggestedParameters.height).toBe(3);
    expect(facts.model.limits.maxAspectRatio).toBe(3);
  });

  it("inspects the explicitly selected Skill model used by generation", async () => {
    const ctx = context();
    ctx.selectedSkill = styleSkillRegistry[0]!;
    const { facts } = await inspect({ referenceId: "image-a", modelId: "nano-banana-pro" }, ctx);
    expect(facts.suggestedParameters.modelId).toBe(ctx.selectedSkill.recipe.model);
  });

  it("uses an explicitly requested effect model even when general model preferences exclude it", async () => {
    const ctx = context();
    const effect = styleSkillRegistry[0]!;
    ctx.generationOverrides = { imageModelIds: ["nano-banana-pro"] };
    const { result, facts } = await inspect(
      { referenceId: "image-a", effectSkillId: effect.id, modelId: effect.recipe.model },
      ctx,
    );
    expect(result.status).toBe("success");
    expect(facts.suggestedParameters.modelId).toBe(effect.recipe.model);
    expect(ctx.selectedSkill).toBeUndefined();
  });

  it("rejects unknown and mismatched effect IDs without inspecting media", async () => {
    const unknown = await inspect({ referenceId: "image-a", effectSkillId: "unknown-effect" });
    expect(unknown.result.errorCode).toBe("INVALID_EFFECT_SKILL_INPUT");
    const ctx = context();
    ctx.selectedSkill = styleSkillRegistry[0]!;
    const otherEffect = styleSkillRegistry.find((effect) => effect.id !== ctx.selectedSkill!.id)!;
    const mismatch = await inspect({ referenceId: "image-a", effectSkillId: otherEffect.id }, ctx);
    expect(mismatch.result.errorCode).toBe("INVALID_EFFECT_SKILL_INPUT");
    expect(readVerifiedImageDimensions).not.toHaveBeenCalled();
  });

  it("respects allowed model selection before reading media", async () => {
    const ctx = context();
    ctx.generationOverrides = { imageModelIds: ["nano-banana-pro"] };
    expect(
      (await inspect({ referenceId: "image-a", modelId: "gpt-image-2" }, ctx)).result.errorCode,
    ).toBe("MODEL_SELECTION_CONFLICT");
    expect(readVerifiedImageDimensions).not.toHaveBeenCalled();
  });

  it("returns supported sizes instead of silently substituting an unsupported size", async () => {
    const { result, facts } = await inspect({ referenceId: "image-a", imageSize: "3K" });
    expect(result.errorCode).toBe("MODEL_IMAGE_SIZE_UNSUPPORTED");
    expect(facts.supportedSizes).toEqual(["1K", "2K", "4K"]);
    expect(readVerifiedImageDimensions).not.toHaveBeenCalled();
  });

  it("rejects arbitrary references before attempting resource access", async () => {
    expect((await inspect({ referenceId: "https://example.com/a.png" })).result.errorCode).toBe(
      "MODEL_REFERENCE_NOT_FOUND",
    );
    expect(assertMediaResourceAccess).not.toHaveBeenCalled();
    expect(readVerifiedImageDimensions).not.toHaveBeenCalled();
  });

  it("never reads inaccessible resource dimensions", async () => {
    vi.mocked(assertMediaResourceAccess).mockRejectedValue(new Error("Not accessible"));
    expect((await inspect({ referenceId: "image-a" })).result.status).toBe("error");
    expect(readVerifiedImageDimensions).not.toHaveBeenCalled();
  });

  it("reuses verified dimensions across models and sizes but invalidates a changed URL", async () => {
    const ctx = context();
    await inspect({ referenceId: "image-a" }, ctx);
    await inspect({ referenceId: "image-a", modelId: "nano-banana-pro", imageSize: "2K" }, ctx);
    expect(readVerifiedImageDimensions).toHaveBeenCalledOnce();
    expect(assertMediaResourceAccess).toHaveBeenCalledTimes(2);
    ctx.referenceCatalog![0]!.url = "https://img.berryon.ai/replaced.png";
    await inspect({ referenceId: "image-a" }, ctx);
    expect(readVerifiedImageDimensions).toHaveBeenCalledTimes(2);
  });

  it("rechecks access even for cached dimensions and does not cache failed reads", async () => {
    const ctx = context();
    vi.mocked(readVerifiedImageDimensions).mockRejectedValueOnce(new Error("Unavailable"));
    expect((await inspect({ referenceId: "image-a" }, ctx)).result.status).toBe("error");
    expect((await inspect({ referenceId: "image-a" }, ctx)).result.status).toBe("success");
    expect(readVerifiedImageDimensions).toHaveBeenCalledTimes(2);
    vi.mocked(assertMediaResourceAccess).mockRejectedValueOnce(new Error("Not accessible"));
    expect((await inspect({ referenceId: "image-a" }, ctx)).result.status).toBe("error");
    expect(readVerifiedImageDimensions).toHaveBeenCalledTimes(2);
  });
});
