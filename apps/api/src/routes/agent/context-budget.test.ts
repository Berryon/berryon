import type { BrandContext } from "@repo/shared";
import { describe, expect, it } from "vitest";
import { buildContextBudget } from "./context-budget";

const brandContext: BrandContext = {
  brandName: "Nova Labs",
  positioning: "",
  audience: "Independent beauty founders",
  keywords: [],
  styleSummary: "",
  colors: [],
  typography: { primaryFontId: "inter", fontFamilies: [], personality: "" },
  graphicLanguage: { shapes: [], iconStyle: "", textureNotes: "", illustrationStyle: "" },
  layoutSystem: { preferredFormats: [], composition: "", density: "", logoPlacement: "" },
  voice: { tone: [], commonWords: [], forbiddenWords: [], headlineStyle: "", ctaStyle: "" },
  references: [],
  mustUse: [],
  avoid: [],
  priorityRules: [],
  agentSummary: {
    promptPrefix: "",
    referenceStrategy: "",
    negativePrompt: "",
    missingInfoPolicy: "",
    updatedAt: "2026-05-12T00:00:00.000Z",
  },
};

const emptyCanvasContext = {
  shapes: [],
  selectedShapeIds: [],
  viewportBounds: { x: 0, y: 0, w: 1920, h: 1080 },
};

describe("buildContextBudget", () => {
  it("keeps Brand Kit rules when a large canvas exhausts the context budget", () => {
    const shapes = Array.from({ length: 80 }, (_, index) => ({
      id: `shape:text-${index}`,
      type: "text",
      x: index * 10,
      y: index * 10,
      w: 300,
      h: 80,
      props: { text: `Canvas copy ${index} ${"x".repeat(160)}` },
    }));
    const budget = buildContextBudget({
      canvasContext: {
        shapes,
        selectedShapeIds: [],
        viewportBounds: { x: 0, y: 0, w: 1920, h: 1080 },
      },
      brandContext,
      maxContextChars: 12_000,
    });

    expect(budget.telemetry.truncated).toBe(true);
    expect(budget.text).toContain("## Brand Context");
    expect(budget.text).toContain("- Audience: Independent beauty founders");
    expect(budget.text).toContain("- Typography: Inter;");
    expect(budget.text).toContain("[Context truncated to budget]");
  });

  it("builds a bounded context from selected objects, task summaries, and recent steps", () => {
    const budget = buildContextBudget({
      canvasContext: {
        ...emptyCanvasContext,
        shapes: [
          {
            id: "shape:selected-image",
            type: "image",
            x: 10,
            y: 20,
            w: 512,
            h: 512,
            props: {
              assetUrl: "https://cdn.berryon.art/selected.webp",
              prompt: "selected product hero",
              modelId: "nano-banana-2",
            },
          },
          {
            id: "shape:unselected-image",
            type: "image",
            x: 600,
            y: 20,
            w: 512,
            h: 512,
            props: {
              prompt: "do-not-send-full-unselected-prompt",
              assetUrl: "https://cdn.berryon.art/unselected.webp",
            },
          },
          {
            id: "shape:recent-ai",
            type: "image",
            x: 1160,
            y: 20,
            w: 512,
            h: 288,
            props: {
              source: "ai-generated",
              assetUrl: "https://cdn.berryon.art/recent-ai.webp",
              prompt: "A candid live TV broadcast still for Argentina fans",
              modelId: "gpt-image-2",
              aspectRatio: "16:9",
              originalWidth: 1536,
              originalHeight: 864,
            },
          },
        ],
        selectedShapeIds: ["shape:selected-image"],
      },
      brandContext,
      modelPreferences: { imageModelId: "nano-banana-2" },
      taskSummaries: [
        {
          id: "task:1",
          type: "image_generate",
          status: "succeeded",
          source: "agent",
          prompt: "selected product hero",
          model: "nano-banana-2",
          resultCount: 1,
        },
      ],
      recentSteps: [
        {
          turnIndex: 2,
          stopReason: "tool_use",
          toolNames: ["generate_image"],
        },
      ],
      projectMemory: {
        summary: "The launch campaign targets first-time pet owners.",
        decisions: ["Use a single hero product per poster"],
        constraints: ["Avoid cartoon pets"],
        openLoops: ["Confirm the launch headline"],
      },
      maxContextChars: 2400,
    });

    expect(budget.text.length).toBeLessThanOrEqual(2400);
    expect(budget.text).toContain("## Context Budget");
    expect(budget.text).toContain("## Selected Objects");
    expect(budget.text).toContain("shape:selected-image");
    expect(budget.text).toContain("selected product hero");
    expect(budget.text).toContain("## Recent Generation Tasks (server verified)");
    expect(budget.text).toContain("task:1");
    expect(budget.text).toContain("New generation work must use the appropriate tool");
    expect(budget.text).toContain("## Recent Steps");
    expect(budget.text).toContain("turn 2");
    expect(budget.text).toContain("generate_image");
    expect(budget.text).toContain("## Brand Context");
    expect(budget.text).toContain("Nova Labs");
    expect(budget.text).toContain("## Project Memory");
    expect(budget.text).toContain("first-time pet owners");
    expect(budget.text).toContain("Avoid cartoon pets");
    expect(budget.text).toContain("server-verified state override it");
    expect(budget.text).toContain("Image model: nano-banana-2");
    expect(budget.text).toContain("shape:recent-ai");
    expect(budget.text).toContain("A candid live TV broadcast still for Argentina fans");
    expect(budget.text).toContain("gpt-image-2");
    expect(budget.text).toContain("1536");
    expect(budget.text).not.toContain("do-not-send-full-unselected-prompt");
    expect(budget.telemetry).toMatchObject({
      shapeCount: 3,
      selectedShapeCount: 1,
      taskSummaryCount: 1,
      recentStepCount: 1,
      truncated: false,
    });
    expect(budget.telemetry.estimatedInputTokens).toBeGreaterThan(0);
  });

  it("keeps current server state when project memory reaches its schema limit", () => {
    const budget = buildContextBudget({
      canvasContext: {
        ...emptyCanvasContext,
        shapes: [{ id: "selected", type: "image", x: 0, y: 0, w: 512, h: 512 }],
        selectedShapeIds: ["selected"],
      },
      taskSummaries: [
        {
          id: "server-task",
          type: "image_generate",
          status: "succeeded",
        },
      ],
      projectMemory: {
        summary: "s".repeat(2_000),
        decisions: Array.from({ length: 20 }, () => "d".repeat(300)),
        constraints: Array.from({ length: 20 }, () => "c".repeat(300)),
        openLoops: Array.from({ length: 20 }, () => "o".repeat(300)),
      },
    });

    expect(budget.text).toContain("selected");
    expect(budget.text).toContain("server-task");
    expect(budget.text).toContain("## Project Memory");
    expect(budget.text.length).toBeLessThanOrEqual(12_000);
  });

  it("writes ordered generation model allowlists into dynamic context", () => {
    const budget = buildContextBudget({
      canvasContext: emptyCanvasContext,
      modelPreferences: {
        imageModelIds: ["gpt-image-2", "midjourney-v8.2"],
        videoModelIds: ["seedance-2.0", "kling-v3-pro"],
      },
    });

    expect(budget.text).toContain("Allowed image models (ordered): gpt-image-2, midjourney-v8.2");
    expect(budget.text).toContain("Allowed video models (ordered): seedance-2.0, kling-v3-pro");
    expect(budget.text).toContain("generate_image.modelId may only use");
    expect(budget.text).toContain("generate_video.modelId may only use");
  });
});
