import { strict as assert } from "node:assert";
import { test } from "node:test";
import { resolveReferenceImageUrls } from "./reference-image-resolver";
import type { RefImage } from "./reference-image-stack";

test("resolveReferenceImageUrls preserves already uploaded and canvas reference URLs", () => {
  const refs: RefImage[] = [
    { id: "canvas-a", src: "https://img.berryon.art/a.png", locked: true },
    {
      id: "local-ready",
      src: "blob:http://localhost/preview",
      uploadedSrc: "https://img.berryon.art/uploaded.png",
      locked: false,
    },
  ];

  const urls = resolveReferenceImageUrls(refs);

  assert.deepEqual(urls, ["https://img.berryon.art/a.png", "https://img.berryon.art/uploaded.png"]);
});

test("resolveReferenceImageUrls rejects local file refs without an uploaded CDN URL", () => {
  const file = { name: "local.png" } as File;
  const refs: RefImage[] = [
    {
      id: "local",
      src: "blob:http://localhost/local-preview",
      file,
      locked: false,
    },
  ];

  assert.throws(() => resolveReferenceImageUrls(refs), /local reference image/i);
});

test("resolveReferenceImageUrls rejects unresolved blob refs without a file", () => {
  const refs: RefImage[] = [
    {
      id: "dangling",
      src: "blob:http://localhost/dangling",
      locked: false,
    },
  ];

  assert.throws(() => resolveReferenceImageUrls(refs), /local reference image/i);
});
