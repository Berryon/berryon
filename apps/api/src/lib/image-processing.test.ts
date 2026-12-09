import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { prepareImage } from "./image-processing";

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
