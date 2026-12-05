import assert from "node:assert/strict";
import test from "node:test";
import { socialPlatforms, socialPresets } from "../data/social-image-presets";
import {
  loadSocialImages,
  renderSocialPack,
  type SocialInput,
  socialFileName,
  socialImageGeometry,
  socialPackZip,
} from "./social-image-packs";

test("fit preserves geometry, padding and center crop at exact destination dimensions", () => {
  assert.deepEqual(socialImageGeometry(1600, 900, 1080, 1350, "contain"), {
    x: 0,
    y: 371.25,
    width: 1080,
    height: 607.5,
    enlarged: false,
  });
  assert.deepEqual(socialImageGeometry(1600, 900, 1080, 1350, "cover"), {
    x: -660,
    y: 0,
    width: 2400,
    height: 1350,
    enlarged: true,
  });
  assert.deepEqual(socialImageGeometry(100, 100, 1080, 1080, "contain"), {
    x: 0,
    y: 0,
    width: 1080,
    height: 1080,
    enlarged: true,
  });
  assert.throws(() => socialImageGeometry(0, 2, 2, 2, "cover"));
  for (const preset of socialPresets) {
    assert.ok(socialPlatforms.some((p) => p.id === preset.platform));
    const [w, h] = preset.ratio.split(":").map(Number);
    assert.equal(preset.width / preset.height, w / h);
  }
  assert.equal(new Set(socialPresets.map((p) => p.id)).size, socialPresets.length);
});

test("rejects oversized and unsupported batches before decoding", async () => {
  await assert.rejects(
    loadSocialImages(
      Array.from({ length: 21 }, () => new File([], "test.png", { type: "image/png" })),
    ),
  );
  await assert.rejects(
    loadSocialImages([new File(["<svg/>"], "image.svg", { type: "image/svg+xml" })]),
  );
  await assert.rejects(
    renderSocialPack(
      [{} as SocialInput],
      [],
      "contain",
      "#fff",
      () => {},
      new AbortController().signal,
    ),
  );
});

test("ZIP preserves duplicate names in separate numbered files and platform/size folders", async () => {
  const { default: JSZip } = await import("jszip");
  const presets = [socialPresets[0], socialPresets[3]];
  const outputs = presets.flatMap((preset) =>
    [0, 1].map((index) => ({
      id: `${preset.id}-${index}`,
      preset,
      fileName: socialFileName("../same.png", index, preset),
      blob: new Uint8Array([index]) as unknown as Blob,
      url: "",
      enlarged: false,
    })),
  );
  const blob = await socialPackZip(outputs);
  const zip = await JSZip.loadAsync(await blob.arrayBuffer());
  const files = Object.keys(zip.files).filter((key) => !zip.files[key].dir);
  assert.equal(files.length, 4);
  assert.ok(files.every((file) => !file.includes("..") && !file.includes("\\")));
  assert.equal(
    await zip
      .file(files[1])
      ?.async("uint8array")
      .then((value) => value[0]),
    1,
  );
  assert.ok(files.some((file) => file.startsWith("instagram/instagram-portrait/")));
  assert.ok(files.some((file) => file.startsWith("xiaohongshu/xiaohongshu-portrait/")));
});

test("aborted rendering cannot leave partial output URLs", async () => {
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(
    renderSocialPack(
      [{} as SocialInput],
      [socialPresets[0].id],
      "contain",
      "#fff",
      () => {},
      controller.signal,
    ),
    { name: "AbortError" },
  );
});

test("shared renderer fills padding before drawing and keeps existing callers unchanged", async () => {
  const { renderImageBlob } = await import("./image-tools");
  const calls: unknown[][] = [];
  const context = {
    fillStyle: "",
    fillRect: (...args: unknown[]) => calls.push(["fill", ...args]),
    drawImage: (...args: unknown[]) => calls.push(["draw", ...args]),
  };
  const original = Object.getOwnPropertyDescriptor(globalThis, "document");
  Object.defineProperty(globalThis, "document", {
    configurable: true,
    value: {
      createElement: () => ({
        width: 0,
        height: 0,
        getContext: () => context,
        toBlob: (fn: (blob: Blob) => void) => fn(new Blob(["image"])),
      }),
    },
  });
  try {
    const common = {
      image: {} as CanvasImageSource,
      sourceWidth: 100,
      sourceHeight: 50,
      outputWidth: 200,
      outputHeight: 200,
      mimeType: "image/jpeg" as const,
    };
    await renderImageBlob({
      ...common,
      background: "#ffffff",
      destination: { x: 0, y: 50, width: 200, height: 100 },
    });
    assert.deepEqual(calls[0], ["fill", 0, 0, 200, 200]);
    assert.deepEqual(calls[1].slice(-4), [0, 50, 200, 100]);
    calls.length = 0;
    await renderImageBlob(common);
    assert.equal(calls.length, 1);
    assert.deepEqual(calls[0].slice(-4), [0, 0, 200, 200]);
  } finally {
    if (original) Object.defineProperty(globalThis, "document", original);
    else Reflect.deleteProperty(globalThis, "document");
  }
});
