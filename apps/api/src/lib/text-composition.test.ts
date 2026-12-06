import { textBlockSchema } from "@repo/shared";
import sharp from "sharp";
import { expect, it } from "vitest";
import { compositeText, renderTextBlock } from "./text-composition";

const block = textBlockSchema.parse({
  text: "春日特惠 ¥29",
  anchor: "top-left",
  fontRole: "title",
  color: "#af2626",
});
const width = 480;
const height = 320;

it("renders bundled CJK and currency glyphs with the requested ink and weight", async () => {
  const base = await sharp({ create: { width, height, channels: 3, background: "white" } })
    .png()
    .toBuffer();
  const counts = [];
  for (const weight of ["regular", "bold"] as const) {
    const output = await compositeText(base, [{ ...block, weight }]);
    expect(output.info).toMatchObject({ format: "png", width, height });
    const raw = await sharp(output.data).removeAlpha().raw().toBuffer();
    const points = [];
    for (let i = 0; i < raw.length; i += 3) {
      if (raw[i] === 175 && raw[i + 1] === 38 && raw[i + 2] === 38) points.push(i / 3);
    }
    counts.push(points.length);
    expect(points.length).toBeGreaterThan(100);
    const xs = points.map((p) => p % width);
    const ys = points.map((p) => Math.floor(p / width));
    expect(Math.min(...xs)).toBeGreaterThanOrEqual(13);
    expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(100);
    expect(Math.max(...ys)).toBeLessThan(50);
  }
  expect(counts[1]).toBeGreaterThan(counts[0]!);
});

it.each(["春日限定新品上市", "Summer sale today"])(
  "wraps %s within the requested width",
  async (text) => {
    const wide = await renderTextBlock(width, height, { ...block, text });
    const narrow = await renderTextBlock(width, height, { ...block, text, maxWidthFraction: 0.18 });
    const ink = await sharp(narrow.input).metadata();
    expect(ink.width).toBeLessThanOrEqual(86);
    expect(ink.height).toBeGreaterThan((await sharp(wide.input).metadata()).height);
  },
);

it("positions the wrapped ink within the anchor box and honors line height", async () => {
  const spec = {
    ...block,
    text: "¥19\n¥29",
    anchor: "bottom-right" as const,
    alignment: "right" as const,
  };
  const low = await renderTextBlock(width, height, spec);
  const spaced = await renderTextBlock(width, height, { ...spec, lineHeight: 2 });
  const ink = await sharp(low.input).metadata();
  expect(low.left + ink.width).toBe(width - 13);
  expect(low.top + ink.height).toBe(height - 13);
  expect(spaced.top).toBeLessThan(low.top);
  const mid = await renderTextBlock(width, height, {
    ...spec,
    anchor: "center",
    alignment: "center",
  });
  expect(Math.abs(mid.left + ink.width / 2 - width / 2)).toBeLessThanOrEqual(1);
  expect(Math.abs(mid.top + ink.height / 2 - height / 2)).toBeLessThanOrEqual(1);
});

it("rejects overflow and unsupported glyphs without truncation or substitution", async () => {
  await expect(
    renderTextBlock(width, height, { ...block, text: "春\n".repeat(24) }),
  ).rejects.toThrow(/overflows/);
  await expect(renderTextBlock(width, height, { ...block, text: "\u{10ffff}" })).rejects.toThrow(
    /supported/,
  );
  expect(textBlockSchema.safeParse({ ...block, color: 'red"/>' }).success).toBe(false);
});

it("draws the two intersecting strokes of 十 from the bundled face", async () => {
  const { input } = await renderTextBlock(1000, 1000, { ...block, text: "十", weight: "bold" });
  const {
    data,
    info: { width, height },
  } = await sharp(input).extractChannel("alpha").raw().toBuffer({ resolveWithObject: true });
  const ink = (x: number, y: number) => data[y * width + x]! > 200;
  const row = Array.from(
    { length: height },
    (_, y) => Array.from({ length: width }, (_, x) => ink(x, y)).filter(Boolean).length,
  );
  const col = Array.from(
    { length: width },
    (_, x) => Array.from({ length: height }, (_, y) => ink(x, y)).filter(Boolean).length,
  );
  expect(Math.max(...row)).toBeGreaterThan(width * 0.8);
  expect(Math.max(...col)).toBeGreaterThan(height * 0.85);
  expect(col[Math.floor(width * 0.2)]).toBeLessThan(height * 0.24);
  expect(row[Math.floor(height * 0.2)]).toBeLessThan(width * 0.24);
  expect(ink(Math.floor(width * 0.2), Math.floor(height * 0.2))).toBe(false);
});
