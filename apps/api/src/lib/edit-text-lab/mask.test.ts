import { createHash } from "node:crypto";

import sharp from "sharp";
import { describe, expect, it } from "vitest";

import {
  assertEditTextLabPixelGuard,
  compositeEditTextLabImage,
  createEditTextLabMask,
  thresholdMaskValue,
} from "./mask";

async function solidPng(width: number, height: number, rgba: [number, number, number, number]) {
  return sharp({
    create: {
      width,
      height,
      channels: 4,
      background: { r: rgba[0], g: rgba[1], b: rgba[2], alpha: rgba[3] / 255 },
    },
  })
    .png()
    .toBuffer();
}

describe("Edit Text Lab exact masks", () => {
  it("treats an exact value of 128 as editable at the binary threshold boundary", () => {
    expect(thresholdMaskValue(127)).toBe(0);
    expect(thresholdMaskValue(128)).toBe(255);
  });

  it("rounds normalized coordinates, applies bounded padding, and emits a binary one-channel PNG", async () => {
    const mask = await createEditTextLabMask({
      dimensions: { width: 100, height: 80 },
      polygon: [
        { x: 0.10000049, y: 0.10000049 },
        { x: 0.30000049, y: 0.10000049 },
        { x: 0.30000049, y: 0.30000049 },
        { x: 0.10000049, y: 0.30000049 },
      ],
    });

    expect(mask.polygon[0]).toEqual({ x: 0.1, y: 0.1 });
    expect(mask.paddingPixels).toBe(6);
    expect(mask.sha256).toBe(createHash("sha256").update(mask.png).digest("hex"));

    const metadata = await sharp(mask.png).metadata();
    expect(metadata).toMatchObject({ width: 100, height: 80, channels: 1, hasAlpha: false });
    expect(new Set(mask.pixels)).toEqual(new Set([0, 255]));
    expect(mask.pixels.some((value) => value === 255)).toBe(true);
  });

  it("clamps 15 percent padding to six through 48 source pixels", async () => {
    const small = await createEditTextLabMask({
      dimensions: { width: 100, height: 100 },
      polygon: [
        { x: 0.4, y: 0.4 },
        { x: 0.6, y: 0.4 },
        { x: 0.6, y: 0.41 },
        { x: 0.4, y: 0.41 },
      ],
    });
    const large = await createEditTextLabMask({
      dimensions: { width: 1000, height: 1000 },
      polygon: [
        { x: 0.1, y: 0.1 },
        { x: 0.9, y: 0.1 },
        { x: 0.9, y: 0.9 },
        { x: 0.1, y: 0.9 },
      ],
    });

    expect(small.paddingPixels).toBe(6);
    expect(large.paddingPixels).toBe(48);
  });

  it("rejects zero-area and out-of-bounds regions without clamping the target", async () => {
    await expect(
      createEditTextLabMask({
        dimensions: { width: 100, height: 100 },
        polygon: [
          { x: 0.2, y: 0.2 },
          { x: 0.2, y: 0.4 },
          { x: 0.2, y: 0.6 },
        ],
      }),
    ).rejects.toThrow("non-zero");
    await expect(
      createEditTextLabMask({
        dimensions: { width: 100, height: 100 },
        polygon: [
          { x: -0.01, y: 0.2 },
          { x: 0.2, y: 0.2 },
          { x: 0.2, y: 0.4 },
        ],
      }),
    ).rejects.toThrow("out of bounds");
  });

  it("keeps exact source RGBA outside the decoded exact mask and produces a zero-outside difference", async () => {
    const source = await solidPng(64, 64, [12, 34, 56, 255]);
    const provider = await solidPng(64, 64, [220, 30, 40, 255]);
    const mask = await createEditTextLabMask({
      dimensions: { width: 64, height: 64 },
      polygon: [
        { x: 0.4, y: 0.4 },
        { x: 0.6, y: 0.4 },
        { x: 0.6, y: 0.6 },
        { x: 0.4, y: 0.6 },
      ],
    });
    const result = await compositeEditTextLabImage({ source, provider, mask });

    expect(result.pixelMetrics.outsideMaskChangedPixelCount).toBe(0);
    expect(result.pixelMetrics.outsideMaskChangedPercentage).toBe(0);
    const difference = await sharp(result.differencePng).ensureAlpha().raw().toBuffer();
    for (let index = 0; index < mask.pixels.length; index += 1) {
      if (mask.pixels[index] === 0) {
        expect([...difference.subarray(index * 4, index * 4 + 4)]).toEqual([0, 0, 0, 0]);
      }
    }
    expect(difference.some((value) => value > 0)).toBe(true);
  });

  it("amplifies low-contrast differences inside the mask", async () => {
    const source = await solidPng(64, 64, [100, 100, 100, 255]);
    const provider = await solidPng(64, 64, [101, 101, 101, 255]);
    const mask = await createEditTextLabMask({
      dimensions: { width: 64, height: 64 },
      polygon: [
        { x: 0.4, y: 0.4 },
        { x: 0.6, y: 0.4 },
        { x: 0.6, y: 0.6 },
        { x: 0.4, y: 0.6 },
      ],
    });
    const result = await compositeEditTextLabImage({ source, provider, mask });
    const difference = await sharp(result.differencePng).ensureAlpha().raw().toBuffer();
    const editablePixel = mask.pixels.findIndex((value) => value === 255);

    expect(difference[editablePixel * 4]).toBeGreaterThan(1);
  });

  it("rejects provider dimension mismatch and detects deliberate outside-mask corruption", async () => {
    const source = await solidPng(64, 64, [12, 34, 56, 255]);
    const wrongSize = await solidPng(32, 32, [220, 30, 40, 255]);
    const mask = await createEditTextLabMask({
      dimensions: { width: 64, height: 64 },
      polygon: [
        { x: 0.4, y: 0.4 },
        { x: 0.6, y: 0.4 },
        { x: 0.6, y: 0.6 },
        { x: 0.4, y: 0.6 },
      ],
    });
    await expect(compositeEditTextLabImage({ source, provider: wrongSize, mask })).rejects.toThrow(
      "dimensions",
    );

    const corrupted = Buffer.from(await sharp(source).ensureAlpha().raw().toBuffer());
    corrupted[0] = 99;
    const metrics = await assertEditTextLabPixelGuard({ source, outputRgba: corrupted, mask });
    expect(metrics.outsideMaskChangedPixelCount).toBe(1);
    expect(metrics.outsideMaskChangedPercentage).toBeGreaterThan(0);
  });
});
