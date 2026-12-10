import sharp from "sharp";
import { describe, expect, it } from "vitest";
import {
  convertBinaryInpaintMask,
  prepareImage,
  prepareNanoBanana3InpaintBase,
  trimTransparentSubjectPng,
} from "./image-processing";

describe("prepareImage", () => {
  it("resizes oversized images proportionally and converts opaque PNG to JPEG under maxBytes", async () => {
    const raw = await sharp({
      create: {
        width: 2400,
        height: 1600,
        channels: 3,
        background: { r: 220, g: 120, b: 80 },
      },
    })
      .png()
      .toBuffer();

    const prepared = await prepareImage(raw, {
      format: "jpeg-or-png",
      resizeMaxDimension: 1200,
      maxBytes: 512 * 1024,
    });

    expect(prepared.mimeType).toBe("image/jpeg");
    expect(prepared.info.width).toBe(1200);
    expect(prepared.info.height).toBe(800);
    expect(prepared.info.size).toBeLessThanOrEqual(512 * 1024);
  });

  it("re-encodes opaque images to fit under a strict maxBytes limit even without resizing", async () => {
    // High-entropy noise PNG that shrinks dramatically when re-encoded as JPEG.
    const width = 400;
    const height = 400;
    const pixels = Buffer.alloc(width * height * 3);
    for (let i = 0; i < pixels.length; i += 1) {
      pixels[i] = (i * 131 + (i >> 3) * 17) & 0xff;
    }
    const noisyPng = await sharp(pixels, { raw: { width, height, channels: 3 } })
      .png({ compressionLevel: 0 })
      .toBuffer();

    expect(noisyPng.length).toBeGreaterThan(200_000);

    const prepared = await prepareImage(noisyPng, {
      format: "jpeg-or-png",
      maxBytes: 150_000,
    });

    expect(prepared.mimeType).toBe("image/jpeg");
    expect(prepared.info.size).toBeLessThanOrEqual(150_000);
  });
});

describe("prepareNanoBanana3InpaintBase", () => {
  it("flattens alpha onto white and upscales tiny images to at least 250_000 pixels", async () => {
    const transparentPng = await sharp({
      create: {
        width: 200,
        height: 100,
        channels: 4,
        background: { r: 0, g: 0, b: 0, alpha: 0 },
      },
    })
      .png()
      .toBuffer();

    const prepared = await prepareNanoBanana3InpaintBase(transparentPng);
    expect(prepared.mimeType).toBe("image/png");
    expect(prepared.info.width * prepared.info.height).toBeGreaterThanOrEqual(250_000);
    expect(prepared.info.width / prepared.info.height).toBeCloseTo(2, 1);

    const meta = await sharp(prepared.data).metadata();
    expect(meta.hasAlpha).toBe(false);
    const { data } = await sharp(prepared.data).raw().toBuffer({ resolveWithObject: true });
    // Flattened onto #ffffff
    expect(data[0]).toBe(255);
    expect(data[1]).toBe(255);
    expect(data[2]).toBe(255);
  });

  it("downscales oversized images to at most 4_194_304 pixels", async () => {
    const huge = await sharp({
      create: {
        width: 3000,
        height: 2000,
        channels: 3,
        background: { r: 50, g: 100, b: 150 },
      },
    })
      .png()
      .toBuffer();

    const prepared = await prepareNanoBanana3InpaintBase(huge);
    expect(prepared.info.width * prepared.info.height).toBeLessThanOrEqual(4_194_304);
    expect(prepared.info.width / prepared.info.height).toBeCloseTo(1.5, 2);
  });

  it("rejects aspect ratios outside 1:8..8:1 without stretching", async () => {
    const extremeBanner = await sharp({
      create: { width: 1800, height: 200, channels: 3, background: { r: 100, g: 100, b: 100 } },
    })
      .png()
      .toBuffer();

    await expect(prepareNanoBanana3InpaintBase(extremeBanner)).rejects.toThrow(
      /aspect ratios between 1:8 and 8:1/i,
    );
  });
});

describe("convertBinaryInpaintMask", () => {
  it("preserves white-on-black convention and resizes when aspect ratios agree within 2%", async () => {
    // 100x50 mask with a white box on the left half and black on the right half
    const raw = Buffer.alloc(100 * 50 * 3, 0);
    for (let y = 0; y < 50; y += 1) {
      for (let x = 0; x < 50; x += 1) {
        const offset = (y * 100 + x) * 3;
        raw[offset] = 255;
        raw[offset + 1] = 255;
        raw[offset + 2] = 255;
      }
    }
    const maskPng = await sharp(raw, { raw: { width: 100, height: 50, channels: 3 } })
      .png()
      .toBuffer();

    const converted = await convertBinaryInpaintMask(maskPng, { width: 200, height: 100 });
    expect(converted.mimeType).toBe("image/png");
    expect(converted.info.width).toBe(200);
    expect(converted.info.height).toBe(100);

    const meta = await sharp(converted.data).metadata();
    expect(meta.hasAlpha).toBe(false);

    const pixels = await sharp(converted.data).raw().toBuffer();
    // Every pixel must be strictly binary (0 or 255)
    for (let i = 0; i < pixels.length; i += 1) {
      expect(pixels[i] === 0 || pixels[i] === 255).toBe(true);
    }
    // Top-left (x=10, y=10) remains WHITE (edit)
    expect(pixels[10 * 200 + 10]).toBe(255);
    // Top-right (x=180, y=10) remains BLACK (preserve)
    expect(pixels[10 * 200 + 180]).toBe(0);
  });

  it("thresholds anti-aliased grey masks to strict binary and rejects sub-threshold masks", async () => {
    const dimGrey = await sharp({
      create: { width: 100, height: 100, channels: 3, background: { r: 64, g: 64, b: 64 } },
    })
      .png()
      .toBuffer();
    await expect(convertBinaryInpaintMask(dimGrey, { width: 100, height: 100 })).rejects.toThrow(
      "Inpaint mask selects no pixels",
    );

    const midBright = await sharp({
      create: { width: 100, height: 100, channels: 3, background: { r: 180, g: 180, b: 180 } },
    })
      .png()
      .toBuffer();
    const converted = await convertBinaryInpaintMask(midBright, { width: 100, height: 100 });
    const pixels = await sharp(converted.data).raw().toBuffer();
    expect(pixels.every((v) => v === 255)).toBe(true);
  });

  it("rejects mismatched aspect ratios beyond 2% and all-black masks", async () => {
    const blackMask = await sharp({
      create: { width: 100, height: 100, channels: 3, background: { r: 0, g: 0, b: 0 } },
    })
      .png()
      .toBuffer();

    await expect(convertBinaryInpaintMask(blackMask, { width: 200, height: 100 })).rejects.toThrow(
      "Inpaint mask dimensions must match the original image",
    );

    await expect(convertBinaryInpaintMask(blackMask, { width: 100, height: 100 })).rejects.toThrow(
      "Inpaint mask selects no pixels",
    );
  });
});

describe("trimTransparentSubjectPng", () => {
  it("crops tightly around pixels with alpha > 16 and returns normalized bbox", async () => {
    const width = 100;
    const height = 80;
    const raw = Buffer.alloc(width * height * 4, 0);
    // Place opaque subject in x=[20..49] (w=30), y=[16..55] (h=40)
    for (let y = 16; y <= 55; y += 1) {
      for (let x = 20; x <= 49; x += 1) {
        const idx = (y * width + x) * 4;
        raw[idx] = 200;
        raw[idx + 1] = 80;
        raw[idx + 2] = 40;
        raw[idx + 3] = 255;
      }
    }
    const png = await sharp(raw, { raw: { width, height, channels: 4 } })
      .png()
      .toBuffer();

    const trimmed = await trimTransparentSubjectPng(png);
    expect(trimmed.mimeType).toBe("image/png");
    expect(trimmed.emptyAlpha).toBe(false);
    expect(trimmed.info.width).toBe(30);
    expect(trimmed.info.height).toBe(40);
    expect(trimmed.trimmedBbox).toEqual({
      x: 0.2,
      y: 0.2,
      w: 0.3,
      h: 0.5,
    });
  });

  it("returns emptyAlpha=true with a 1x1 transparent PNG when layer is empty", async () => {
    const emptyPng = await sharp({
      create: { width: 100, height: 100, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
    })
      .png()
      .toBuffer();

    const trimmed = await trimTransparentSubjectPng(emptyPng);
    expect(trimmed.emptyAlpha).toBe(true);
    expect(trimmed.info.width).toBe(1);
    expect(trimmed.info.height).toBe(1);
    expect(trimmed.trimmedBbox.x).toBeGreaterThanOrEqual(0);
    expect(trimmed.trimmedBbox.y).toBeGreaterThanOrEqual(0);
    expect(trimmed.trimmedBbox.w).toBeGreaterThan(0);
    expect(trimmed.trimmedBbox.w).toBeLessThanOrEqual(1);
    expect(trimmed.trimmedBbox.h).toBeGreaterThan(0);
    expect(trimmed.trimmedBbox.h).toBeLessThanOrEqual(1);
  });
});
