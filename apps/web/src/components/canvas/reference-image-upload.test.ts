import { strict as assert } from "node:assert";
import { test } from "node:test";
import type { ConfirmUploadResponse } from "@repo/shared";
import type { RefImage } from "./reference-image-stack";
import { applyReferenceImageUpload, uploadReferenceImageFile } from "./reference-image-upload";

function pngFile(type: string) {
  const bytes = new Uint8Array(1234);
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  return new File([bytes], "reference.png", { type, lastModified: 123 });
}

test("uploadReferenceImageFile uses the ai image CDN upload contract", async () => {
  const file = pngFile("image/png");
  const calls: Array<{ name: string; payload: unknown }> = [];

  const uploaded = await uploadReferenceImageFile(
    { file, projectId: "project-1" },
    {
      readDimensions: async () => ({ width: 320, height: 240 }),
      presign: async (payload) => {
        calls.push({ name: "presign", payload });
        return {
          uploadUrl: "https://r2.example/upload",
          cdnUrl: "",
          key: "uploads/ref.png",
          expiresIn: 900,
        };
      },
      putFile: async ({ uploadUrl }, nextFile) => {
        calls.push({
          name: "put",
          payload: { uploadUrl, fileName: nextFile.name, contentType: nextFile.type },
        });
      },
      confirm: async (payload) => {
        calls.push({ name: "confirm", payload });
        return {
          id: "image-1",
          r2Url: "https://img.berryon.ai/uploads/ref.png",
          width: payload.width,
          height: payload.height,
          fileSize: payload.fileSize,
          mimeType: payload.contentType,
          originalFileName: payload.filename,
        };
      },
    },
  );

  assert.equal(uploaded.r2Url, "https://img.berryon.ai/uploads/ref.png");
  assert.deepEqual(calls, [
    {
      name: "presign",
      payload: {
        projectId: "project-1",
        filename: "reference.png",
        contentType: "image/png",
        fileSize: 1234,
        width: 320,
        height: 240,
      },
    },
    {
      name: "put",
      payload: {
        uploadUrl: "https://r2.example/upload",
        fileName: "reference.png",
        contentType: "image/png",
      },
    },
    {
      name: "confirm",
      payload: {
        projectId: "project-1",
        key: "uploads/ref.png",
        filename: "reference.png",
        contentType: "image/png",
        fileSize: 1234,
        width: 320,
        height: 240,
      },
    },
  ]);
});

for (const type of ["image/jpeg", ""]) {
  test(`uploadReferenceImageFile normalizes ${type || "empty MIME"} through every upload step`, async () => {
    const file = pngFile(type);
    const seenTypes: string[] = [];
    await uploadReferenceImageFile(
      { projectId: "project-1", file },
      {
        readDimensions: async (normalized) => {
          seenTypes.push(normalized.type);
          assert.equal(normalized.name, file.name);
          assert.equal(normalized.lastModified, file.lastModified);
          return { width: 320, height: 240 };
        },
        presign: async (payload) => {
          seenTypes.push(payload.contentType);
          return { uploadUrl: "https://r2.example/upload", cdnUrl: "", key: "ref", expiresIn: 900 };
        },
        putFile: async (_url, normalized) => {
          seenTypes.push(normalized.type);
          assert.deepEqual(await normalized.arrayBuffer(), await file.arrayBuffer());
        },
        confirm: async (payload) => {
          seenTypes.push(payload.contentType);
          return {
            id: "image-1",
            r2Url: "https://img.example/ref",
            width: payload.width,
            height: payload.height,
            fileSize: payload.fileSize,
            mimeType: payload.contentType,
            originalFileName: payload.filename,
          };
        },
      },
    );
    assert.deepEqual(seenTypes, Array(4).fill("image/png"));
  });
}

test("uploadReferenceImageFile rejects unrecognized bytes before dimensions or requests", async () => {
  const unexpected = async (): Promise<never> => {
    assert.fail("unsupported file must not reach upload dependencies");
  };
  await assert.rejects(
    uploadReferenceImageFile(
      {
        projectId: "project-1",
        file: new File(["not an image"], "reference.png", { type: "image/png" }),
      },
      { readDimensions: unexpected, presign: unexpected, putFile: unexpected, confirm: unexpected },
    ),
  );
});

test("applyReferenceImageUpload stores CDN URL and clears local file", () => {
  const file = { name: "reference.png", type: "image/png", size: 1234 } as File;
  const ref: RefImage = {
    id: "upload-1",
    src: "blob:http://localhost/reference",
    file,
    locked: false,
    status: "uploading",
  };
  const uploaded: ConfirmUploadResponse = {
    id: "image-1",
    r2Url: "https://img.berryon.ai/uploads/ref.png",
    width: 320,
    height: 240,
    fileSize: 1234,
    mimeType: "image/png",
    originalFileName: "reference.png",
  };

  const ready = applyReferenceImageUpload(ref, uploaded);

  assert.equal(ready.src, uploaded.r2Url);
  assert.equal(ready.uploadedSrc, uploaded.r2Url);
  assert.equal(ready.status, "ready");
  assert.equal(ready.file, undefined);
});
