import { expect, it } from "vitest";
import {
  buildEditTextInstructionPrompt,
  extractImageTextResponseSchema,
  extractImageTextSchema,
} from "./edit-text";

it("requires a durable image reference and trims locale", () => {
  expect(
    extractImageTextSchema.parse({ imageUrl: "https://example.com/a", locale: " zh " }).locale,
  ).toBe("zh");
  expect(extractImageTextSchema.safeParse({ imageUrl: "data:image/png;base64,A" }).success).toBe(
    false,
  );
  expect(
    extractImageTextSchema.safeParse({ imageUrl: "https://example.com/a", extra: true }).success,
  ).toBe(false);
});
it("limits the number and length of returned lines", () => {
  for (const lines of [[" "], ["a".repeat(201)], Array(25).fill("a")]) {
    expect(extractImageTextResponseSchema.safeParse({ lines, source: "ocr" }).success).toBe(false);
  }
  expect(extractImageTextResponseSchema.parse({ lines: [], source: "fallback" }).lines).toEqual([]);
});
it("writes ordered replacement, removal and addition instructions", () => {
  expect(buildEditTextInstructionPrompt([{ original: " a", replacement: "a " }])).toBe("");
  expect(
    buildEditTextInstructionPrompt([
      { original: " A ", replacement: "B" },
      { original: "C", replacement: " " },
      { original: "", replacement: " D" },
    ]),
  ).toContain(
    'replace the visible text "A" with "B"; remove the visible text "C" cleanly while reconstructing the underlying surface; add the visible text "D"',
  );
});
