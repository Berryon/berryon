#!/usr/bin/env node
// Render the homepage demo frame by frame on a virtual clock (see virtual-time.js), so every
// frame is a pure function of its index: no dropped frames, no timing jitter.
//
//   pnpm --filter web dev            # serves /dev/home-demo
//   node scripts/home-demo/capture.mjs "http://localhost:5173/dev/home-demo?film=1" out/ 50 30
//   ffmpeg -framerate 30 -i out/%05d.png -pix_fmt yuv420p -crf 16 demo.mp4

import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { launchChrome } from "./chrome.mjs";

const [url, outDir, seconds = "10", fps = "30", viewportArg = "1920x1080@1"] =
  process.argv.slice(2);
if (!url || !outDir) {
  console.error("usage: capture.mjs <url> <outDir> [seconds] [fps] [WxH@scale]");
  process.exit(1);
}
const [, vw, vh, vs] = viewportArg.match(/^(\d+)x(\d+)@([\d.]+)$/) ?? [];
const viewport = { width: Number(vw), height: Number(vh), scale: Number(vs) };
const here = dirname(fileURLToPath(import.meta.url));
const shim = await readFile(join(here, "virtual-time.js"), "utf8");

const chrome = await launchChrome(viewport);
try {
  await chrome.send("Page.addScriptToEvaluateOnNewDocument", { source: shim });
  await chrome.send("Page.navigate", { url });
  await chrome.waitForDemo();
  // Let the first paint land on real time before freezing the clock.
  await new Promise((resolve) => setTimeout(resolve, 1500));
  await chrome.evaluate("window.__virtualTime.start()");

  await mkdir(outDir, { recursive: true });
  const total = Math.round(Number(seconds) * Number(fps));
  const step = 1000 / Number(fps);
  const started = Date.now();
  for (let frame = 0; frame < total; frame++) {
    await chrome.evaluate(`window.__virtualTime.advance(${step})`);
    // Results that land mid-story decode on real time; wait for them before the shot.
    await chrome.settleImages();
    const { data } = await chrome.send("Page.captureScreenshot", { format: "png" });
    await writeFile(
      join(outDir, `${String(frame).padStart(5, "0")}.png`),
      Buffer.from(data, "base64"),
    );
  }
  const secs = (Date.now() - started) / 1000;
  console.log(`${total} frames in ${secs.toFixed(1)}s (${(total / secs).toFixed(1)} fps render)`);
} finally {
  await chrome.close();
}
