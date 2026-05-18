import assert from "node:assert/strict";
import test from "node:test";
import { isHomePromptDimensionsInvalid } from "./home-prompt-panel-utils";

test("home prompt dimensions allow GPT Image 2 auto without explicit width and height", () => {
  assert.equal(
    isHomePromptDimensionsInvalid({
      supportsCustomDimensions: true,
      aspectRatio: "auto",
    }),
    false,
  );
});

test("home prompt dimensions still validate concrete custom dimensions", () => {
  assert.equal(
    isHomePromptDimensionsInvalid({
      supportsCustomDimensions: true,
      aspectRatio: "1:1",
      width: 1024,
      height: 1024,
    }),
    false,
  );
  assert.equal(
    isHomePromptDimensionsInvalid({
      supportsCustomDimensions: true,
      aspectRatio: "1:1",
      width: 1000,
      height: 1024,
    }),
    true,
  );
});
