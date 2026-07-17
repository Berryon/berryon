import assert from "node:assert/strict";
import test from "node:test";
import { reorderReferenceImages } from "./reference-image-order";

test("reorderReferenceImages moves the dragged reference to the drop target", () => {
  const refs = [
    { id: "selected-a", locked: true },
    { id: "selected-b", locked: true },
    { id: "manual-c", locked: false },
  ];

  assert.deepEqual(
    reorderReferenceImages(refs, "selected-a", "manual-c").map((ref) => ref.id),
    ["selected-b", "manual-c", "selected-a"],
  );
});
