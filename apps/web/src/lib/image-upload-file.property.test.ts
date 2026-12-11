/**
 * Bug class: an upload's image format taken from its file name or declared MIME type instead of
 * its bytes, so a PNG named `.jpg` (or a file with no type) is submitted with the wrong format.
 * Guards: dd1b3bb7a (detect formats from file content), 9234fbed8 (preserve uploaded image
 * extensions), ccec0fac6 (preserve image formats across generation).
 *
 * Properties: the detected type depends only on the leading bytes; name, size, bytes, and
 * modification time survive unchanged; and bytes without a supported signature are rejected
 * whatever the file claims to be.
 */
import assert from "node:assert/strict";
import test from "node:test";
import fc from "fast-check";
import { normalizeImageFile } from "./image-upload-file";

const SIGNATURES = [
  { type: "image/png", header: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] },
  { type: "image/jpeg", header: [0xff, 0xd8, 0xff] },
  // RIFF, any 4-byte size, WEBP.
  { type: "image/webp", header: [0x52, 0x49, 0x46, 0x46, -1, -1, -1, -1, 0x57, 0x45, 0x42, 0x50] },
  { type: "image/gif", header: [0x47, 0x49, 0x46, 0x38, 0x37, 0x61] },
  { type: "image/gif", header: [0x47, 0x49, 0x46, 0x38, 0x39, 0x61] },
] as const;

const claimedType = fc.constantFrom(
  "",
  "application/octet-stream",
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
  "image/heic",
  "text/plain",
);
const fileName = fc.oneof(
  fc.constantFrom("angel.jpg", "a.png", "photo.webp", "anim.gif", "noext", "x.txt", ".png", ""),
  fc.string({ maxLength: 20 }),
);
const byte = fc.integer({ min: 0, max: 255 });
const tail = fc.uint8Array({ maxLength: 64 });
const lastModified = fc.integer({ min: 0, max: 4_102_444_800_000 });

const signedBytes = fc
  .tuple(fc.constantFrom(...SIGNATURES), fc.array(byte, { minLength: 4, maxLength: 4 }), tail)
  .map(([signature, size, rest]) => {
    let sizeIndex = 0;
    const header = signature.header.map((value) => (value === -1 ? size[sizeIndex++] : value));
    return { type: signature.type, bytes: new Uint8Array([...header, ...rest]) };
  });

function hasSignature(bytes: Uint8Array): boolean {
  return SIGNATURES.some(({ header }) =>
    header.every((value, index) => value === -1 || bytes[index] === value),
  );
}

test("the detected type comes from the bytes alone and the file content is preserved", async () => {
  await fc.assert(
    fc.asyncProperty(
      signedBytes,
      fileName,
      claimedType,
      lastModified,
      async ({ type, bytes }, name, claimed, modified) => {
        const file = new File([bytes], name, { type: claimed, lastModified: modified });
        const normalized = await normalizeImageFile(file);
        assert.ok(normalized);
        assert.equal(normalized.type, type);
        assert.equal(normalized.name, name);
        assert.equal(normalized.size, bytes.length);
        assert.equal(normalized.lastModified, modified);
        assert.deepEqual(new Uint8Array(await normalized.arrayBuffer()), bytes);
        if (claimed === type) assert.equal(normalized, file);
      },
    ),
  );
});

test("bytes without a supported image signature are rejected whatever the file claims", async () => {
  await fc.assert(
    fc.asyncProperty(
      fc.uint8Array({ maxLength: 64 }).filter((bytes) => !hasSignature(bytes)),
      fileName,
      claimedType,
      async (bytes, name, claimed) => {
        const file = new File([bytes], name, { type: claimed });
        assert.equal(await normalizeImageFile(file), null);
      },
    ),
  );
});

test("a truncated signature is never mistaken for an image", async () => {
  await fc.assert(
    fc.asyncProperty(signedBytes, fileName, claimedType, async ({ bytes }, name, claimed) => {
      const signature = SIGNATURES.find(({ header }) =>
        header.every((value, index) => value === -1 || bytes[index] === value),
      );
      assert.ok(signature);
      const truncated = bytes.slice(0, signature.header.length - 1);
      fc.pre(!hasSignature(truncated));
      assert.equal(await normalizeImageFile(new File([truncated], name, { type: claimed })), null);
    }),
  );
});
