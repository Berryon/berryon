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
    copyFileSync(new URL("../../scripts/generate-sitemap.mjs", import.meta.url), script);
    const output = path.join(directory, "build/client");
    for (const [route, canonical, robots] of [
      ["", "", ""],
      ["batch-image-cropper", "/batch-image-cropper", ""],
      ["ja/batch-image-cropper", "/batch-image-cropper", ""],
      ["zh-CN/batch-image-cropper", "/batch-image-cropper", ""],
      ["ko/batch-image-cropper", "/batch-image-cropper", ""],
      ["ja/ai-character-sheet-generator", "/ja/ai-character-sheet-generator", ""],
      ["login", "/login", '<meta name="robots" content="noindex,nofollow">'],
    ]) {
      mkdirSync(path.join(output, route), { recursive: true });
      writeFileSync(
        path.join(output, route, "index.html"),
        `<html><head><link rel="canonical" href="https://berryon.art${canonical}">${robots}</head></html>`,
      );
    }
    execFileSync(process.execPath, [script]);
    const sitemap = readFileSync(path.join(output, "sitemap-0.xml"), "utf8");
    assert.deepEqual(
      [...sitemap.matchAll(/<loc>(.*?)<\/loc>/g)].map((match) => match[1]),
      [
        "https://berryon.art",
        "https://berryon.art/batch-image-cropper",
        "https://berryon.art/ja/ai-character-sheet-generator",
      ],
    );
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});
