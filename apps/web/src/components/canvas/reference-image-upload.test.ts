import { strict as assert } from "node:assert";
import { test } from "node:test";
import type { ConfirmUploadResponse } from "@repo/shared";
import type { RefImage } from "./reference-image-stack";
import { applyReferenceImageUpload, uploadReferenceImageFile } from "./reference-image-upload";

test("uploadReferenceImageFile uses the ai image CDN upload contract", async () => {
  const file = { name: "reference.png", type: "image/png", size: 1234 } as File;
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
      putFile: async (uploadUrl, nextFile) => {
        calls.push({
          name: "put",
          payload: { uploadUrl, fileName: nextFile.name, contentType: nextFile.type },
        });
      },
      confirm: async (payload) => {
        calls.push({ name: "confirm", payload });
        return {
          id: "image-1",
          r2Url: "https://img.berryon.art/uploads/ref.png",
          width: payload.width,
          height: payload.height,
          fileSize: payload.fileSize,
          mimeType: payload.contentType,
          originalFileName: payload.filename,
        };
      },
    },
  );

  assert.equal(uploaded.r2Url, "https://img.berryon.art/uploads/ref.png");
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
    r2Url: "https://img.berryon.art/uploads/ref.png",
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
