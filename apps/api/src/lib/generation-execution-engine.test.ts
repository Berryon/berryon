import { describe, expect, it, vi } from "vitest";

vi.mock("../auth-admin-ids", () => ({ isAuthAdminUserId: () => false }));

import {
  constrainGenerationExecutionEngineToMigratedCapabilities,
  getMigratedWorkflowProvider,
  resolveGenerationExecutionEngine,
} from "./generation-execution-engine";

describe("generation execution engine", () => {
  it("requires one URL for multi-angle", () => {
    const input = {
      taskType: "image_angle",
      providerModel: "fal-ai/qwen-image-edit-2511-multiple-angles",
    };
    const url = "https://img.berryon.ai/source.png";
    expect(getMigratedWorkflowProvider({ ...input, mediaInputs: [url] })).toBe("fal");
    for (const mediaInputs of [[], [url, url], ["blob:test"]])
      expect(getMigratedWorkflowProvider({ ...input, mediaInputs })).toBeNull();
  });
  it("admits Nano Banana 2.1 generation and URL references to the fal Workflow adapter", () => {
    for (const referenceImages of [undefined, ["https://img.berryon.ai/reference.webp"]]) {
      const input = {
        taskType: "image_generate",
        providerModel: "nano-banana-2.1",
        referenceImages,
      };
      expect(getMigratedWorkflowProvider(input)).toBe("fal");
      expect(
        constrainGenerationExecutionEngineToMigratedCapabilities({
          ...input,
          engine: "cloudflare_workflow",
        }),
      ).toBe("cloudflare_workflow");
    }
    expect(
      getMigratedWorkflowProvider({
        taskType: "image_generate",
        providerModel: "nano-banana-2.1",
        referenceImages: ["data:image/png;base64,AAAA"],
      }),
    ).toBeNull();
  });

  it("keeps the legacy worker as the explicit default", () => {
    expect(
      resolveGenerationExecutionEngine({
        mode: "legacy_worker",
        userId: "user-1",
      }),
    ).toBe("legacy_worker");
  });

  it("routes every user to Workflows when explicitly enabled", () => {
    expect(
      resolveGenerationExecutionEngine({
        mode: "cloudflare_workflow",
        userId: "user-1",
      }),
    ).toBe("cloudflare_workflow");
  });

  it("routes only admin users to Workflows in canary mode", () => {
    expect(
      resolveGenerationExecutionEngine({
        mode: "canary",
        userId: "admin-user",
        isAdminUser: (userId) => userId === "admin-user",
      }),
    ).toBe("cloudflare_workflow");
    expect(
      resolveGenerationExecutionEngine({
        mode: "canary",
        userId: "regular-user",
        isAdminUser: (userId) => userId === "admin-user",
      }),
    ).toBe("legacy_worker");
  });

  it("keeps canary traffic on the legacy worker when no admin resolver is available", () => {
    expect(
      resolveGenerationExecutionEngine({
        mode: "canary",
        userId: "user-1",
      }),
    ).toBe("legacy_worker");
  });

  it("routes only explicitly registered capabilities to Workflows", () => {
    expect(
      constrainGenerationExecutionEngineToMigratedCapabilities({
        engine: "cloudflare_workflow",
        taskType: "image_generate",
        providerModel: "nano-banana-2",
      }),
    ).toBe("cloudflare_workflow");
    expect(
      constrainGenerationExecutionEngineToMigratedCapabilities({
        engine: "cloudflare_workflow",
        taskType: "image_generate",
        providerModel: "gpt-image-2",
      }),
    ).toBe("cloudflare_workflow");
    expect(
      constrainGenerationExecutionEngineToMigratedCapabilities({
        engine: "cloudflare_workflow",
        taskType: "image_decompose",
        providerModel: "seedream-5-pro",
        mediaInputs: ["https://img.berryon.ai/source.png"],
      }),
    ).toBe("cloudflare_workflow");
    expect(
      getMigratedWorkflowProvider({
        taskType: "image_decompose",
        providerModel: "seedream-5-pro",
        mediaInputs: ["data:image/png;base64,AAAA"],
      }),
    ).toBeNull();
    expect(
      getMigratedWorkflowProvider({
        taskType: "image_decompose",
        providerModel: "bria-ad-delayer",
        mediaInputs: ["https://img.berryon.ai/source.webp"],
      }),
    ).toBe("fal");
    expect(
      getMigratedWorkflowProvider({
        taskType: "image_decompose",
        providerModel: "nano-banana-3",
        mediaInputs: ["https://img.berryon.ai/source.webp"],
      }),
    ).toBe("apimart");
    expect(
      getMigratedWorkflowProvider({
        taskType: "image_upscale",
        providerModel: "nano-banana-3",
        mediaInputs: ["https://img.berryon.ai/source.webp"],
      }),
    ).toBe("apimart");
    expect(
      getMigratedWorkflowProvider({
        taskType: "image_inpaint",
        providerModel: "nano-banana-3",
        mediaInputs: [
          "https://img.berryon.ai/base.png",
          "https://img.berryon.ai/mask.png",
          "https://img.berryon.ai/ref-1.png",
        ],
      }),
    ).toBe("apimart");
    expect(
      getMigratedWorkflowProvider({
        taskType: "image_decompose",
        providerModel: "seedream-5-pro",
        mediaInputs: ["https://img.berryon.ai/source.webp"],
      }),
    ).toBe("apimart");
    expect(
      getMigratedWorkflowProvider({
        taskType: "image_decompose",
        providerModel: "seedream-5-pro",
        mediaInputs: ["https://img.berryon.ai/layer-source"],
      }),
    ).toBe("apimart");
    expect(
      getMigratedWorkflowProvider({
        taskType: "image_decompose",
        providerModel: "seedream-5-pro",
        mediaInputs: ["https://user:password@img.berryon.ai/source.webp"],
      }),
    ).toBeNull();

    for (const input of [
      {
        engine: "cloudflare_workflow" as const,
        taskType: "video_generate",
        providerModel: "kling-v3-pro",
        mediaInputs: ["data:video/mp4;base64,AAAA"],
      },
      {
        engine: "cloudflare_workflow" as const,
        taskType: "image_generate",
        providerModel: "unknown-model",
      },
      {
        engine: "cloudflare_workflow" as const,
        taskType: "image_generate",
        providerModel: "midjourney-v8.2",
        referenceImages: ["data:image/png;base64,AAAA"],
      },
    ]) {
      expect(constrainGenerationExecutionEngineToMigratedCapabilities(input)).toBe("legacy_worker");
    }

    expect(
      constrainGenerationExecutionEngineToMigratedCapabilities({
        engine: "cloudflare_workflow",
        taskType: "video_generate",
        providerModel: "kling-v3-pro",
      }),
    ).toBe("cloudflare_workflow");
  });

  it("pins each migrated capability to its reviewed provider", () => {
    expect(
      getMigratedWorkflowProvider({
        taskType: "image_generate",
        providerModel: "nano-banana-2",
      }),
    ).toBe("fal");
    expect(
      getMigratedWorkflowProvider({
        taskType: "image_generate",
        providerModel: "nano-banana-2",
        referenceImages: ["https://img.berryon.ai/reference.png"],
      }),
    ).toBe("apimart");
    expect(
      getMigratedWorkflowProvider({
        taskType: "image_generate",
        providerModel: "seedream-4.5",
      }),
    ).toBe("fal");
    expect(
      getMigratedWorkflowProvider({
        taskType: "image_generate",
        providerModel: "midjourney-v8.2",
      }),
    ).toBe("apimart");
  });

  it("admits reviewed APIMart video generation models for text-only requests", () => {
    for (const providerModel of [
      "veo-3.1-generate-preview",
      "veo-3.1-fast-generate-preview",
      "kling-v3-pro",
      "seedance-v1.5-pro",
      "seedance-2.0",
      "seedance-2.5",
      "seedance-2-5-flash",
      "seedance-2.0-fast",
      "happy-horse",
      "minimax-h3",
      "grok-imagine-video-1.5",
      "magi-2",
    ]) {
      expect(
        getMigratedWorkflowProvider({
          taskType: "video_generate",
          providerModel,
        }),
      ).toBe("apimart");
    }
  });

  it("admits APIMart video media only when every field is an HTTP(S) URL", () => {
    const validMedia = ["https://img.berryon.ai/reference.png", "http://video.example/input.mp4"];

    expect(
      getMigratedWorkflowProvider({
        taskType: "video_generate",
        providerModel: "seedance-2.0",
        mediaInputs: validMedia,
      }),
    ).toBe("apimart");
    expect(
      getMigratedWorkflowProvider({
        taskType: "video_edit",
        providerModel: "happy-horse",
        mediaInputs: validMedia,
      }),
    ).toBe("apimart");

    for (const mediaInput of [
      "data:image/png;base64,AAAA",
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAAB",
      "blob:https://berryon.ai/local-video",
      "asset://uploaded-video",
      "ftp://example.com/input.mp4",
      "https://user:password@example.com/input.mp4",
      "not-a-url",
    ]) {
      expect(
        getMigratedWorkflowProvider({
          taskType: "video_generate",
          providerModel: "seedance-2.0",
          mediaInputs: ["https://img.berryon.ai/reference.png", mediaInput],
        }),
      ).toBeNull();
    }
  });

  it("requires HTTP(S) references for ordinary APIMart images while keeping text-only admission", () => {
    for (const providerModel of [
      "nano-banana-pro",
      "seedream-5-lite",
      "seedream-5-pro",
      "flux-2-pro",
      "muse-image-2",
      "flux-3.1-image",
      "flux-3.1-image-fast",
      "flux-3-image-klein",
      "gpt-image-1.5",
      "gpt-image-2",
    ]) {
      expect(
        getMigratedWorkflowProvider({
          taskType: "image_generate",
          providerModel,
        }),
      ).toBe("apimart");
      expect(
        getMigratedWorkflowProvider({
          taskType: "image_generate",
          providerModel,
          referenceImages: ["https://img.berryon.ai/reference.png"],
        }),
      ).toBe("apimart");
      expect(
        getMigratedWorkflowProvider({
          taskType: "image_generate",
          providerModel,
          referenceImages: ["data:image/png;base64,AAAA"],
        }),
      ).toBeNull();
    }

    expect(
      getMigratedWorkflowProvider({
        taskType: "image_generate",
        providerModel: "nano-banana-2",
        referenceImages: ["https://img.berryon.ai/reference.png"],
      }),
    ).toBe("apimart");
    expect(
      getMigratedWorkflowProvider({
        taskType: "image_generate",
        providerModel: "nano-banana-2",
        referenceImages: ["base64-image-payload"],
      }),
    ).toBeNull();
  });

  it("admits image tools to fal only when their source image is an HTTP(S) URL", () => {
    for (const taskType of [
      "image_upscale",
      "image_background_remove",
      "image_vectorize",
    ] as const) {
      const providerModel =
        taskType === "image_upscale"
          ? "fal-ai/seedvr/upscale/image"
          : taskType === "image_vectorize"
            ? "fal-ai/recraft/vectorize"
            : "bria-rmbg-2.0";

      expect(
        getMigratedWorkflowProvider({
          taskType,
          providerModel,
          mediaInputs: ["https://img.berryon.ai/source.png"],
        }),
      ).toBe("fal");

      for (const mediaInput of [
        "data:image/png;base64,AAAA",
        "base64-image-payload",
        "blob:https://berryon.ai/local-image",
        "asset://uploaded-image",
      ]) {
        expect(
          getMigratedWorkflowProvider({
            taskType,
            providerModel,
            mediaInputs: [mediaInput],
          }),
        ).toBeNull();
      }

      expect(
        getMigratedWorkflowProvider({
          taskType,
          providerModel,
        }),
      ).toBeNull();
    }
  });

  it("admits Flux image expand only after its source is a durable URL", () => {
    expect(
      getMigratedWorkflowProvider({
        taskType: "image_expand",
        providerModel: "fal-ai/flux-2-pro/outpaint",
        mediaInputs: ["https://img.berryon.ai/source.png"],
      }),
    ).toBe("fal");
    expect(
      getMigratedWorkflowProvider({
        taskType: "image_expand",
        providerModel: "fal-ai/flux-2-pro/outpaint",
        mediaInputs: ["data:image/png;base64,AAAA"],
      }),
    ).toBeNull();
    expect(
      getMigratedWorkflowProvider({
        taskType: "image_expand",
        providerModel: "fal-ai/flux-lora-fill",
        mediaInputs: ["https://img.berryon.ai/source.png"],
      }),
    ).toBeNull();
  });

  it("keeps video edit restricted to the currently registered edit model", () => {
    expect(
      getMigratedWorkflowProvider({
        taskType: "video_edit",
        providerModel: "kling-v3-pro",
        mediaInputs: ["https://video.example/input.mp4"],
      }),
    ).toBeNull();
    expect(
      getMigratedWorkflowProvider({
        taskType: "video_edit",
        providerModel: "happy-horse",
        mediaInputs: ["data:video/mp4;base64,AAAA"],
      }),
    ).toBeNull();
  });
});
