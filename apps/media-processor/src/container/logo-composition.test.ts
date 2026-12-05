import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { compositeLogo, logoBounds } from "./logo-composition.js";

describe("logo placement", () => {
  const base = { width: 200, height: 100 };
  const mark = { width: 30, height: 15 };
  it.each([
    ["top-left", 5, 5],
    ["top-right", 155, 5],
    ["bottom-left", 5, 75],
    ["bottom-right", 155, 75],
    ["center", 80, 40],
  ] as const)("anchors the complete asset at %s", (anchor, left, top) => {
    expect(logoBounds(base, mark, { anchor, marginFraction: 0.05, widthFraction: 0.2 })).toEqual({
      left,
      top,
      width: 40,
      height: 20,
    });
  });
  it("fits a tall asset inside both margins without changing its aspect", () => {
    expect(
      logoBounds(
        base,
        { width: 2, height: 4 },
        { anchor: "bottom-right", widthFraction: 1, marginFraction: 0.1 },
      ),
    ).toEqual({ left: 150, top: 10, width: 40, height: 80 });
  });
  it.each([0, 255])("retains source padding and composites alpha %i", async (alpha) => {
    const base = await sharp({
      create: { width: 8, height: 8, channels: 3, background: "#191919" },
    })
      .png()
      .toBuffer();
    const bytes = Buffer.alloc(4 * 4 * 4);
    for (let i = 0; i < bytes.length; i += 4) bytes.set([240, 230, 215, alpha], i);
    bytes.set([76, 21, 10, 255], 20);
    const logo = await sharp(bytes, { raw: { width: 4, height: 4, channels: 4 } })
      .png()
      .toBuffer();
    const result = await compositeLogo(base, logo, {
      anchor: "bottom-right",
      widthFraction: 0.5,
      marginFraction: 0,
    });
    const pixels = await sharp(result.data).removeAlpha().raw().toBuffer();
    const pixel = (x: number, y: number) => [
      ...pixels.subarray((8 * y + x) * 3, (8 * y + x) * 3 + 3),
    ];
    expect(pixel(4, 4)).toEqual(alpha ? [240, 230, 215] : [25, 25, 25]);
    expect(pixel(5, 5)).toEqual([76, 21, 10]);
    expect(pixel(3, 3)).toEqual([25, 25, 25]);
  });
});
