import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { marketingAssetUrl } from "../../../marketing/lib/marketing-assets";
import { LayerizeExampleCard, LayerizeProofStrip, layerizeManifest } from "./layerize-example";

test("hero source supplies larger native responsive candidates for the full-width mobile layout", () => {
  const example = layerizeManifest[0];
  assert.ok(example);
  const originalData = JSON.stringify(example);
  const html = renderToStaticMarkup(
    createElement(LayerizeProofStrip, {
      example,
      labels: { source: "Original", layers: "Layers", background: "Background" },
    }),
  );
  const images = html.match(/<img\b[^>]*>/g) ?? [];
  const foregroundCount = Math.min(4, Math.max(0, example.layers.length - 1));
  assert.equal(images.length, foregroundCount + 2);
  const source = images[0] ?? "";
  if (example.sourceWidth > 640) {
    assert.match(source, /srcSet="[^"]*width=640,fit=scale-down[^ ]* 640w/);
  }
  if (example.sourceWidth > 1280) {
    assert.match(source, /width=1280,fit=scale-down[^ ]* 1280w/);
  }
  assert.ok(source.includes(`${marketingAssetUrl(example.source)} ${example.sourceWidth}w`));
  assert.match(source, /sizes="\(min-width: 1024px\) 216px, calc\(100vw - 64px\)"/);
  assert.match(source, /fetchPriority="high"/);
  for (const layer of images.slice(1, 1 + foregroundCount)) {
    assert.match(layer, /width=640,fit=scale-down/);
    assert.doesNotMatch(layer, /fit=crop|height=640/);
    assert.match(layer, /crossorigin="anonymous"/);
  }
  assert.equal(JSON.stringify(example), originalData);
});

test("every example uses unique responsive widths no larger than its original", () => {
  for (const example of layerizeManifest) {
    const hero = renderToStaticMarkup(
      createElement(LayerizeProofStrip, {
        example,
        labels: { source: "Original", layers: "Layers", background: "Background" },
      }),
    );
    const card = renderToStaticMarkup(createElement(LayerizeExampleCard, { example }));
    for (const html of [hero, card]) {
      const source = html.match(/<img\b[^>]*>/)?.[0] ?? "";
      const srcSet = source.match(/srcSet="([^"]+)"/)?.[1] ?? "";
      const widths = Array.from(srcSet.matchAll(/ (\d+)w/g), (match) => Number(match[1]));
      assert.deepEqual(
        widths,
        [640, 1280].filter((width) => width < example.sourceWidth).concat(example.sourceWidth),
      );
      assert.equal(new Set(widths).size, widths.length);
      assert.ok(srcSet.endsWith(`${marketingAssetUrl(example.source)} ${example.sourceWidth}w`));
    }
  }
});

test("example cards optimize all image displays while preserving loading, geometry and originals", () => {
  const example = layerizeManifest[0];
  assert.ok(example);
  const originalData = JSON.stringify(example);
  for (const eager of [false, true]) {
    const html = renderToStaticMarkup(createElement(LayerizeExampleCard, { example, eager }));
    const images = html.match(/<img\b[^>]*>/g) ?? [];
    assert.equal(images.length, example.layers.length + 1);
    const source = images[0] ?? "";
    assert.match(
      source,
      /src="https:\/\/img\.berryon\.art\/cdn-cgi\/image\/width=640,fit=scale-down/,
    );
    assert.match(source, /sizes="\(min-width: 1024px\) 560px, calc\(100vw - 72px\)"/);
    assert.ok(source.includes(`loading="${eager ? "eager" : "lazy"}"`));
    for (const layer of images.slice(1, -1)) {
      assert.match(layer, /width=640,fit=scale-down/);
      assert.doesNotMatch(layer, /fit=crop|height=640/);
      assert.match(layer, /object-contain/);
    }
    assert.match(images.at(-1) ?? "", /width=1280,fit=scale-down/);
    for (const layer of images.slice(1)) assert.match(layer, /loading="lazy"/);
    for (const image of images) {
      assert.match(image, /decoding="async"/);
      assert.match(image, /crossorigin="anonymous"/);
    }
  }
  assert.equal(JSON.stringify(example), originalData);
});
