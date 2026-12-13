import assert from "node:assert/strict";
import test from "node:test";
import {
  buildInkvecOptions,
  enforceMonochromeSvg,
  INKVEC_ASSETS,
  INKVEC_VENDOR_BASE_URL,
  isAnimatedImageBytes,
  resolveDenoiserPolicy,
} from "./inkvec-options";

test("Inkvec 0.3.1 assets have pinned lengths and SHA-256 digests", () => {
  assert.equal(INKVEC_VENDOR_BASE_URL, "https://img.berryon.ai/vendor/inkvec-0.3.1");
  assert.deepEqual(
    Object.values(INKVEC_ASSETS).map((a) => a.bytes),
    [3462765, 66349, 53057, 26781914, 79943513],
  );
  for (const asset of Object.values(INKVEC_ASSETS)) assert.match(asset.sha256, /^[a-f0-9]{64}$/);
});

test("only schema options for the selected preset reach prepare", () => {
  const base = { max_dim: 1536, no_background: true };
  const build = (preset: Parameters<typeof buildInkvecOptions>[0]["preset"]) =>
    buildInkvecOptions({ preset, transparentBackground: true });
  assert.deepEqual(build("color"), base);
  assert.deepEqual(build("detail"), {
    ...base,
    precision: 0.05,
    min_area: 1,
    colors: 128,
    merge: 0.02,
  });
  assert.deepEqual(build("monochrome"), {
    ...base,
    colors: 2,
    precision: 0.05,
    min_area: 0.5,
    harmonize: false,
  });
  assert.deepEqual(build("compact"), {
    ...base,
    colors: 24,
    merge: 0.065,
    min_area: 4,
    content_units: true,
    editability: true,
  });
  assert.equal(
    buildInkvecOptions({ preset: "color", transparentBackground: false }).no_background,
    false,
  );
});

test("only lossy formats need a smart residual probe", () => {
  for (const mimeType of [
    "image/jpg",
    "image/jpeg",
    "image/webp",
    "IMAGE/JPEG; charset=binary",
    "image/png",
    "image/bmp",
    "",
  ]) {
    assert.equal(
      resolveDenoiserPolicy({ restoreMode: "smart", mimeType }),
      /jpeg|jpg|webp/i.test(mimeType) ? "if-residual" : "never",
    );
    assert.equal(resolveDenoiserPolicy({ restoreMode: "on", mimeType }), "always");
    assert.equal(resolveDenoiserPolicy({ restoreMode: "off", mimeType }), "never");
  }
});

test("enforceMonochromeSvg maps colored gradient stops and attributes strictly to #000000 and #ffffff", () => {
  const colored =
    '<svg><defs><linearGradient id="g0"><stop offset="0" stop-color="#023232"/><stop offset="1" stop-color="#fc3232"/></linearGradient></defs><path fill="url(#g0)" stroke="rgb(10, 20, 30)" style="stop-color:#fc3232"/></svg>';
  const mono = enforceMonochromeSvg(colored);
  assert.match(mono, /stop-color="#000000"/);
  assert.match(mono, /stop-color="#ffffff"/);
  assert.match(mono, /fill="url\(#g0\)"/);
  assert.doesNotMatch(mono, /#023232|#fc3232|rgb\(/);

  const highContrast = enforceMonochromeSvg(
    '<svg><path fill="#111111" stroke="rgb(240, 240, 240)"/></svg>',
  );
  assert.equal(highContrast, '<svg><path fill="#000000" stroke="#ffffff"/></svg>');
});

test("isAnimatedImageBytes detects GIF, APNG, and animated WebP containers", () => {
  const staticPng = new Uint8Array([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 4, 0x49, 0x44, 0x41, 0x54, 0, 0, 0, 0,
    0, 0, 0, 0,
  ]);
  const apng = new Uint8Array([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 8, 0x61, 0x63, 0x54, 0x4c, 0, 0, 0, 3,
    0, 0, 0, 0, 0, 0, 0, 0,
  ]);
  const staticWebp = new Uint8Array([
    ...Buffer.from("RIFF"),
    20,
    0,
    0,
    0,
    ...Buffer.from("WEBP"),
    ...Buffer.from("VP8X"),
    10,
    0,
    0,
    0,
    0x10,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
  ]);
  const animWebp = new Uint8Array([
    ...Buffer.from("RIFF"),
    20,
    0,
    0,
    0,
    ...Buffer.from("WEBP"),
    ...Buffer.from("VP8X"),
    10,
    0,
    0,
    0,
    0x02,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
  ]);
  assert.equal(isAnimatedImageBytes(Buffer.from("GIF89a...")), true);
  assert.equal(isAnimatedImageBytes(apng), true);
  assert.equal(isAnimatedImageBytes(animWebp), true);
  assert.equal(isAnimatedImageBytes(staticPng), false);
  assert.equal(isAnimatedImageBytes(staticWebp), false);
});
