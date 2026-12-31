import assert from "node:assert/strict";
import test from "node:test";
import { fitUploadSize, isAnimatedImage, shrinkImageForUpload } from "./image-upload-shrink";

const MB = 1024 * 1024;
const image = (size: number, name = "photo.png", type = "image/png") =>
  new File([new Uint8Array(size)], name, { type, lastModified: 7 });

function draw(options: { sizes: number[]; transparent?: boolean; resized?: boolean }) {
  const qualities: (number | undefined)[] = [];
  return {
    qualities,
    draw: async () => ({
      transparent: options.transparent ?? false,
      resized: options.resized ?? false,
      encode: async (type: string, quality?: number) => {
        qualities.push(quality);
        return new Blob([new Uint8Array(options.sizes[qualities.length - 1])], { type });
      },
    }),
  };
}

test("limits the long side but keeps very long images readable", () => {
  assert.deepEqual(fitUploadSize(3200, 2000), { width: 3200, height: 2000 });
  assert.deepEqual(fitUploadSize(8192, 4096), { width: 4096, height: 2048 });
  assert.deepEqual(fitUploadSize(1500, 15_000), { width: 1024, height: 10_240 });
  assert.deepEqual(fitUploadSize(800, 9000), { width: 800, height: 9000 });
});

test("a large opaque image becomes a smaller JPEG with a matching name", async () => {
  const { draw: codec, qualities } = draw({ sizes: [3 * MB, MB] });
  const result = await shrinkImageForUpload(image(6 * MB), { enabled: true, draw: codec });
  assert.deepEqual([result.name, result.type, result.size], ["photo.jpg", "image/jpeg", MB]);
  assert.equal(result.lastModified, 7);
  assert.deepEqual(qualities, [0.92, 0.85]);
});

test("the original is kept when shrinking is off, needless, useless or impossible", async () => {
  const large = image(6 * MB);
  const never = async () => assert.fail("must not decode");
  assert.equal(await shrinkImageForUpload(large, { enabled: false, draw: never }), large);
  const small = image(MB);
  assert.equal(await shrinkImageForUpload(small, { enabled: true, draw: never }), small);
  for (const codec of [
    draw({ sizes: [5.5 * MB, 5 * MB] }).draw,
    draw({ sizes: [MB], transparent: true }).draw,
    async () => null,
    async () => Promise.reject(new Error("cannot decode")),
  ])
    assert.equal(await shrinkImageForUpload(large, { enabled: true, draw: codec }), large);
});

test("a transparent image only loses dimensions and stays a PNG", async () => {
  const { draw: codec } = draw({ sizes: [MB], transparent: true, resized: true });
  const result = await shrinkImageForUpload(image(6 * MB), { enabled: true, draw: codec });
  assert.deepEqual([result.name, result.type], ["photo.png", "image/png"]);
});

test("animated files are recognised from their first bytes", () => {
  const bytes = (text: string) => new TextEncoder().encode(text);
  assert.equal(isAnimatedImage(bytes("GIF89a")), true);
  assert.equal(isAnimatedImage(bytes("RIFF0000WEBPVP8X0000000000000000ANIM")), true);
  assert.equal(isAnimatedImage(bytes("RIFF0000WEBPVP8 0000")), false);
  assert.equal(isAnimatedImage(bytes("PNG....IHDR....acTL")), true);
  assert.equal(isAnimatedImage(bytes("PNG....IHDR....IDAT")), false);
});
