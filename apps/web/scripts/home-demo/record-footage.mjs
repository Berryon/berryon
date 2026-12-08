#!/usr/bin/env node
// Record the homepage demo as film footage: the bare app (1440×900) at 2× on the virtual clock,
// frames piped straight into FFmpeg so nothing large lands on disk. The film itself is a
// HyperFrames project (film/introducing) that places and frames this footage.
//
//   node scripts/home-demo/record-footage.mjs http://localhost:5173 en out/app-en.mp4 [seconds] [fps]
//
// The film speeds shots up by non-integer rates; 60 fps footage keeps those frame steps even.

import { spawn } from "node:child_process";
import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { launchChrome } from "./chrome.mjs";

const [origin = "http://localhost:5173", locale = "en", output, seconds = "46", fps = "60"] =
  process.argv.slice(2);
if (!output) {
  console.error("usage: record-footage.mjs <origin> <en|zh-CN> <output.mp4> [seconds] [fps]");
  process.exit(1);
}
const FPS = Number(fps);
const here = dirname(fileURLToPath(import.meta.url));
const shim = await readFile(join(here, "virtual-time.js"), "utf8");

const ffmpeg = spawn(
  "ffmpeg",
  [
    "-v",
    "error",
    "-y",
    "-f",
    "image2pipe",
    "-framerate",
    String(FPS),
    "-c:v",
    "png",
    "-i",
    "-",
    // Near-lossless: the film scales and pushes into this footage.
    "-c:v",
    "libx264",
    "-preset",
    "slow",
    "-crf",
    "10",
    "-pix_fmt",
    "yuv420p",
    "-movflags",
    "+faststart",
    output,
  ],
  { stdio: ["pipe", "inherit", "inherit"] },
);
const encoded = new Promise((resolve, reject) =>
  ffmpeg.on("close", (code) => (code === 0 ? resolve() : reject(new Error(`ffmpeg ${code}`)))),
);

const chrome = await launchChrome({ width: 1440, height: 900, scale: 2 });
try {
  await chrome.send("Page.addScriptToEvaluateOnNewDocument", { source: shim });
  await chrome.send("Page.navigate", {
    url: `${origin}/dev/home-demo?film=1&footage=1&locale=${locale}`,
  });
  await chrome.waitForDemo();
  await new Promise((resolve) => setTimeout(resolve, 1500));
  await chrome.evaluate("window.__virtualTime.start()");

  const total = Math.round(Number(seconds) * FPS);
  const started = Date.now();
  for (let frame = 0; frame < total; frame++) {
    await chrome.evaluate(`window.__virtualTime.advance(${1000 / FPS})`);
    await chrome.settleImages();
    const { data } = await chrome.send("Page.captureScreenshot", { format: "png" });
    if (!ffmpeg.stdin.write(Buffer.from(data, "base64"))) {
      await new Promise((resolve) => ffmpeg.stdin.once("drain", resolve));
    }
  }
  const secs = (Date.now() - started) / 1000;
  console.log(`${total} frames in ${secs.toFixed(1)}s → ${output}`);
} finally {
  ffmpeg.stdin.end();
  await chrome.close();
}
await encoded;
