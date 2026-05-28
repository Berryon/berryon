import { strict as assert } from "node:assert";
import { test } from "node:test";
import { resolveReferenceImageUrls } from "./reference-image-resolver";
import type { RefImage } from "./reference-image-stack";

test("resolveReferenceImageUrls preserves already uploaded and canvas reference URLs", async () => {
  const refs: RefImage[] = [
    { id: "canvas-a", src: "https://img.berryon.art/a.png", locked: true },
    {
      id: "local-ready",
      src: "blob:http://localhost/preview",
      uploadedSrc: "https://img.berryon.art/uploaded.png",
      locked: false,
    },
  ];

  const urls = await resolveReferenceImageUrls(refs, async () => {
    throw new Error("should not upload");
  });

  assert.deepEqual(urls, ["https://img.berryon.art/a.png", "https://img.berryon.art/uploaded.png"]);
});

test("resolveReferenceImageUrls uploads local file refs before returning request URLs", async () => {
  const file = { name: "local.png" } as File;
  const refs: RefImage[] = [
    {
      id: "local",
      src: "blob:http://localhost/local-preview",
      file,
      locked: false,
    },
  ];

  const uploaded: string[] = [];
  const urls = await resolveReferenceImageUrls(refs, async (ref) => {
    uploaded.push(ref.id);
    return `https://img.berryon.art/${ref.id}.png`;
  });

  assert.deepEqual(uploaded, ["local"]);
  assert.deepEqual(urls, ["https://img.berryon.art/local.png"]);
});

test("resolveReferenceImageUrls rejects unresolved blob refs without a file", async () => {
  const refs: RefImage[] = [
    {
      id: "dangling",
      src: "blob:http://localhost/dangling",
      locked: false,
    },
  ];

  await assert.rejects(
    () => resolveReferenceImageUrls(refs, async () => "https://img.berryon.art/unused.png"),
    /local reference image/i,
  );
});
