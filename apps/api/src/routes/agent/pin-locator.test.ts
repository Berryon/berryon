import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { renderPinLocatorViews } from "./pin-locator";

describe("renderPinLocatorViews (real Sharp pipeline)", () => {
  it("renders valid JPEG locator and detail crops for a real PNG image", async () => {
    const png = await sharp({
      create: {
        width: 800,
        height: 600,
        channels: 4,
        background: { r: 40, g: 120, b: 200, alpha: 1 },
      },
    })
      .png()
      .toBuffer();

    const views = await renderPinLocatorViews(png, [
      { number: 1, x: 0.25, y: 0.3 },
      { number: 2, x: 0.75, y: 0.7 },
    ]);

    expect(views.width).toBe(800);
    expect(views.height).toBe(600);
    expect(views.locatorDataUrl).toMatch(/^data:image\/jpeg;base64,/);
    expect(views.details).toHaveLength(2);
    for (const detail of views.details) {
      expect(detail.dataUrl).toMatch(/^data:image\/jpeg;base64,/);
      const buf = Buffer.from(detail.dataUrl.slice("data:image/jpeg;base64,".length), "base64");
      const meta = await sharp(buf).metadata();
      expect(meta.format).toBe("jpeg");
      expect(meta.width).toBeGreaterThan(0);
      expect(meta.height).toBeGreaterThan(0);
    }
  });

  it("handles EXIF-rotated JPEG images with real Sharp decoding", async () => {
    const jpg = await sharp({
      create: { width: 400, height: 200, channels: 3, background: { r: 220, g: 80, b: 60 } },
    })
      .withMetadata({ orientation: 6 })
      .jpeg()
      .toBuffer();

    const views = await renderPinLocatorViews(jpg, [{ number: 1, x: 0.5, y: 0.5 }]);
    expect(views.width).toBe(200);
    expect(views.height).toBe(400);
    expect(views.locatorDataUrl).toMatch(/^data:image\/jpeg;base64,/);
    expect(views.details).toHaveLength(1);
  });
});
