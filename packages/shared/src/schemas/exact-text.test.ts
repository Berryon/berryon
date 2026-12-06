import { expect, it } from "vitest";
import { exactTextSchema, textBlockSchema } from "./exact-text";

const block = { text: " 山野春茶\n¥29 ", anchor: "center", fontRole: "title" };
it("preserves literal copy and supplies stable layout defaults", () => {
  expect(textBlockSchema.parse(block)).toEqual({
    ...block,
    maxWidthFraction: 0.8,
    weight: "regular",
    color: "#171717",
    lineHeight: 1.2,
  });
});
it("bounds copy, block count and render parameters", () => {
  expect(exactTextSchema.safeParse([]).success).toBe(false);
  expect(exactTextSchema.safeParse(Array(9).fill(block)).success).toBe(false);
  for (const invalid of [
    { text: "x".repeat(257) },
    { color: "rgba(0,0,0,0)" },
    { weight: "synthetic" },
    { lineHeight: 0.9 },
    { maxWidthFraction: 1.01 },
    { imageData: "inline" },
  ])
    expect(textBlockSchema.safeParse({ ...block, ...invalid }).success).toBe(false);
});
