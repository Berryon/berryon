#!/usr/bin/env node
// Render the homepage demo's static stills (loading poster and finished board) for each locale,
// from the same script the live demo plays. Needs the web dev server and `cwebp`.
//
//   node scripts/home-demo/stills.mjs http://localhost:5173

import { execFile } from "node:child_process";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { launchChrome } from "./chrome.mjs";

const [origin = "http://localhost:5173"] = process.argv.slice(2);
const here = dirname(fileURLToPath(import.meta.url));
const outDir = join(here, "../../public/home-demo");
const work = await mkdtemp(join(tmpdir(), "home-demo-stills-"));
const run = promisify(execFile);

await mkdir(outDir, { recursive: true });
const chrome = await launchChrome({ width: 1600, height: 1000, scale: 2 });
try {
  for (const locale of ["en", "zh-CN"]) {
    for (const still of ["start", "board"]) {
      await chrome.send("Page.navigate", {
        url: `${origin}/dev/home-demo?locale=${locale}&still=${still}`,
      });
      await new Promise((resolve) => setTimeout(resolve, 500));
      await chrome.waitForDemo();
      await new Promise((resolve) => setTimeout(resolve, 2000));
      await chrome.settleImages();
      const box = await chrome.evaluate(
        "(() => { const r = document.querySelector('[data-home-demo-stage]').getBoundingClientRect(); return { x: r.left, y: r.top, width: r.width, height: r.height }; })()",
      );
      const { data } = await chrome.send("Page.captureScreenshot", {
        format: "png",
        clip: { ...box, scale: 1 },
      });
      const png = join(work, `${still}-${locale}.png`);
      await writeFile(png, Buffer.from(data, "base64"));
      const webp = join(outDir, `${still}-${locale}.webp`);
      await run("cwebp", ["-quiet", "-q", "82", "-m", "6", png, "-o", webp]);
      console.log(webp);
    }
  }
} finally {
  await chrome.close();
  await rm(work, { recursive: true, force: true });
}
