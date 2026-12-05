import assert from "node:assert/strict";
import { test } from "node:test";
import { fileMatchesAccept } from "./asset-upload";

test("fileMatchesAccept enforces both the upload allowlist and surface accept rules", () => {
  assert.equal(fileMatchesAccept({ name: "logo.png", type: "image/png" }, "image/*"), true);
  assert.equal(fileMatchesAccept({ name: "clip.mp4", type: "video/mp4" }, "image/*"), false);
  assert.equal(
    fileMatchesAccept(
      { name: "reference.webp", type: "image/webp" },
      "image/png,image/jpeg,image/webp",
    ),
    true,
  );
  assert.equal(fileMatchesAccept({ name: "logo.svg", type: "image/svg+xml" }, "image/*"), false);
});
