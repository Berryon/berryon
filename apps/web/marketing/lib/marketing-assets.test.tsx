import assert from "node:assert/strict";
import { globSync } from "node:fs";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { CdnImage } from "../../src/components/common/cdn-image";
import { coreBrowserImageToolPages } from "../data/browser-image-tool-pages-core";
import { marketingAssetSrcSet, marketingAssets, marketingAssetUrl } from "./marketing-assets";

test("batch crop proof images resolve to compact CDN assets at their declared dimensions", () => {
  const proofs = coreBrowserImageToolPages.find((page) => page.kind === "crop")?.proofs ?? [];
  assert.equal(proofs.length, 2);
  assert.equal(new Set(proofs.map((proof) => proof.src)).size, proofs.length);
  for (const proof of proofs) {
    const asset = marketingAssets[proof.src];
    assert.ok(asset?.url.startsWith("https://img.berryon.ai/"));
    assert.deepEqual([asset.width, asset.height], [proof.width, proof.height]);
    assert.ok(asset.bytes < 200_000);
  }
});

test("marketing examples are published to R2 instead of shipped in public", () => {
  const files = globSync("**/*", { cwd: new URL("../../public/", import.meta.url) })
    .filter((file) => file.includes("/") && !/^(assets|fonts|animations)\//.test(file))
    .filter((file) => /\.(webp|png|jpe?g|avif|gif|svg|mp4|webm)$/i.test(file));
  assert.deepEqual(
    files,
    [],
    "Publish marketing media with publish-marketing-assets.ts, verify it, then archive the local files. See the Web AGENTS media checklist.",
  );
});

test("every published src and srcset candidate resolves to the exact manifest URL", () => {
  for (const [src, { url }] of Object.entries(marketingAssets)) {
    assert.equal(marketingAssetUrl(src), url, src);
    assert.equal(marketingAssetSrcSet(`${src} 2x`), `${url} 2x`, src);
  }
});

test("published media uses immutable CDN URLs in src and srcset without changing other URLs", () => {
  const src = "/photo-to-illustration/burano-original.webp";
  const result = "/photo-to-illustration/example-1.webp";
  const url = marketingAssets[src].url;
  assert.match(url, /^https:\/\/img\.berryon\.ai\/marketing\/seo\/[a-f0-9]{16}\//);
  assert.equal(marketingAssetUrl(src), url);
  for (const unchanged of [
    "/favicon.svg",
    "/future-image.webp",
    "blob:test",
    "data:image/png;base64,AAAA",
    "https://example.com/photo.webp",
  ]) {
    assert.equal(marketingAssetUrl(unchanged), unchanged);
  }
  const srcSet = `${src} 640w, ${result} 1280w`;
  assert.equal(marketingAssetSrcSet(srcSet), `${url} 640w, ${marketingAssetUrl(result)} 1280w`);
  assert.equal(
    marketingAssetSrcSet("data:image/png;base64,AAAA 1x"),
    "data:image/png;base64,AAAA 1x",
  );
  const html = renderToStaticMarkup(createElement(CdnImage, { src, srcSet, alt: "Artwork" }));
  assert.ok(html.includes(`src="${url}"`));
  assert.ok(html.includes(`srcSet="${marketingAssetSrcSet(srcSet)}"`));
  assert.ok(html.includes('crossorigin="anonymous"'));
});
