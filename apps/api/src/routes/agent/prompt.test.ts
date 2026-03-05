/**
 * Agent Prompt Builder Tests
 */

import { describe, expect, it } from "vitest";
import { buildMessages, buildSystemPrompt } from "./prompt";

const emptyCanvasContext = {
  shapes: [],
  selectedShapeIds: [],
  viewportBounds: { x: 0, y: 0, w: 1920, h: 1080 },
  characterCards: [],
};

describe("buildSystemPrompt", () => {
  it("should include role definition", () => {
    const prompt = buildSystemPrompt(emptyCanvasContext);
    expect(prompt).toContain("Berryon AI Assistant");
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

  it("should include character card details", () => {
    const ctx = {
      ...emptyCanvasContext,
      shapes: [],
      characterCards: [
        {
          id: "cc1",
          name: "Alice",
          description: "A young adventurer",
          tags: ["female", "warrior"],
          referenceImageUrls: ["https://example.com/ref1.png"],
        },
      ],
    };
    const prompt = buildSystemPrompt(ctx);
    expect(prompt).toContain("Character Cards");
    expect(prompt).toContain("Alice");
    expect(prompt).toContain("young adventurer");
    expect(prompt).toContain("female");
    expect(prompt).toContain("warrior");
    expect(prompt).toContain("Reference images: 1");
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
    expect(prompt).toContain("Available Actions");
    expect(prompt).toContain("create_character_card");
    expect(prompt).toContain("update_character_card");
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

  it("should not include Phase 1 constraints", () => {
    const prompt = buildSystemPrompt(emptyCanvasContext);
    expect(prompt).not.toContain("Phase 1");
    expect(prompt).not.toContain("coming soon");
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

  it("should include character card details in selected shapes", () => {
    const ctx = {
      ...emptyCanvasContext,
      shapes: [{ id: "shape:cc1", type: "character-card", x: 0, y: 0, w: 240, h: 320 }],
      selectedShapeIds: ["shape:cc1"],
      characterCards: [
        {
          id: "shape:cc1",
          name: "Alice",
          description: "A young adventurer",
          tags: ["female", "warrior"],
          referenceImageUrls: [],
        },
      ],
    };
    const messages = buildMessages([], "修改她的描述", ctx);
    expect(messages[0].content).toContain("[Selected:");
    expect(messages[0].content).toContain('name: "Alice"');
    expect(messages[0].content).toContain("young adventurer");
    expect(messages[0].content).toContain("female");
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
