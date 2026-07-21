import { describe, expect, it } from "vitest";
import { toAnthropicTools } from "./anthropic-tools";

describe("toAnthropicTools", () => {
  it("maps neutral field names and strict schema exactly once", () => {
    expect(
      toAnthropicTools([
        {
          name: "move_shape",
          description: "Move a shape",
          inputSchema: {
            type: "object",
            properties: { shapeId: { type: "string" } },
            required: ["shapeId"],
            additionalProperties: false,
          },
        },
      ]),
    ).toEqual([
      {
        name: "move_shape",
        description: "Move a shape",
        strict: true,
        input_schema: {
          type: "object",
          properties: { shapeId: { type: "string" } },
          required: ["shapeId"],
          additionalProperties: false,
        },
      },
    ]);
  });
});
