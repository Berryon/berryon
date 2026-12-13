import assert from "node:assert/strict";
import test from "node:test";
import { publicMediaAssets } from "@repo/shared";
import { skillPreviewMedia } from "./skill-preview-media";

const alt = { en: "Product", "zh-CN": "商品" };
const input = {
  kind: "input" as const,
  slot: "photo",
  assetKey: Object.keys(publicMediaAssets)[0],
  alt,
};

test("shows the entire output set in catalog order, including repeated slots", () => {
  const outputs = Array.from({ length: 6 }, (_, n) => ({
    kind: "output" as const,
    slot: "item",
    assetKey: `/skill-samples/item-${n}.webp`,
    alt,
  }));
  const media = skillPreviewMedia({ samples: [input, ...outputs], cover: null });
  assert.deepEqual(
    media.map((sample) => sample.src),
    outputs.map((sample) => sample.assetKey),
  );
});

test("uses the input or cover if results are unavailable, never arbitrary URLs", () => {
  const invalid = [
    "https://invalid.example/art.webp",
    "/skill-samples/../account",
    "/unknown.webp",
  ].map((assetKey) => ({ ...input, kind: "output" as const, assetKey }));
  const cover = { assetKey: input.assetKey, alt };
  assert.equal(skillPreviewMedia({ samples: [...invalid, input], cover })[0]?.kind, "input");
  assert.equal(
    skillPreviewMedia({ samples: invalid, cover })[0]?.src,
    publicMediaAssets[input.assetKey].url,
  );
  assert.deepEqual(skillPreviewMedia({ samples: invalid, cover: null }), []);
});

test("appends short skill version to bundled sample URLs while leaving CDN assets untouched", () => {
  const output = {
    kind: "output" as const,
    slot: "cover",
    assetKey: "/skill-samples/cover.webp",
    alt,
  };
  assert.deepEqual(
    skillPreviewMedia({
      version: "a20a5cd94fcf06f4",
      samples: [input, output],
      cover: null,
    }).map((sample) => sample.src),
    ["/skill-samples/cover.webp?v=a20a5cd9"],
  );
  assert.equal(
    skillPreviewMedia({
      version: "a20a5cd94fcf06f4",
      samples: [input],
      cover: null,
    })[0]?.src,
    publicMediaAssets[input.assetKey].url,
  );
});
