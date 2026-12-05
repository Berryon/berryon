import { describe, expect, it } from "vitest";
import { parseGenerationExecutionSpec, readGenerationExecutionSpec } from "./execution-spec";

describe("generation execution spec", () => {
  it("accepts an opaque provider request behind a stable adapter", () => {
    expect(
      parseGenerationExecutionSpec({
        version: 1,
        adapterKind: "apimart-image",
        endpoint: "v1/images/generations",
        input: { model: "future-model", prompt: "hello" },
      }),
    ).toMatchObject({ adapterKind: "apimart-image", input: { model: "future-model" } });
  });

  it("keeps the runtime endpoint on the adapter protocol", () => {
    expect(() =>
      parseGenerationExecutionSpec({
        version: 1,
        adapterKind: "apimart-image",
        endpoint: "https://example.com/steal",
        input: {},
      }),
    ).toThrow("invalid generation provider endpoint");
    expect(() =>
      parseGenerationExecutionSpec({
        version: 1,
        adapterKind: "fal-image",
        endpoint: "../admin",
        input: {},
      }),
    ).toThrow("invalid generation provider endpoint");
  });

  it("returns null only when the payload predates execution specs", () => {
    expect(readGenerationExecutionSpec({ operation: "generate", payload: {} })).toBeNull();
    expect(() => readGenerationExecutionSpec({ executionSpec: { version: 2 } })).toThrow();
  });
});
