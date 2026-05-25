import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";
import {
  getImageExportFileName,
  getImageExportFormatFromFileName,
  getImageExportFormatFromMimeType,
  getImageExportSourceFormat,
  shouldTranscodeImageForExport,
} from "./download-utils";

const source = readFileSync(resolve(import.meta.dirname, "./download-utils.ts"), "utf8");

test("download utilities lazy-load jszip for archive exports", () => {
  assert.doesNotMatch(source, /import JSZip from "jszip";/);
  assert.match(source, /const \{ default: JSZip \} = await import\("jszip"\);/);
});

test("download fallbacks isolate opened tabs", () => {
  const safeOpenMatches = source.match(/window\.open\(url, "_blank", SAFE_BLANK_OPEN_FEATURES\)/g);

  assert.equal(safeOpenMatches?.length, 2);
  assert.match(source, /SAFE_BLANK_OPEN_FEATURES = "noopener,noreferrer"/);
});

test("image export helpers normalize common image formats", () => {
  assert.equal(getImageExportFormatFromMimeType("image/jpeg"), "jpg");
  assert.equal(getImageExportFormatFromMimeType("image/pjpeg"), "jpg");
  assert.equal(getImageExportFormatFromFileName("poster.JPEG?cache=1"), "jpg");
  assert.equal(getImageExportFormatFromFileName("render.webp"), "webp");
});

test("image export helpers keep requested file extension", () => {
  assert.equal(getImageExportFileName("source.jpeg", "webp"), "source.webp");
  assert.equal(getImageExportFileName("source", "png"), "source.png");
  assert.equal(getImageExportFileName("   ", "jpg"), "image.jpg");
});

test("image export helpers only transcode when target format differs", () => {
  assert.equal(
    getImageExportSourceFormat({ mimeType: "image/jpeg", fileName: "source.png" }),
    "jpg",
  );
  assert.equal(shouldTranscodeImageForExport({ mimeType: "image/jpeg" }, "jpg"), false);
  assert.equal(shouldTranscodeImageForExport({ mimeType: "image/jpeg" }, "png"), true);
  assert.equal(
    shouldTranscodeImageForExport({ url: "data:image/webp;base64,AAAA" }, "webp"),
    false,
  );
});
