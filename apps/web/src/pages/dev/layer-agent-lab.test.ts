import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";

test("Layer Agent Lab displays actual GPT-5.6 Responses image calls", () => {
  const source = readFileSync(resolve(import.meta.dirname, "layer-agent-lab.tsx"), "utf8");
  const result = readFileSync(resolve(import.meta.dirname, "layer-agent-lab-result.tsx"), "utf8");

  assert.match(source, /api\.api\.dev\["layer-agent-lab"\]\.run\.\$post/);
  assert.match(source, /separate-calls/);
  assert.match(source, /sprite-sheet/);
  assert.match(result, /image_generation_call/);
  assert.match(result, /revisedPrompt/);
});

test("App mounts Layer Agent Lab only behind dev or test mode", () => {
  const source = readFileSync(resolve(import.meta.dirname, "../../App.tsx"), "utf8");

  assert.match(source, /LayerAgentLabPage/);
  assert.match(source, /\/dev\/layer-agent-lab/);
  assert.match(source, /import\.meta\.env\.DEV \|\| import\.meta\.env\.MODE === "test"/);
});
