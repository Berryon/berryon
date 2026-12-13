import assert from "node:assert/strict";
import test from "node:test";
import {
  applyExifOrientationToSvg,
  type ExifOrientation,
  readExifOrientation,
} from "./inkvec-exif";

function buildTiffHeader(orientation: number, littleEndian: boolean): Uint8Array {
  const buf = new Uint8Array(26);
  const view = new DataView(buf.buffer);
  buf.set(littleEndian ? [0x49, 0x49] : [0x4d, 0x4d], 0);
  view.setUint16(2, 0x002a, littleEndian);
  view.setUint32(4, 8, littleEndian);
  view.setUint16(8, 1, littleEndian);
  view.setUint16(10, 0x0112, littleEndian);
  view.setUint16(12, 3, littleEndian);
  view.setUint32(14, 1, littleEndian);
  view.setUint16(18, orientation, littleEndian);
  return buf;
}

function buildExifJpeg(orientation: number, littleEndian = true): Uint8Array {
  const tiff = buildTiffHeader(orientation, littleEndian);
  const segLen = 2 + 6 + tiff.length;
  const out = new Uint8Array(4 + segLen + 2);
  out.set([0xff, 0xd8, 0xff, 0xe1], 0);
  new DataView(out.buffer).setUint16(4, segLen, false);
  out.set(Buffer.from("Exif\0\0"), 6);
  out.set(tiff, 12);
  out.set([0xff, 0xd9], 4 + segLen);
  return out;
}

test("readExifOrientation parses JPEG (LE/BE), PNG eXIf, and WebP EXIF chunks", () => {
  for (let o = 1; o <= 8; o++) {
    assert.equal(readExifOrientation(buildExifJpeg(o, true)), o as ExifOrientation);
    assert.equal(readExifOrientation(buildExifJpeg(o, false)), o as ExifOrientation);
  }

  const tiff = buildTiffHeader(6, false);
  const png = new Uint8Array(8 + 12 + tiff.length + 12);
  png.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0);
  new DataView(png.buffer).setUint32(8, tiff.length, false);
  png.set(Buffer.from("eXIf"), 12);
  png.set(tiff, 16);
  assert.equal(readExifOrientation(png), 6);

  const webp = new Uint8Array(12 + 8 + tiff.length);
  webp.set(Buffer.from("RIFF"), 0);
  webp.set(Buffer.from("WEBP"), 8);
  webp.set(Buffer.from("EXIF"), 12);
  new DataView(webp.buffer).setUint32(16, tiff.length, true);
  webp.set(tiff, 20);
  assert.equal(readExifOrientation(webp), 6);
  assert.equal(readExifOrientation(new Uint8Array([1, 2, 3])), 1);
});

test("applyExifOrientationToSvg rotates viewBox and wraps shapes for orientations 2..8", () => {
  const src =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="-0.5 -0.5 128 96" width="128" height="96"><path d="M0 0h10v10z"/></svg>';
  assert.equal(applyExifOrientationToSvg(src, 1), src);

  const o6 = applyExifOrientationToSvg(src, 6);
  assert.match(o6, /viewBox="0 0 96 128"/);
  assert.match(o6, /width="96" height="128"/);
  assert.match(o6, /<g transform="translate\(96 0\) rotate\(90\) translate\(0.5 0.5\)">/);

  const o8 = applyExifOrientationToSvg(src, 8);
  assert.match(o8, /viewBox="0 0 96 128"/);
  assert.match(o8, /<g transform="translate\(0 128\) rotate\(-90\) translate\(0.5 0.5\)">/);

  const o3 = applyExifOrientationToSvg(src, 3);
  assert.match(o3, /viewBox="0 0 128 96"/);
  assert.match(o3, /<g transform="translate\(128 96\) scale\(-1 -1\) translate\(0.5 0.5\)">/);
});
