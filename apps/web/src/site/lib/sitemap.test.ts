import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";

test("sitemap keeps canonical pages but excludes English-only locale copies and noindex pages", () => {
  const directory = mkdtempSync(path.join(tmpdir(), "berryon-sitemap-"));
  try {
    mkdirSync(path.join(directory, "scripts"));
    const script = path.join(directory, "scripts/generate-sitemap.mjs");
    copyFileSync(new URL("../../../scripts/generate-sitemap.mjs", import.meta.url), script);
    mkdirSync(path.join(directory, "src/site/lib"), { recursive: true });
    for (const file of ["routes.ts", "sitemap-xml.ts"]) {
      copyFileSync(
        new URL(`./${file}`, import.meta.url),
        path.join(directory, "src/site/lib", file),
      );
    }
    const output = path.join(directory, "build/client");
    for (const [route, canonical, robots, image] of [
      ["", "", "", ""],
      [
        "batch-image-cropper",
        "/batch-image-cropper",
        "",
        '<meta property="og:image" content="https://cdn.berryon.ai/example-cropper.webp"><title>Batch Image Cropper | Berryon</title>',
      ],
      [
        "ai-logo-generator",
        "/ai-logo-generator",
        "",
        '<meta property="og:image" content="https://img.berryon.ai/logo-after.svg"><title>AI Logo Generator | Berryon</title>',
      ],
      [
        "kling-4-0",
        "/kling-4-0",
        "",
        '<meta property="og:image" content="https://static-36.klingai-cdn-aws.com/example.jpg"><title>Kling 4.0 | Berryon</title>',
      ],
      ["ja/batch-image-cropper", "/batch-image-cropper", "", ""],
      ["zh-CN/batch-image-cropper", "/batch-image-cropper", "", ""],
      ["ko/batch-image-cropper", "/batch-image-cropper", "", ""],
      ["ja/ai-character-sheet-generator", "/ja/ai-character-sheet-generator", "", ""],
      [
        "photo-to-cartoon",
        "/photo-to-cartoon",
        '<meta name="robots" content="noindex,nofollow">',
        "",
      ],
      [
        "zh-CN/photo-to-cartoon",
        "/zh-CN/photo-to-cartoon",
        '<meta name="robots" content="noindex,nofollow">',
        "",
      ],
      ["login", "/login", '<meta name="robots" content="noindex,nofollow">', ""],
      ["blog", "/blog", "", ""],
      [
        "blog/canvas-guide",
        "/blog/canvas-guide",
        "",
        '<meta property="og:image" content="https://img.berryon.ai/canvas.webp"><title>Canvas &amp; Agent | Berryon</title><script type="application/ld+json">{"datePublished":"2026-11-01","dateModified":"2026-11-18"}</script>',
      ],
    ]) {
      mkdirSync(path.join(output, route), { recursive: true });
      writeFileSync(
        path.join(output, route, "index.html"),
        `<html><head><link rel="canonical" href="https://berryon.ai${canonical}">${robots}${image}</head></html>`,
      );
    }
    execFileSync(process.execPath, [script]);
    const sitemap = readFileSync(path.join(output, "sitemap-0.xml"), "utf8");
    const sitemapIndex = readFileSync(path.join(output, "sitemap-index.xml"), "utf8");
    assert.match(sitemapIndex, /<loc>https:\/\/berryon\.ai\/sitemap-0\.xml<\/loc>/);
    const robots = readFileSync(new URL("../../../public/robots.txt", import.meta.url), "utf8");
    assert.match(robots, /Sitemap: https:\/\/berryon\.ai\/sitemap-index\.xml/);
    assert.deepEqual(
      [...sitemap.matchAll(/<url><loc>(.*?)<\/loc>/g)].map((match) => match[1]),
      [
        "https://berryon.ai",
        "https://berryon.ai/ai-logo-generator",
        "https://berryon.ai/batch-image-cropper",
        "https://berryon.ai/blog",
        "https://berryon.ai/blog/canvas-guide",
        "https://berryon.ai/ja/ai-character-sheet-generator",
        "https://berryon.ai/kling-4-0",
      ],
    );
    assert.match(sitemap, /xmlns:image="http:\/\/www\.google\.com\/schemas\/sitemap-image\/1\.1"/);
    assert.match(
      sitemap,
      /<image:image><image:loc>https:\/\/cdn\.berryon\.ai\/example-cropper\.webp<\/image:loc><image:title>Batch Image Cropper \| Berryon<\/image:title><\/image:image>/,
    );
    assert.doesNotMatch(sitemap, /klingai-cdn-aws\.com/);
    assert.doesNotMatch(sitemap, /logo-after\.svg/);
    assert.equal([...sitemap.matchAll(/<image:loc>/g)].length, 2);
    assert.match(
      sitemap,
      /<loc>https:\/\/berryon\.ai\/blog\/canvas-guide<\/loc><lastmod>2026-11-18<\/lastmod><image:image>/,
    );
    assert.match(sitemap, /<image:title>Canvas &amp; Agent \| Berryon<\/image:title>/);
    assert.doesNotMatch(sitemap, /&amp;amp;/);
    assert.match(sitemap, /<loc>https:\/\/berryon\.ai\/blog<\/loc><lastmod>2026-11-18<\/lastmod>/);
    assert.equal([...sitemap.matchAll(/<lastmod>/g)].length, 2);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});
