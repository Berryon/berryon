import assert from "node:assert/strict";
import test from "node:test";
import {
  formatCompressBytes,
  getCompressBaseName,
  getCompressedFileName,
  getCompressFormatLabel,
  getCompressQuality,
  getCompressSavingsPercent,
  getCompressSourceFormat,
  getDefaultCompressFormat,
  isCompressOutputLarger,
  isWithinCompressLimits,
} from "./image-compress";

test("compress defaults keep JPG/WebP sources and prefer WebP for PNG", () => {
  assert.equal(getDefaultCompressFormat("jpg"), "jpg");
  assert.equal(getDefaultCompressFormat("webp"), "webp");
  assert.equal(getDefaultCompressFormat("png"), "webp");
  assert.equal(getDefaultCompressFormat(null), "webp");
});

test("compress quality presets only apply to lossy formats", () => {
  assert.equal(getCompressQuality("jpg", "high"), 0.92);
  assert.equal(getCompressQuality("webp", "balanced"), 0.82);
  assert.equal(getCompressQuality("webp", "small"), 0.68);
  assert.equal(getCompressQuality("png", "high"), undefined);
});

test("compressed file names are derived without duplicating the suffix", () => {
  assert.equal(getCompressedFileName("poster.jpeg", "webp"), "poster-compressed.webp");
  assert.equal(getCompressedFileName("poster", "png"), "poster-compressed.png");
  assert.equal(getCompressedFileName("   ", "jpg"), "image-compressed.jpg");
  assert.equal(getCompressedFileName("poster-compressed.png", "png"), "poster-compressed.png");
});

test("compress base names strip a single extension", () => {
  assert.equal(getCompressBaseName("invitation-card.png"), "invitation-card");
  assert.equal(getCompressBaseName("no-extension"), "no-extension");
  assert.equal(getCompressBaseName(""), "image");
});

test("format labels match the product copy", () => {
  assert.equal(getCompressFormatLabel("jpg"), "JPG");
  assert.equal(getCompressFormatLabel("webp"), "WebP");
  assert.equal(getCompressFormatLabel("png"), "PNG");
});

test("byte formatting stays compact across magnitudes", () => {
  assert.equal(formatCompressBytes(512), "512 B");
  assert.equal(formatCompressBytes(820 * 1024), "820 KB");
  assert.equal(formatCompressBytes(4_200_000), "4.0 MB");
  assert.equal(formatCompressBytes(12 * 1024 * 1024), "12 MB");
  assert.equal(formatCompressBytes(0), "0 B");
});

test("savings and larger-than-source decisions are explicit", () => {
  assert.equal(getCompressSavingsPercent(4_200_000, 860_000), 80);
  assert.equal(getCompressSavingsPercent(1000, 1000), 0);
  assert.equal(getCompressSavingsPercent(1000, 1200), -20);
  assert.equal(getCompressSavingsPercent(0, 1200), 0);
  assert.equal(isCompressOutputLarger(1000, 999), false);
  assert.equal(isCompressOutputLarger(1000, 1000), true);
});

test("canvas limits reject oversized sources", () => {
  assert.equal(isWithinCompressLimits(2048, 1536), true);
  assert.equal(isWithinCompressLimits(16_384, 1000), true);
  assert.equal(isWithinCompressLimits(20_000, 1000), false);
  assert.equal(isWithinCompressLimits(8000, 5000), false);
  assert.equal(isWithinCompressLimits(0, 10), false);
});

test("source format is inferred from blob type, name, and URL", () => {
  assert.equal(getCompressSourceFormat({ blob: new Blob([], { type: "image/png" }) }), "png");
  assert.equal(getCompressSourceFormat({ blob: new Blob([]), fileName: "poster.jpeg" }), "jpg");
  assert.equal(
    getCompressSourceFormat({ blob: new Blob([]), url: "https://cdn.example/a.webp" }),
    "webp",
  );
  assert.equal(getCompressSourceFormat({ blob: new Blob([]) }), null);
});
