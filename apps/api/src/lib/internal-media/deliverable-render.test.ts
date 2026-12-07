import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { renderDeliverable } from "./deliverable-render";

async function transparentForegroundPng(width = 80, height = 80): Promise<Buffer> {
  const mark = await sharp({
    create: { width: 32, height: 32, channels: 4, background: { r: 220, g: 40, b: 40, alpha: 1 } },
  })
    .png()
    .toBuffer();
  return sharp({
    create: { width, height, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
  })
    .composite([{ input: mark, left: 24, top: 24 }])
    .png()
    .toBuffer();
}

describe("internal-media deliverable-render", () => {
  it("renders cutout-white hero onto a white canvas at the target size", async () => {
    const fg = await transparentForegroundPng();
    const out = await renderDeliverable(fg, {
      template: "cutout-white",
      revision: "1",
      width: 240,
      height: 240,
      text: [],
    });
    const meta = await sharp(out.data).metadata();
    expect(meta.format).toBe("png");
    expect(meta.width).toBe(240);
    expect(meta.height).toBe(240);
  });

  it("rejects opaque foregrounds for cutout-white deliverables", async () => {
    const opaque = await sharp({
      create: { width: 64, height: 64, channels: 3, background: { r: 10, g: 20, b: 30 } },
    })
      .png()
      .toBuffer();
    await expect(
      renderDeliverable(opaque, {
        template: "cutout-white",
        revision: "1",
        width: 200,
        height: 200,
        text: [],
      }),
    ).rejects.toThrow(/Transparent foreground required/);
  });
});
