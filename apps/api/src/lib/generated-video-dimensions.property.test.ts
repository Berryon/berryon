import { readFileSync } from "node:fs";
import fc from "fast-check";
import { expect, it } from "vitest";
import { readGeneratedVideoDimensions } from "./generated-video-dimensions";

function box(type: string, ...children: Buffer[]) {
  const data = Buffer.concat([Buffer.alloc(8), ...children]);
  data.writeUInt32BE(data.length);
  data.write(type, 4);
  return data;
}

it("reads the video track in a bundled MP4 without decoding the media", () => {
  const video = readFileSync(new URL("../../../../examples/media/serum-1.mp4", import.meta.url));
  expect(readGeneratedVideoDimensions(video)).toEqual({ width: 960, height: 540 });
});

it("reads both track header versions and uses display orientation", () => {
  const dimension = fc.integer({ min: 1, max: 8192 });
  fc.assert(
    fc.property(dimension, dimension, fc.boolean(), fc.boolean(), (width, height, v1, rotated) => {
      const matrix = v1 ? 52 : 40;
      const header = Buffer.alloc(matrix + 44);
      header[0] = Number(v1);
      header.writeInt32BE(65536, matrix + (rotated ? 4 : 0));
      header.writeInt32BE(rotated ? -65536 : 65536, matrix + (rotated ? 12 : 16));
      header.writeUInt32BE(width * 65536, matrix + 36);
      header.writeUInt32BE(height * 65536, matrix + 40);
      const track = box(
        "trak",
        box("tkhd", header),
        box("mdia", box("hdlr", Buffer.alloc(8), Buffer.from("vide"))),
      );
      const video = box("moov", track);
      expect(readGeneratedVideoDimensions(video)).toEqual(
        rotated ? { width: height, height: width } : { width, height },
      );
      expect(readGeneratedVideoDimensions(video.subarray(0, -1))).toBeUndefined();
    }),
  );
});

it("leaves metadata fallback available for unknown or broken containers", () => {
  fc.assert(
    fc.property(fc.uint8Array(), (bytes) => {
      expect(() => readGeneratedVideoDimensions(Buffer.from(bytes))).not.toThrow();
    }),
  );
});
