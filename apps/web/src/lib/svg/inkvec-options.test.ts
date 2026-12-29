import assert from "node:assert/strict";
import test from "node:test";
import {
  buildInkvecOptions,
  enforceMonochromeSvg,
  INKVEC_ASSETS,
  INKVEC_VENDOR_BASE_URL,
  isAnimatedImageBlob,
  isAnimatedImageBytes,
  resolveInkvecAssetUrl,
} from "./inkvec-options";

test("Inkvec 0.3.1 tracer asset has pinned length and SHA-256 digest", () => {
  assert.equal(INKVEC_VENDOR_BASE_URL, "https://img.berryon.ai/vendor/inkvec-0.3.1");
  assert.deepEqual(Object.keys(INKVEC_ASSETS), ["inkvec_wasm_bg.wasm"]);
  assert.equal(INKVEC_ASSETS["inkvec_wasm_bg.wasm"].bytes, 3462765);
  assert.match(INKVEC_ASSETS["inkvec_wasm_bg.wasm"].sha256, /^[a-f0-9]{64}$/);
});

test("asset URLs resolve against the page origin only for bundled paths", () => {
  assert.equal(
    resolveInkvecAssetUrl("a.wasm", "https://img.berryon.ai/vendor", "http://127.0.0.1:43117"),
    "https://img.berryon.ai/vendor/a.wasm",
  );
  assert.equal(
    resolveInkvecAssetUrl("a.wasm", "https://img.berryon.ai/vendor"),
    "https://img.berryon.ai/vendor/a.wasm",
  );
  assert.equal(
    resolveInkvecAssetUrl("a.wasm", "/vendor/inkvec", "http://127.0.0.1:43117"),
    "http://127.0.0.1:43117/vendor/inkvec/a.wasm",
  );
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

test("isAnimatedImageBlob walks PNG chunks past 64 KiB using Blob slices", async () => {
  const chunk = (type: string, data: Uint8Array) => {
    const buf = new Uint8Array(12 + data.length);
    new DataView(buf.buffer).setUint32(0, data.length, false);
    buf.set(Buffer.from(type), 4);
    buf.set(data, 8);
    return buf;
  };
  const ihdr = chunk("IHDR", new Uint8Array(13));
  const bigMeta = chunk("zTXt", new Uint8Array(70_000));
  const actlData = new Uint8Array(8);
  new DataView(actlData.buffer).setUint32(0, 3, false);
  const actl = chunk("acTL", actlData);
  const idat = chunk("IDAT", new Uint8Array(4));
  const sig = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

  const apngBlob = new Blob([sig, ihdr, bigMeta, actl, idat], { type: "image/png" });
  const staticBlob = new Blob([sig, ihdr, bigMeta, idat], { type: "image/png" });
  assert.equal(
    isAnimatedImageBytes(new Uint8Array(await apngBlob.slice(0, 65_536).arrayBuffer())),
    false,
  );
  assert.equal(await isAnimatedImageBlob(apngBlob), true);
  assert.equal(await isAnimatedImageBlob(staticBlob), false);
});
