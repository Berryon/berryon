/**
 * Agent Prompt Builder Tests
 */

import { describe, expect, it } from "vitest";
import {
  buildContextBudget,
  buildDynamicSystemBlock,
  buildMessages,
  buildSystemPrompt,
} from "./prompt";

const emptyCanvasContext = {
  shapes: [],
  selectedShapeIds: [],
  viewportBounds: { x: 0, y: 0, w: 1920, h: 1080 },
};

const brandContext = {
  brandName: "Nova Labs",
  positioning: "Premium AI workspace for visual directors",
  audience: "Design teams",
  keywords: ["cinematic", "precise"],
  styleSummary: "Dark cinematic workstation with restrained contrast",
  colors: [
    { name: "Void", hex: "#09090B", usage: "background" },
    { name: "Signal", hex: "#FAFAFA", usage: "foreground" },
  ],
  typography: {
    fontFamilies: ["Inter", "Suisse Intl"],
    personality: "clean, editorial, technical",
    hierarchyNotes: "Use compact command surfaces",
    headlineFont: "Inter Display",
    bodyFont: "Inter",
    numericFont: "Inter",
  },
  graphicLanguage: {
    shapes: ["thin rectangles", "precise frames"],
    iconStyle: "linear system icons",
    textureNotes: "subtle glass and metal",
    illustrationStyle: "minimal technical diagrams",
  },
  layoutSystem: {
    preferredFormats: ["16:9 hero", "9:16 short video"],
    composition: "dense workstation layout with disciplined whitespace",
    density: "medium",
    logoPlacement: "top left or closing frame",
  },
  voice: {
    tone: ["precise", "direct"],
    commonWords: ["control", "cinematic"],
    forbiddenWords: ["cute"],
    headlineStyle: "short confident headlines",
    ctaStyle: "direct action labels",
  },
  references: [
    {
      id: "logo-ref",
      type: "logo" as const,
      url: "data:image/png;base64,abc",
      note: "Primary logo",
      useAsGenerationReference: true,
    },
  ],
  mustUse: ["thin borders", "frosted glass"],
  avoid: ["playful gradients", "oversized cards"],
  priorityRules: ["preserve brand contrast before decorative effects"],
  agentSummary: {
    promptPrefix:
      "Brand style: black and white cinematic workstation, precise UI chrome. data:image/png;base64,ghi",
    referenceStrategy:
      "Use references as mood and composition guidance, not literal copies. data:image/png;base64,def",
    negativePrompt: "cute stickers data:image/png;base64,jkl",
    missingInfoPolicy: "Ask only when the output format is unclear.",
    updatedAt: "2026-05-12T00:00:00.000Z",
  },
};

const moodboardContext = {
  id: "11111111-1111-4111-8111-111111111111",
  name: "Editorial Glass",
  styleSummary: "Soft daylight, reflective glass, restrained palette. data:image/png;base64,abc",
  referenceImages: [
    "https://img.berryon.art/mood-reference-1.png",
    "https://img.berryon.art/mood-reference-2.png",
  ],
};

describe("buildSystemPrompt", () => {
  it("should include role definition", () => {
    const prompt = buildSystemPrompt(emptyCanvasContext);
    expect(prompt).toContain("Berryon AI");
    expect(prompt).toContain("Chinese");
  });

  it("should indicate empty canvas when no shapes", () => {
    const prompt = buildSystemPrompt(emptyCanvasContext);
    expect(prompt).toContain("canvas is empty");
  });

  it("should summarize shapes with type counts", () => {
    const ctx = {
      ...emptyCanvasContext,
      shapes: [
        { id: "s1", type: "image", x: 100, y: 200, w: 300, h: 400 },
        { id: "s2", type: "image", x: 500, y: 200, w: 300, h: 400 },
        { id: "s3", type: "character-card", x: 0, y: 0, w: 240, h: 320 },
      ],
    };
    const prompt = buildSystemPrompt(ctx);
    expect(prompt).toContain("3 shapes");
    expect(prompt).toContain("2 image");
    expect(prompt).toContain("1 character-card");
  });

  it("should include shape positions and sizes", () => {
    const ctx = {
      ...emptyCanvasContext,
      shapes: [{ id: "s1", type: "image", x: 100, y: 200, w: 300, h: 400 }],
    };
    const prompt = buildSystemPrompt(ctx);
    expect(prompt).toContain("[s1]");
    expect(prompt).toContain("(100, 200)");
    expect(prompt).toContain("300x400");
  });

  it("should include shape props when present", () => {
    const ctx = {
      ...emptyCanvasContext,
      shapes: [
        {
          id: "s1",
          type: "image",
          x: 0,
          y: 0,
          w: 100,
          h: 100,
          props: { assetUrl: "https://example.com/img.png" },
        },
      ],
    };
    const prompt = buildSystemPrompt(ctx);
    expect(prompt).toContain("assetUrl");
  });

  it("should include selected shape IDs", () => {
    const ctx = {
      ...emptyCanvasContext,
      selectedShapeIds: ["s1", "s2"],
    };
    const prompt = buildSystemPrompt(ctx);
    expect(prompt).toContain("Selected Elements");
    expect(prompt).toContain("s1");
    expect(prompt).toContain("s2");
  });

  it("should include available actions", () => {
    const prompt = buildSystemPrompt(emptyCanvasContext);
    expect(prompt).toContain("Response Format");
    expect(prompt).toContain("create_character");
    expect(prompt).toContain("move_shape");
    expect(prompt).toContain("delete_shape");
    expect(prompt).toContain("select_shape");
    expect(prompt).toContain("message");
  });

  it("should include behavior rules", () => {
    const prompt = buildSystemPrompt(emptyCanvasContext);
    expect(prompt).toContain("Behavior Rules");
    expect(prompt).toContain("shape IDs");
    expect(prompt).toContain("Chinese");
  });

  it("requires message text whenever the assistant calls a tool", () => {
    const prompt = buildSystemPrompt(emptyCanvasContext);

    expect(prompt).toContain("Never return a tool call by itself");
    expect(prompt).toContain("<message>我会生成一张产品主视觉。</message>");
    expect(prompt).toContain("then call generate_image");
    expect(prompt).toContain("then call delete_shape");
    expect(prompt).toContain("This also applies after receiving tool_result");
    expect(prompt).toContain(
      "Advice, critique, planning, and visual direction requests are chat-only",
    );
    expect(prompt).toContain("Silent tool calls are invalid");
  });

  it("should not include Phase 1 constraints", () => {
    const prompt = buildSystemPrompt(emptyCanvasContext);
    expect(prompt).not.toContain("Phase 1");
    expect(prompt).not.toContain("coming soon");
  });

  it("should include dynamic brand context guidance when provided", () => {
    const prompt = buildSystemPrompt(emptyCanvasContext, brandContext);

    expect(prompt).toContain("Brand Context");
    expect(prompt).toContain("Nova Labs");
    expect(prompt).toContain("Premium AI workspace for visual directors");
    expect(prompt).toContain("#09090B");
    expect(prompt).toContain("#FAFAFA");
    expect(prompt).toContain("Inter");
    expect(prompt).toContain("dense workstation layout");
    expect(prompt).toContain("short confident headlines");
    expect(prompt).toContain("thin borders");
    expect(prompt).toContain("playful gradients");
    expect(prompt).toContain("Visual references: logo: Primary logo");
    expect(prompt).not.toContain("base64,abc");
    expect(prompt).not.toContain("base64,def");
    expect(prompt).not.toContain("base64,ghi");
    expect(prompt).not.toContain("base64,jkl");
    expect(prompt).toContain("Use references as mood and composition guidance");
    expect(prompt).toContain("Brand style: black and white cinematic workstation");
    expect(prompt).toContain("Do not repeat large brand settings");
    expect(prompt).toContain("prioritize the user's explicit request");
  });

  it("should include request model preferences in dynamic context", () => {
    const block = buildDynamicSystemBlock(emptyCanvasContext, undefined, {
      imageModelId: "nano-banana-2",
      videoModelId: "seedance-2.0",
    });

    expect(block.text).toContain("Model Preferences");
    expect(block.text).toContain("Image model: nano-banana-2");
    expect(block.text).toContain("Video model: seedance-2.0");
  });

  it("should include dynamic moodboard context guidance when provided", () => {
    const prompt = buildSystemPrompt(emptyCanvasContext, undefined, undefined, moodboardContext);

    expect(prompt).toContain("Moodboard Context");
    expect(prompt).toContain('moodboard "Editorial Glass"');
    expect(prompt).toContain("Soft daylight, reflective glass, restrained palette.");
    expect(prompt).toContain("Reference image count: 2");
    expect(prompt).toContain("loose visual taste");
    expect(prompt).toContain("backend will attach available moodboard references");
    expect(prompt).not.toContain("base64,abc");
  });
});

describe("buildMessages", () => {
  it("should include current message with canvas context note", () => {
    const messages = buildMessages([], "Hello!", emptyCanvasContext);
    expect(messages).toHaveLength(1);
    expect(messages[0].role).toBe("user");
    expect(messages[0].content).toContain("Hello!");
    expect(messages[0].content).toContain("[Canvas: empty]");
  });

  it("should include canvas shape count in context note", () => {
    const ctx = {
      ...emptyCanvasContext,
      shapes: [
        { id: "s1", type: "image", x: 0, y: 0, w: 100, h: 100 },
        { id: "s2", type: "text", x: 200, y: 200, w: 100, h: 50 },
      ],
    };
    const messages = buildMessages([], "What's on my canvas?", ctx);
    expect(messages[0].content).toContain("[Canvas: 2 shapes on canvas]");
  });

  it("should prepend chat history before current message", () => {
    const history = [
      { role: "user" as const, content: "Hi" },
      { role: "assistant" as const, content: "Hello!" },
    ];
    const messages = buildMessages(history, "What do you see?", emptyCanvasContext);
    expect(messages).toHaveLength(3);
    expect(messages[0]).toEqual({ role: "user", content: "Hi" });
    expect(messages[1]).toEqual({ role: "assistant", content: "Hello!" });
    expect(messages[2].role).toBe("user");
    expect(messages[2].content).toContain("What do you see?");
  });

  it("should include selected shape details in user message", () => {
    const ctx = {
      ...emptyCanvasContext,
      shapes: [
        {
          id: "shape:img1",
          type: "image",
          x: 0,
          y: 0,
          w: 300,
          h: 400,
          props: { assetUrl: "https://example.com/img.png" },
        },
      ],
      selectedShapeIds: ["shape:img1"],
    };
    const messages = buildMessages([], "移动这个", ctx);
    expect(messages[0].content).toContain("[Selected:");
    expect(messages[0].content).toContain("shape:img1");
    expect(messages[0].content).toContain("image");
    expect(messages[0].content).toContain("300x400");
  });

  it("should not include selection note when nothing is selected", () => {
    const messages = buildMessages([], "Hello", emptyCanvasContext);
    expect(messages[0].content).not.toContain("[Selected:");
  });

  it("should limit chat history to last 20 messages", () => {
    const history = Array.from({ length: 30 }, (_, i) => ({
      role: (i % 2 === 0 ? "user" : "assistant") as "user" | "assistant",
      content: `Message ${i}`,
    }));
    const messages = buildMessages(history, "Latest", emptyCanvasContext);
    // 20 from history + 1 current = 21
    expect(messages).toHaveLength(21);
    // First message should be from the tail (index 10), not index 0
    expect(messages[0].content).toBe("Message 10");
  });
});

describe("buildContextBudget", () => {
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
        ],
        selectedShapeIds: ["shape:selected-image"],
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
      },
      brandContext,
      modelPreferences: { imageModelId: "nano-banana-2" },
      recentSteps: [
        {
          turnIndex: 2,
          stopReason: "tool_use",
          summary: "Generated one product hero image.",
          toolNames: ["generate_image"],
        },
      ],
      maxContextChars: 1800,
    });

    expect(budget.text.length).toBeLessThanOrEqual(1800);
    expect(budget.text).toContain("## Context Budget");
    expect(budget.text).toContain("## Selected Objects");
    expect(budget.text).toContain("shape:selected-image");
    expect(budget.text).toContain("selected product hero");
    expect(budget.text).toContain("## Task Summaries");
    expect(budget.text).toContain("task:1");
    expect(budget.text).toContain("## Recent Steps");
    expect(budget.text).toContain("turn 2");
    expect(budget.text).toContain("generate_image");
    expect(budget.text).toContain("## Brand Context");
    expect(budget.text).toContain("Nova Labs");
    expect(budget.text).toContain("Image model: nano-banana-2");
    expect(budget.text).not.toContain("do-not-send-full-unselected-prompt");
    expect(budget.telemetry).toMatchObject({
      shapeCount: 2,
      selectedShapeCount: 1,
      taskSummaryCount: 1,
      recentStepCount: 1,
      truncated: false,
    });
    expect(budget.telemetry.estimatedInputTokens).toBeGreaterThan(0);
  });
});
