import { execFileSync } from "node:child_process";
import { cpSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const root = import.meta.dirname;
const dist = resolve(root, "../dist/guest");
const source = resolve(root, "../apps/web/build/client");
execFileSync("pnpm", ["--filter", "@repo/web", "build:bundle"], {
  cwd: resolve(root, ".."),
  stdio: "inherit",
  env: {
    ...process.env,
    NODE_ENV: "production",
    VITE_API_URL: "",
    VITE_SELF_HOST_MODE: "true",
    VITE_LOCAL_EMAIL_LOGIN: "true",
    VITE_DEV_MOCK_SESSION: "false",
    VITE_GA_MEASUREMENT_ID: "",
    VITE_SENTRY_DSN: "",
    VITE_TURNSTILE_SITE_KEY: "",
    VITE_GOOGLE_CLIENT_ID: "",
  },
});
rmSync(dist, { recursive: true, force: true });
for (const name of [
  "index.html",
  "assets",
  "audio",
  "node-flow",
  "favicon.ico",
  "apple-touch-icon.png",
  "version.json",
  "favicon-48x48.png",
  "favicon-32.png",
  "favicon-16.png",
  "real-assets",
  "skill-samples",
  "seedream-layerize",
]) {
  cpSync(resolve(source, name), resolve(dist, name), {
    recursive: true,
    filter: (path) => !path.endsWith(".map"),
  });
}
renameSync(`${dist}/index.html`, `${dist}/editor.html`);
cpSync(resolve(root, "catalog.js"), resolve(dist, "catalog.js"));
for (const name of ["media", "projects"])
  cpSync(resolve(root, name), `${dist}/examples/${name}`, { recursive: true });
cpSync(resolve(root, "demo"), dist, { recursive: true });
writeFileSync(`${dist}/robots.txt`, "User-agent: *\nDisallow: /\n");
const html = readFileSync(`${dist}/editor.html`, "utf8").replace(
  /<link rel="preconnect"[^>]*>/g,
  "",
);
writeFileSync(
  `${dist}/editor.html`,
  html.replace(
    "<head>",
    `<head><meta http-equiv="Content-Security-Policy" content="default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' https://cdn.tldraw.com https://img.berryon.ai data: blob:; media-src 'self' data: blob:; worker-src 'self' blob:; font-src 'self' https://img.berryon.ai https://cdn.tldraw.com data: blob:; connect-src 'self' blob: data: https://cdn.tldraw.com https://img.berryon.ai; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' blob:; object-src 'none'; form-action 'none'; base-uri 'none'">`,
  ),
);
writeFileSync(
  `${dist}/_headers`,
  "/*\n  Referrer-Policy: no-referrer\n  X-Content-Type-Options: nosniff\n  X-Frame-Options: SAMEORIGIN\n  X-Robots-Tag: noindex, nofollow\n  Cache-Control: no-cache\n",
);
