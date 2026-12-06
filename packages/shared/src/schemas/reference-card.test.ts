import { expect, it } from "vitest";
import { saveReferenceCardSchema } from "./reference-card";

const card = {
  referenceId: "composer:canvas-shape:a/b",
  role: "color",
  what: "Ribbon",
  use: "Borrow its blue",
  source: "user_stated",
};
it("accepts a stable reference and an optional update revision", () => {
  expect(saveReferenceCardSchema.parse(card)).toEqual(card);
  expect(saveReferenceCardSchema.parse({ ...card, expectedRevision: 2 }).expectedRevision).toBe(2);
});
it.each([
  { referenceId: "https://example.com/img" },
  { referenceId: "data:image/png" },
  { referenceId: "a/../b" },
  { role: "custom" },
  { source: "guess" },
  { what: " " },
  { use: "x".repeat(601) },
  { avoid: "x".repeat(401) },
  { expectedRevision: 0 },
])("rejects invalid cards %j", (patch) => {
  expect(saveReferenceCardSchema.safeParse({ ...card, ...patch }).success).toBe(false);
});
