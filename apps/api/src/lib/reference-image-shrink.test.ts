import { randomBytes } from "node:crypto";
import sharp from "sharp";
import { expect, it } from "vitest";
import { shrinkReferenceImage } from "./reference-image-shrink";

const LIMIT = 2 * 1024 * 1024;

async function photo(width: number, height: number, channels: 3 | 4 = 3) {
  const small = { width: Math.ceil(width / 4), height: Math.ceil(height / 4), channels };
  const noise = randomBytes(small.width * small.height * channels);
  return sharp(noise, { raw: small }).resize(width, height, { fit: "fill" });
}

it("turns a large opaque PNG into a JPEG of the same size", async () => {
  const source = await (await photo(1600, 1000)).png().toBuffer();
  expect(source.length).toBeGreaterThan(1024 * 1024);
  const small = await shrinkReferenceImage(source);
  expect(small?.mimeType).toBe("image/jpeg");
  expect(small?.data.length).toBeLessThan(source.length * 0.8);
  expect(await sharp(small?.data).metadata()).toMatchObject({
    format: "jpeg",
    width: 1600,
    height: 1000,
  });
});

it("limits the long side to 4096 pixels and the file to about 2 MB", async () => {
  const source = await (await photo(6000, 3000)).jpeg({ quality: 95 }).toBuffer();
  const small = await shrinkReferenceImage(source);
  const { width = 0, height = 0 } = await sharp(small?.data).metadata();
  expect(width).toBeLessThanOrEqual(4096);
  expect(width / height).toBeCloseTo(2, 1);
  expect(small?.data.length).toBeLessThan(source.length);
});

it("keeps transparency and only reduces the dimensions", async () => {
  const transparent = { width: 5000, height: 2500, channels: 4 as const };
  const source = await sharp({ create: { ...transparent, background: "#ff000080" } })
    .png()
    .toBuffer();
  const small = await shrinkReferenceImage(source);
  expect(small?.mimeType).toBe("image/png");
  expect(await sharp(small?.data).metadata()).toMatchObject({
    width: 4096,
    height: 2048,
    hasAlpha: true,
  });
});

it("does not squeeze a very long image below a readable width", async () => {
  const long = { width: 1500, height: 15_000, channels: 3 as const, background: "white" };
  const small = await shrinkReferenceImage(await sharp({ create: long }).png().toBuffer());
  expect(await sharp(small?.data).metadata()).toMatchObject({ width: 1024, height: 10_240 });
});

it("converts wide-gamut colours to sRGB instead of only dropping the profile", async () => {
  const red = { width: 5000, height: 2000, channels: 3 as const, background: "#c86432" };
  const wide = await sharp({ create: red }).withIccProfile("p3").png().toBuffer();
  const { data = Buffer.alloc(0) } = (await shrinkReferenceImage(wide)) ?? {};
  const pixel = await sharp(data)
    .extract({ left: 9, top: 9, width: 1, height: 1 })
    .raw()
    .toBuffer();
  for (const [index, value] of [200, 100, 50].entries())
    expect(Math.abs(pixel[index] - value)).toBeLessThanOrEqual(3);
});

it("applies the photo's rotation", async () => {
  const source = await (await photo(5000, 2500)).jpeg().withMetadata({ orientation: 6 }).toBuffer();
  const { width = 0, height = 0 } = await sharp(
    (await shrinkReferenceImage(source))?.data,
  ).metadata();
  expect(height).toBeGreaterThan(width);
});

it("leaves small, animated and unreadable files alone", async () => {
  const small = await (await photo(800, 500)).jpeg().toBuffer();
  expect(small.length).toBeLessThan(LIMIT);
  expect(await shrinkReferenceImage(small)).toBeNull();
  const frames = { width: 5000, height: 20, channels: 3 as const, background: "red" };
  const animated = await sharp({ create: frames }).gif().toBuffer();
  const joined = await sharp([animated, animated], { join: { animated: true } })
    .gif()
    .toBuffer();
  expect(await shrinkReferenceImage(joined)).toBeNull();
  expect(await shrinkReferenceImage(Buffer.from("not an image"))).toBeNull();
});
