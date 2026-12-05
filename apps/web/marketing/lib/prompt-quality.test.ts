import assert from "node:assert/strict";
import test from "node:test";
import {
  extractPromptVariableDescriptors,
  extractPromptVariables,
  getPromptQualityMeta,
  inferPromptLanguage,
} from "./prompt-quality";

test("infers prompt language from the actual prompt text", () => {
  assert.equal(inferPromptLanguage("Create a cinematic product hero image."), "en");
  assert.equal(inferPromptLanguage("生成一张适合小红书封面的护肤品海报。"), "zh");
  assert.equal(inferPromptLanguage("生成 premium skincare poster，保留中文标题。"), "mixed");
});

test("extracts reusable bracket variables without duplicates", () => {
  assert.deepEqual(
    extractPromptVariables(
      'Generate a poster for [theme: xxx]. Keep [theme] readable for [audience]. Ignore ["English", "中文"].',
    ),
    ["theme", "audience"],
  );

  assert.deepEqual(
    extractPromptVariables("Do not treat [English], [中文], or [00-05s] as variables."),
    [],
  );
});

test("extracts argument variables with defaults from imported prompt macros", () => {
  assert.deepEqual(
    extractPromptVariableDescriptors(
      'Hero label {argument name="brand name" default="REFRESH"} with {argument name="tagline text" default="ICE COLD"}.',
    ),
    [
      { defaultValue: "REFRESH", name: "brand name", syntax: "argument" },
      { defaultValue: "ICE COLD", name: "tagline text", syntax: "argument" },
    ],
  );

  assert.deepEqual(
    extractPromptVariables('{argument name="product" default="Galaxy S Series smartphone"}'),
    ["product"],
  );

  assert.deepEqual(
    extractPromptVariableDescriptors(
      '{argument name=\\"city name\\" default=\\"成都\\"} {argument name=\\"map title\\" default=\\"吃货暴走地图\\"}',
    ),
    [
      { defaultValue: "成都", name: "city name", syntax: "argument" },
      { defaultValue: "吃货暴走地图", name: "map title", syntax: "argument" },
    ],
  );
});

test("classifies template prompts separately from ready prompts", () => {
  assert.deepEqual(getPromptQualityMeta("Generate a high-design poster for [theme]."), {
    language: "en",
    languageLabel: "English",
    mode: "template",
    modeLabel: "Template prompt",
    variables: ["theme"],
  });

  assert.equal(
    getPromptQualityMeta("Create a premium studio product photo.").modeLabel,
    "Ready prompt",
  );
});
