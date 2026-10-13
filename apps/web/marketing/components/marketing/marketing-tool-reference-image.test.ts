import assert from "node:assert/strict";
import test from "node:test";
import { readReferenceImageFile } from "./marketing-tool-reference-image";

const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aNCkAAAAASUVORK5CYII=",
  "base64",
);

for (const type of ["image/jpeg", ""]) {
  test(`reads a real PNG reference with ${type || "empty"} browser MIME`, async () => {
    const file = new File([png], "angel.jpg", { type, lastModified: 123 });
    const result = await readReferenceImageFile(file);
    assert.equal(result.error, null);
    assert.ok(result.file);
    assert.equal(result.file.type, "image/png");
    assert.equal(result.file.name, file.name);
    assert.equal(result.file.lastModified, file.lastModified);
    assert.deepEqual(Buffer.from(await result.file.arrayBuffer()), png);
    if (!result.error) URL.revokeObjectURL(result.previewUrl);
  });
}

test("rejects unknown bytes and GIF despite a supported browser MIME", async () => {
  for (const bytes of [Buffer.from("not an image"), Buffer.from("GIF89a")]) {
    assert.deepEqual(
      await readReferenceImageFile(new File([bytes], "fake.png", { type: "image/png" })),
      { file: null, error: "referenceTypeUnsupported" },
    );
  }
});

test("retains the 20 MB reference image limit", async () => {
  const file = new File([png, new Uint8Array(20 * 1024 * 1024)], "large.png");
  assert.deepEqual(await readReferenceImageFile(file), { file: null, error: "referenceTooLarge" });
});

test("returns the localized error key when the file cannot be read", async () => {
  const file = new File([png], "unreadable.png");
  file.slice = () => {
    throw new Error("unreadable");
  };
  assert.deepEqual(await readReferenceImageFile(file), {
    file: null,
    error: "referenceReadFailed",
  });
});
