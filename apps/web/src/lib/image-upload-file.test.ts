import assert from "node:assert/strict";
import test from "node:test";
import { normalizeImageFile } from "./image-upload-file";

const formats = [
  { type: "image/png", header: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] },
  { type: "image/jpeg", header: [0xff, 0xd8, 0xff] },
  { type: "image/webp", header: [0x52, 0x49, 0x46, 0x46, 4, 0, 0, 0, 0x57, 0x45, 0x42, 0x50] },
  { type: "image/gif", header: [0x47, 0x49, 0x46, 0x38, 0x37, 0x61] },
  { type: "image/gif", header: [0x47, 0x49, 0x46, 0x38, 0x39, 0x61] },
];

test("PNG bytes named angel.jpg normalize MIME without changing the file content or metadata", async () => {
  const bytes = new Uint8Array([...formats[0].header, 0, 1, 2, 254, 255]);
  const file = new File([bytes], "angel.jpg", { type: "image/jpeg", lastModified: 123456789 });
  const normalized = await normalizeImageFile(file);

  assert.ok(normalized instanceof File);
  assert.notEqual(normalized, file);
  assert.equal(normalized.type, "image/png");
  assert.equal(normalized.name, "angel.jpg");
  assert.equal(normalized.lastModified, file.lastModified);
  assert.equal(normalized.size, file.size);
  assert.deepEqual(new Uint8Array(await normalized.arrayBuffer()), bytes);
});

test("JPEG, WebP and both GIF signatures override incorrect or absent MIME and extensions", async () => {
  for (const { type, header } of formats) {
    for (const claimedType of ["", "application/octet-stream", "image/png"]) {
      const file = new File([new Uint8Array(header)], "unrelated.txt", { type: claimedType });
      assert.equal((await normalizeImageFile(file))?.type, type);
    }
  }
});

test("a matching canonical MIME returns the same File", async () => {
  for (const { type, header } of formats) {
    const file = new File([new Uint8Array(header)], "image", { type });
    assert.equal(await normalizeImageFile(file), file);
  }
});

test("unknown bytes and malformed headers are rejected even when claiming image MIME", async () => {
  const contents = [
    new Uint8Array(),
    new TextEncoder().encode("not an image"),
    new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0, 0, 0, 0]),
    new Uint8Array([0xff, 0xd8, 0]),
    new TextEncoder().encode("RIFF0000WAVE"),
    new TextEncoder().encode("NOPE0000WEBP"),
    new TextEncoder().encode("GIF88a"),
    new TextEncoder().encode("GIF89b"),
  ];
  for (const bytes of contents) {
    const file = new File([bytes], "image.png", { type: "image/png" });
    assert.equal(await normalizeImageFile(file), null);
  }
});

test("each supported signature must be complete", async () => {
  for (const { type, header } of formats) {
    for (let length = 0; length < header.length; length++) {
      const file = new File([new Uint8Array(header.slice(0, length))], "image", { type });
      assert.equal(
        await normalizeImageFile(file),
        null,
        `${type} header truncated to ${length} bytes`,
      );
    }
  }
});

test("normalization reads only a bounded header slice", async (t) => {
  const bytes = new Uint8Array(1024 * 1024);
  bytes.set(formats[0].header);
  const file = new File([bytes], "large.jpg", { type: "image/jpeg" });
  const slice = file.slice.bind(file);
  const reads: Array<[number | undefined, number | undefined]> = [];
  t.mock.method(file, "arrayBuffer", () => assert.fail("must not read the full file"));
  t.mock.method(file, "slice", (start?: number, end?: number) => {
    reads.push([start, end]);
    return slice(start, end);
  });

  assert.equal((await normalizeImageFile(file))?.type, "image/png");
  assert.deepEqual(reads, [[0, 12]]);
});
