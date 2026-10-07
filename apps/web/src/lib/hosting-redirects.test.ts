import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

interface StaticRedirect {
  destination: string;
  source: string;
  status: string;
}

const legacyPublicRoutes = [
  ["/landing", "https://berryon.art/"],
  ["/welcome", "https://berryon.art/"],
] as const;

function readStaticRedirects() {
  const source = readFileSync(new URL("../../public/_redirects", import.meta.url), "utf8");
  return source
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const [source, destination, status] = line.split(/\s+/);
      return { destination, source, status };
    });
}

test("review deep links use the product shell while unknown paths stay outside the app", () => {
  const source = readFileSync(new URL("../../Caddyfile", import.meta.url), "utf8");
  const appMatcher = source.match(/^\s*@app path (.+)$/m);
  assert.ok(appMatcher, "missing app path matcher");
  const patterns = appMatcher[1].split(/\s+/);

  for (const [url, expected] of [
    ["/review/project/project-id", true],
    ["/review/project/project-id?token=link-token", true],
    ["/review/invite/invite-token", true],
    ["/__missing_public_page__", false],
    ["/review/unrelated/project-id", false],
    ["/review/project", false],
  ] as const) {
    const { pathname } = new URL(url, "https://berryon.art");
    const matches = patterns.some((pattern) =>
      pattern.endsWith("*") ? pathname.startsWith(pattern.slice(0, -1)) : pathname === pattern,
    );
    assert.equal(matches, expected, url);
  }

  assert.match(source, /handle @app\s*\{\s*rewrite \* \/__spa-fallback\.html\s+file_server\s*\}/);
  assert.match(source, /respond "Not Found" 404/);
  assert.doesNotMatch(source, /rewrite \* \/index\.html/);
});

test("hosting generator keeps CDN media redirects out of Zeabur _redirects", () => {
  const source = readFileSync(
    new URL("../../scripts/generate-hosting.mjs", import.meta.url),
    "utf8",
  );

  assert.match(source, /mediaRedirects/);
  assert.match(source, /build\/client\/_redirects\.caddy/);
  assert.doesNotMatch(source, /@missing_legacy_web_asset/);
  assert.match(source, /Duplicate hosting redirect source/);
  assert.match(source, /fs\.writeFileSync\(new URL\("\.\.\/build\/client\/_redirects"/);
  assert.match(source, /source\.trimEnd\(\)/);
  assert.doesNotMatch(source, /# Migrated marketing media/);
  assert.doesNotMatch(source, /mediaRules/);
});

test("hosting generator validates the React Router CDN manifest without rewriting assets", () => {
  const source = readFileSync(
    new URL("../../scripts/generate-hosting.mjs", import.meta.url),
    "utf8",
  );

  assert.match(source, /WEB_ASSET_BASE_URL/);
  assert.match(source, /validateManifestAssetUrls/);
  assert.match(source, /React Router manifest .* is not a CDN asset URL/);
  assert.match(source, /React Router manifest .* has no matching build asset/);
  assert.match(source, /assert\.throws/);
  assert.match(source, /assert\.doesNotThrow/);
  assert.doesNotMatch(source, /generatedAssets/);
  assert.doesNotMatch(source, /rewriteBuiltAssetUrls/);
});

test("static redirects mirror legacy app public routes", () => {
  const redirects = readStaticRedirects();

  for (const [source, destination] of legacyPublicRoutes) {
    const expected: StaticRedirect = { source, destination, status: "301" };
    assert.ok(
      redirects.some(
        (entry) =>
          entry.source === expected.source &&
          entry.destination === expected.destination &&
          entry.status === expected.status,
      ),
      `missing static redirect ${source}`,
    );
  }
});

test("route stylesheets use anonymous CORS like Vite dynamic CSS preloads", () => {
  const source = readFileSync(new URL("../root.tsx", import.meta.url), "utf8");

  assert.match(source, /<Links\s+crossOrigin="anonymous"\s*\/>/);
});

test("public pages are not globally noindexed while app routes keep their meta directive", () => {
  const headers = readFileSync(new URL("../../public/_headers", import.meta.url), "utf8");
  const html = readFileSync(new URL("../root.tsx", import.meta.url), "utf8");

  assert.doesNotMatch(headers, /X-Robots-Tag:\s*noindex,\s*nofollow/);
  assert.match(html, /\{ name: "robots", content: "noindex,nofollow" \}/);
});

test("app route exposes social preview metadata with absolute image URLs", () => {
  const html = readFileSync(new URL("../root.tsx", import.meta.url), "utf8");

  assert.match(html, /\{ property: "og:url", content: "https:\/\/berryon\.art\/app" \}/);
  assert.match(html, /\.\.\.getDefaultSocialImageMeta\(\)/);
});

test("app robots allow social previews while blocking unwanted training crawlers", () => {
  const robots = readFileSync(new URL("../../public/robots.txt", import.meta.url), "utf8");

  assert.match(robots, /User-agent:\s*\*\nAllow:\s*\//);
  assert.doesNotMatch(robots, /User-agent:\s*\*\nDisallow:\s*\//);

  for (const bot of ["GPTBot", "ClaudeBot", "CCBot", "Bytespider", "Google-Extended"]) {
    assert.match(robots, new RegExp(`User-agent:\\s*${bot}\\nDisallow:\\s*/`));
  }
});

test("legacy Open Graph image stays available for existing shares", () => {
  const png = readFileSync(new URL("../../public/og-image.png", import.meta.url));

  assert.equal(png.toString("ascii", 1, 4), "PNG");
  assert.equal(png.readUInt32BE(16), 1200);
  assert.equal(png.readUInt32BE(20), 630);
  assert.ok(png.byteLength > 50_000);
});
