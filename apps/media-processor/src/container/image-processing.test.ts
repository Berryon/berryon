import sharp from "sharp";
import { expect, it } from "vitest";
import { convertInpaintMask, prepareImage } from "./image-processing";

it.each(["jpeg", "png", "webp"] as const)(
  "preserves validated %s bytes exactly",
  async (format) => {
    const bytes = await sharp({ create: { width: 3, height: 2, channels: 3, background: "red" } })
      .toFormat(format)
      .toBuffer();
    const result = await prepareImage(bytes);
    expect(result.data).toBe(bytes);
    expect(result.mimeType).toBe(`image/${format}`);
    expect(result.info).toMatchObject({ width: 3, height: 2, size: bytes.length });
  },
);

it.each([false, true])(
  "converts unsupported WebP using actual transparency: %s",
  async (transparent) => {
    const bytes = await sharp({
      create: {
        width: 3,
        height: 2,
        channels: 4,
        background: { r: 255, g: 0, b: 0, alpha: transparent ? 0.5 : 1 },
      },
    })
      .webp()
      .toBuffer();
    const result = await prepareImage(bytes, { format: "jpeg-or-png" });
    expect(result.mimeType).toBe(transparent ? "image/png" : "image/jpeg");
    expect((await sharp(result.data).stats()).isOpaque).toBe(!transparent);
  },
);

it("validates complete pixels before allowing byte passthrough", async () => {
  await expect(prepareImage(Buffer.from("not an image"))).rejects.toThrow();
  const bytes = await sharp({ create: { width: 64, height: 64, channels: 3, background: "red" } })
    .jpeg()
    .toBuffer();
  const truncated = bytes.subarray(0, bytes.length - 20);
  await expect(sharp(truncated).metadata()).resolves.toMatchObject({ format: "jpeg" });
  await expect(prepareImage(truncated)).rejects.toThrow();
});

it("applies EXIF orientation and bounded resizing without forcing JPEG to PNG", async () => {
  const bytes = await sharp({ create: { width: 6, height: 4, channels: 3, background: "red" } })
    .jpeg()
    .withMetadata({ orientation: 6 })
    .toBuffer();
  const result = await prepareImage(bytes, { resizeMaxDimension: 3 });
  expect(result.mimeType).toBe("image/jpeg");
  expect(result.info).toMatchObject({ width: 2, height: 3 });
  expect((await sharp(result.data).metadata()).orientation).toBeUndefined();
});

it("keeps animated sources as a validated first frame instead of publishing unchecked frames", async () => {
  const bytes = await sharp(Buffer.from([255, 0, 0, 0, 255, 0]), {
    raw: { width: 1, height: 2, channels: 3, pageHeight: 1 },
  })
    .webp({ lossless: true })
    .toBuffer();
  expect((await sharp(bytes).metadata()).pages).toBe(2);
  const result = await prepareImage(bytes);
  expect(result.data).not.toEqual(bytes);
  expect((await sharp(result.data).metadata()).pages ?? 1).toBe(1);
  expect(result.info).toMatchObject({ width: 1, height: 1 });
});

it("keeps alpha masks in PNG even with opaque source formats", async () => {
  const bytes = await sharp({ create: { width: 2, height: 1, channels: 3, background: "white" } })
    .jpeg()
    .toBuffer();
  const result = await convertInpaintMask(bytes, { width: 2, height: 1 });
  expect(await sharp(result.data).metadata()).toMatchObject({ format: "png", hasAlpha: true });
});

it("rejects mismatched dimensions and masks without edited pixels", async () => {
  const mask = await sharp({ create: { width: 2, height: 1, channels: 3, background: "black" } })
    .png()
    .toBuffer();
  await expect(convertInpaintMask(mask, { width: 1, height: 1 })).rejects.toThrow("dimensions");
  await expect(convertInpaintMask(mask, { width: 2, height: 1 })).rejects.toThrow("no pixels");
});

it("passes GIF bytes through as image/gif", async () => {
  const bytes = Buffer.from("R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7", "base64");
  expect((await sharp(bytes).metadata()).format).toBe("gif");
  const result = await prepareImage(bytes);
  expect(result.data).toBe(bytes);
  expect(result.mimeType).toBe("image/gif");
  expect(result.info).toMatchObject({ height: 1, size: bytes.length, width: 1 });
});

it("converts GIF to PNG when a format conversion is requested", async () => {
  const bytes = Buffer.from("R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7", "base64");
  const result = await prepareImage(bytes, { format: "jpeg-or-png" });
  expect(result.mimeType).not.toBe("image/gif");
});
