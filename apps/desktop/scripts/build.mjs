import { rmSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const desktopDir = path.resolve(__dirname, "..");
const distDir = path.join(desktopDir, "dist");

rmSync(distDir, { recursive: true, force: true });

await build({
  entryPoints: [path.join(desktopDir, "src/main/index.ts")],
  outfile: path.join(distDir, "main/index.cjs"),
  bundle: true,
  platform: "node",
  format: "cjs",
  target: "node24",
  external: ["electron", "electron-updater"],
  sourcemap: true,
});

await build({
  entryPoints: [path.join(desktopDir, "src/preload/index.ts")],
  outfile: path.join(distDir, "preload/index.cjs"),
  bundle: true,
  platform: "node",
  format: "cjs",
  target: "node24",
  external: ["electron"],
  sourcemap: true,
});

await build({
  entryPoints: [path.join(desktopDir, "src/backend/entry.ts")],
  outfile: path.join(distDir, "backend/entry.mjs"),
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node24",
  banner: {
    js: 'import { createRequire as __createRequire } from "node:module"; const require = __createRequire(import.meta.url);',
  },
  external: [
    "sharp",
    "@electric-sql/pglite",
    "@fontpkg/noto-sans-cjk-sc",
    "dejavu-fonts-ttf",
    "@mastra/pg",
    "@mastra/core",
    "fontkit",
    "postgres",
    "undici",
    "@sentry/node",
    "@sentry/hono",
  ],
  sourcemap: true,
});

console.log("[desktop:build] Built main, preload, and backend bundles.");
