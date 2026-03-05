/**
 * Agent Action Schema Tests
 * Validates parsing for each action type and the combined response schema
 */

import { agentActionSchema, agentResponseSchema } from "@repo/shared";
import { describe, expect, it } from "vitest";

describe("agentActionSchema", () => {
  it("should parse message action", () => {
    const result = agentActionSchema.safeParse({ _type: "message", text: "Hello" });
    expect(result.success).toBe(true);
    expect(result.data).toEqual({ _type: "message", text: "Hello" });
  });

  it("should parse create_character_card with all fields", () => {
    const input = {
      _type: "create_character_card",
      name: "Alice",
      description: "A young adventurer",
      tags: ["female", "warrior"],
      position: { x: 100, y: 200 },
    };
    const result = agentActionSchema.safeParse(input);
    expect(result.success).toBe(true);
    expect(result.data).toEqual(input);
  });

  it("should parse create_character_card with only name", () => {
    const result = agentActionSchema.safeParse({
      _type: "create_character_card",
      name: "Bob",
    });
    expect(result.success).toBe(true);
  });

  it("should parse update_character_card", () => {
    const result = agentActionSchema.safeParse({
      _type: "update_character_card",
      shapeId: "shape:abc",
      name: "New Name",
      description: "Updated desc",
      tags: ["new-tag"],
    });
    expect(result.success).toBe(true);
  });

  it("should parse update_character_card with partial fields", () => {
    const result = agentActionSchema.safeParse({
      _type: "update_character_card",
      shapeId: "shape:abc",
      description: "Only description updated",
    });
    expect(result.success).toBe(true);
  });

  it("should parse move_shape", () => {
    const result = agentActionSchema.safeParse({
      _type: "move_shape",
      shapeId: "shape:abc",
      x: 500,
      y: 300,
    });
    expect(result.success).toBe(true);
  });

  it("should parse delete_shape", () => {
    const result = agentActionSchema.safeParse({
      _type: "delete_shape",
      shapeId: "shape:abc",
    });
    expect(result.success).toBe(true);
  });

  it("should parse select_shape", () => {
    const result = agentActionSchema.safeParse({
      _type: "select_shape",
      shapeIds: ["shape:a", "shape:b"],
    });
    expect(result.success).toBe(true);
  });

  it("should reject invalid _type", () => {
    const result = agentActionSchema.safeParse({
      _type: "unknown_action",
      foo: "bar",
    });
    expect(result.success).toBe(false);
  });

  it("should reject message action without text", () => {
    const result = agentActionSchema.safeParse({ _type: "message" });
    expect(result.success).toBe(false);
  });

  it("should reject move_shape without coordinates", () => {
    const result = agentActionSchema.safeParse({
      _type: "move_shape",
      shapeId: "shape:abc",
    });
    expect(result.success).toBe(false);
  });

  it("should parse arrange_shapes with grid layout and positions", () => {
    const input = {
      _type: "arrange_shapes",
      layout: "grid",
      positions: [
        { shapeId: "shape:a", x: 0, y: 0 },
        { shapeId: "shape:b", x: 300, y: 0 },
        { shapeId: "shape:c", x: 0, y: 300 },
      ],
    };
    const result = agentActionSchema.safeParse(input);
    expect(result.success).toBe(true);
    expect(result.data).toEqual(input);
  });

  it("should parse arrange_shapes with optional gap", () => {
    const result = agentActionSchema.safeParse({
      _type: "arrange_shapes",
      layout: "row",
      positions: [{ shapeId: "shape:a", x: 0, y: 0 }],
      gap: 50,
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data._type).toBe("arrange_shapes");
    }
  });

  it("should reject arrange_shapes without positions", () => {
    const result = agentActionSchema.safeParse({
      _type: "arrange_shapes",
      layout: "row",
    });
    expect(result.success).toBe(false);
  });

  it("should reject arrange_shapes with invalid layout", () => {
    const result = agentActionSchema.safeParse({
      _type: "arrange_shapes",
      layout: "diagonal",
      positions: [{ shapeId: "shape:a", x: 0, y: 0 }],
    });
    expect(result.success).toBe(false);
  });

  it("should parse generate_video with all fields", () => {
    const input = {
      _type: "generate_video",
      prompt: "A sunset over the ocean",
      aspectRatio: "16:9",
      duration: 8,
      position: { x: 100, y: 200 },
    };
    const result = agentActionSchema.safeParse(input);
    expect(result.success).toBe(true);
    expect(result.data).toEqual(input);
  });

  it("should parse generate_video with only prompt", () => {
    const result = agentActionSchema.safeParse({
      _type: "generate_video",
      prompt: "A cat playing piano",
    });
    expect(result.success).toBe(true);
  });

  it("should reject generate_video with invalid aspectRatio", () => {
    const result = agentActionSchema.safeParse({
      _type: "generate_video",
      prompt: "test",
      aspectRatio: "4:3",
    });
    expect(result.success).toBe(false);
  });

  it("should reject generate_video with invalid duration", () => {
    const result = agentActionSchema.safeParse({
      _type: "generate_video",
      prompt: "test",
      duration: 10,
    });
    expect(result.success).toBe(false);
  });
});

describe("agentResponseSchema", () => {
  it("should parse response with multiple actions and done=true", () => {
    const result = agentResponseSchema.safeParse({
      actions: [
        { _type: "message", text: "Creating a character card for you." },
        {
          _type: "create_character_card_with_image",
          name: "Alice",
          imagePrompt: "young adventurer girl",
        },
      ],
      done: true,
    });
    expect(result.success).toBe(true);
    expect(result.data?.actions).toHaveLength(2);
    expect(result.data?.done).toBe(true);
  });

  it("should parse response with done=false", () => {
    const result = agentResponseSchema.safeParse({
      actions: [{ _type: "message", text: "Working on it..." }],
      done: false,
    });
    expect(result.success).toBe(true);
    expect(result.data?.done).toBe(false);
  });

  it("should parse response with empty actions array", () => {
    const result = agentResponseSchema.safeParse({ actions: [], done: true });
    expect(result.success).toBe(true);
  });

  it("should reject response without actions field", () => {
    const result = agentResponseSchema.safeParse({ done: true });
    expect(result.success).toBe(false);
  });

  it("should parse response with arrange_shapes action", () => {
    const result = agentResponseSchema.safeParse({
      actions: [
        { _type: "message", text: "好的，帮你排成一行。" },
        {
          _type: "arrange_shapes",
          layout: "row",
          positions: [
            { shapeId: "shape:a", x: 0, y: 0 },
            { shapeId: "shape:b", x: 300, y: 0 },
          ],
          gap: 30,
        },
      ],
      done: true,
    });
    expect(result.success).toBe(true);
    expect(result.data?.actions).toHaveLength(2);
  });

  it("should parse response with generate_video action", () => {
    const result = agentResponseSchema.safeParse({
      actions: [
        { _type: "message", text: "好的，正在生成视频。" },
        { _type: "generate_video", prompt: "A sunset over the ocean", duration: 8 },
      ],
      done: true,
    });
    expect(result.success).toBe(true);
    expect(result.data?.actions).toHaveLength(2);
  });

  it("should accept response without done field (optional)", () => {
    const result = agentResponseSchema.safeParse({
      actions: [{ _type: "message", text: "Hello" }],
    });
    expect(result.success).toBe(true);
    expect(result.data?.done).toBeUndefined();
  });
});
