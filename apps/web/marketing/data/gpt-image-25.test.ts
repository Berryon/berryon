import assert from "node:assert/strict";
import test from "node:test";
import { marketingAssets } from "../lib/marketing-assets";
import { gpt25Asset, gpt25Examples, gpt25ShowcaseExamples } from "./gpt-image-25";
import { gpt25ShowcaseCopy } from "./locales/gpt-image-25-showcase";

test("GPT Image 2.5 examples have published images, complete translations and a valid edit chain", () => {
  const examples = [...gpt25Examples.slice(0, 2), ...gpt25ShowcaseExamples];
  assert.equal(new Set(examples.map((example) => example.id)).size, examples.length);
  const priorOutputs = new Set<string>();
  for (const example of examples) {
    const asset = marketingAssets[gpt25Asset(example.after)];
    assert.ok(asset?.url.startsWith("https://img.berryon.art/"), example.id);
    assert.equal(asset.contentType, "image/webp");
    assert.ok(asset.bytes < 200_000, example.id);
    assert.equal(asset.width, 1024);
    assert.equal(asset.height, 1024);
    if (example.before && example.id !== "lamp") assert.ok(priorOutputs.has(example.before));
    priorOutputs.add(example.after);
  }
  for (const copy of Object.values(gpt25ShowcaseCopy)) {
    for (const items of [copy.names, copy.notes, copy.alts]) {
      assert.equal(items.length, gpt25ShowcaseExamples.length);
      assert.ok(items.every((text) => text.trim().length > 0));
    }
    assert.equal(copy.nav.length, 4);
    assert.equal(copy.editSteps.length, 3);
    assert.equal(copy.editAlts.length, 3);
  }
});
