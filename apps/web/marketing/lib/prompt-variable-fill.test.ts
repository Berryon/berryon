import assert from "node:assert/strict";
import test from "node:test";
import {
  applyPromptVariableDefaults,
  applyPromptVariableValues,
  createPromptVariableInputId,
  getPromptVariableDefaultValues,
} from "./prompt-variable-fill";

test("fills matching prompt variables and leaves empty variables visible", () => {
  assert.equal(
    applyPromptVariableValues(
      "Generate a poster for [theme]. Keep [theme] readable for [audience].",
      {
        audience: "",
        theme: "a botanical serum launch",
      },
    ),
    "Generate a poster for a botanical serum launch. Keep a botanical serum launch readable for [audience].",
  );
});

test("matches normalized variables with inline hints", () => {
  assert.equal(
    applyPromptVariableValues("Create a page for [topic: short phrase].", {
      topic: "AI product photography",
    }),
    "Create a page for AI product photography.",
  );
});

test("materializes imported argument macro defaults before generation", () => {
  const prompt =
    'A studio ad for {argument name="brand name" default="REFRESH"} with {argument name="tagline text" default="ICE COLD"}.';

  assert.equal(applyPromptVariableDefaults(prompt), "A studio ad for REFRESH with ICE COLD.");
  assert.equal(
    applyPromptVariableValues(prompt, { "brand name": "BERRY POP" }),
    "A studio ad for BERRY POP with ICE COLD.",
  );
  assert.deepEqual(getPromptVariableDefaultValues(prompt), {
    "brand name": "REFRESH",
    "tagline text": "ICE COLD",
  });
});

test("materializes escaped argument macro defaults from JSON-looking prompts", () => {
  const prompt =
    '"text": "{argument name=\\"city name\\" default=\\"成都\\"} {argument name=\\"map title\\" default=\\"吃货暴走地图\\"}"';

  assert.equal(applyPromptVariableDefaults(prompt), '"text": "成都 吃货暴走地图"');
  assert.equal(
    applyPromptVariableValues(prompt, { "city name": "京都" }),
    '"text": "京都 吃货暴走地图"',
  );
});

test("creates stable variable input ids", () => {
  assert.equal(
    createPromptVariableInputId({
      pageSlug: "gpt-image-2",
      promptSlug: "archive-fitness-training-infographic-01",
      variable: "scene / content",
    }),
    "gpt-image-2-archive-fitness-training-infographic-01-scene-content-variable",
  );
});
