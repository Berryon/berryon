#!/usr/bin/env node
// Render "Introducing Berryon" for one locale: frame-exact capture, then H.264 for the web.
// Needs the web dev server (serving /dev/home-film) and ffmpeg.
//
//   node scripts/home-demo/render-film.mjs http://localhost:5173 en out/introducing-en.mp4

import { execFile } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const [origin = "http://localhost:5173", locale = "en", output] = process.argv.slice(2);
if (!output) {
  console.error("usage: render-film.mjs <origin> <en|zh-CN> <output.mp4>");
  process.exit(1);
}
const FPS = 30;
const SECONDS = 66;
const here = dirname(fileURLToPath(import.meta.url));
const run = promisify(execFile);
const frames = await mkdtemp(join(tmpdir(), `home-film-${locale}-`));

try {
  await run(
    "node",
    [
      join(here, "capture.mjs"),
      `${origin}/dev/home-film?locale=${locale}`,
      frames,
      String(SECONDS),
      String(FPS),
    ],
    { maxBuffer: 16 * 1024 * 1024 },
  );
  await run("ffmpeg", [
    "-v",
    "error",
    "-y",
    "-framerate",
    String(FPS),
    "-i",
    join(frames, "%05d.png"),
    "-c:v",
    "libx264",
    "-preset",
    "slow",
    "-crf",
    "18",
    "-pix_fmt",
    "yuv420p",
    "-movflags",
    "+faststart",
    output,
  ]);
  console.log(output);
} finally {
  await rm(frames, { recursive: true, force: true });
}
