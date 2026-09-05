import assert from "node:assert/strict";
import test from "node:test";
import { gptImage2PilotAssets } from "./gpt-image-2-pilot-assets";

test("GPT Image 2 pilot assets retain unique tracked requests", () => {
  const assets = Object.values(gptImage2PilotAssets);
  assert.equal(assets.length, 2);
  assert.equal(new Set(assets.map((asset) => asset.requestId)).size, assets.length);
  assert.ok(assets.every((asset) => asset.src.startsWith("/prompts/real/")));
});
