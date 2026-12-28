import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import sharp from "sharp";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { renderVideoStoryboard } from "./video-storyboard";

const run = promisify(execFile);
const ffmpeg = process.platform === "darwin" ? "ffmpeg" : "/usr/bin/ffmpeg";
const available = await run(ffmpeg, ["-version"]).then(
  () => true,
  () => false,
);

describe.skipIf(!available)("video storyboard", () => {
  let directory = "";
  beforeAll(async () => {
    directory = await mkdtemp(join(tmpdir(), "berryon-storyboard-test-"));
  });
  afterAll(() => rm(directory, { force: true, recursive: true }));

  async function clip(size: string, extension: string) {
    const path = join(directory, `${size}.${extension}`);
    const colors = ["red", "lime", "blue", "white"];
    const inputs = colors.flatMap((color) => [
      ...["-f", "lavfi", "-i", `color=c=${color}:s=${size}:r=10:d=1`],
    ]);
    const codec = extension === "webm" ? "libvpx" : "mpeg4";
    await run(ffmpeg, [
      ...["-v", "error", "-y", ...inputs],
      ...["-filter_complex", "concat=n=4:v=1", "-c:v", codec, "-b:v", "2M", path],
    ]);
    return readFile(path);
  }

  async function colorAt(sheet: Buffer, left: number, top: number) {
    const { data } = await sharp(sheet)
      .extract({ left, top, width: 1, height: 1 })
      .raw()
      .toBuffer({ resolveWithObject: true });
    return [...data].map((value) => (value > 128 ? 1 : 0)).join("");
  }

  it.each([
    ["320x180", "mp4", 1280, 720, 2],
    ["180x320", "webm", 1440, 640, 4],
  ])("lays a %s %s clip out in time order", async (size, extension, width, height, columns) => {
    const sheet = await renderVideoStoryboard(await clip(size, extension));
    expect(await sharp(sheet).metadata()).toMatchObject({ format: "jpeg", width, height });
    const rows = 4 / columns;
    const cells = await Promise.all(
      [0, 1, 2, 3].map((index) =>
        colorAt(
          sheet,
          Math.floor(((index % columns) + 0.5) * (width / columns)),
          Math.floor((Math.floor(index / columns) + 0.5) * (height / rows)),
        ),
      ),
    );
    expect(cells).toEqual(["100", "010", "001", "111"]);
  });

  it("refuses a playlist that points at other files", async () => {
    const playlist = "#EXTM3U\n#EXTINF:1,\nfile:///etc/hosts\n#EXT-X-ENDLIST\n";
    await expect(renderVideoStoryboard(Buffer.from(playlist))).rejects.toThrow();
  });
});
