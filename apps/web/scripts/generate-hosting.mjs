import assert from "node:assert/strict";
import fs from "node:fs";
import { productionAppRoutePaths } from "../src/lib/app-route-config.ts";
import { compileAppRouteMatcher, compilePageRedirects } from "../src/lib/hosting-config.ts";

// Cloudflare's documented per-address opt-out preserves native mailto links.
// ponytail: only generated HTML anchors; no arbitrary user HTML is processed here.
function preserveEmailLinks(html) {
  return html.replace(
    /(?<!<!--email_off-->)<a\b[^>]*\bhref="mailto:[^"]*"[^>]*>[\s\S]*?<\/a>/gi,
    (link) => `<!--email_off-->${link}<!--/email_off-->`,
  );
}

function validateManifestAssetUrls(manifest, assetBaseUrl, localAssets) {
  const assetPrefix = new URL("assets/", assetBaseUrl);

  function visit(value, key = "") {
    if (Array.isArray(value)) {
      for (const item of value) visit(item, key);
      return;
    }
    if (value && typeof value === "object") {
      for (const [childKey, childValue] of Object.entries(value)) visit(childValue, childKey);
      return;
    }
    if (typeof value !== "string" || !["module", "imports", "css", "url"].includes(key)) return;
    const url = URL.parse(value);
    if (
      !url ||
      url.origin !== assetPrefix.origin ||
      !url.pathname.startsWith(assetPrefix.pathname)
    ) {
      throw new Error(`React Router manifest ${key} is not a CDN asset URL: ${value}`);
    }
    const file = decodeURIComponent(url.pathname.slice(assetPrefix.pathname.length));
    if (!file || !localAssets.has(file)) {
      throw new Error(`React Router manifest ${key} has no matching build asset: ${value}`);
    }
  }

  visit(manifest);
}
const contact = '<a href="mailto:hello@berryon.ai">Contact</a>';
const testAssetBase = "https://assets.berryon.ai/web-assets/";
const testLocalAssets = new Set(["entry-abc.js", "route-abc.js"]);
assert.throws(
  () =>
    validateManifestAssetUrls(
      { entry: { module: "/assets/entry-abc.js" } },
      testAssetBase,
      testLocalAssets,
    ),
  /not a CDN asset URL/,
);
assert.doesNotThrow(() =>
  validateManifestAssetUrls(
    {
      entry: {
        imports: ["https://assets.berryon.ai/web-assets/assets/route-abc.js"],
        module: "https://assets.berryon.ai/web-assets/assets/entry-abc.js",
        css: ["https://assets.berryon.ai/web-assets/assets/route-abc.js#"],
      },
    },
    testAssetBase,
    testLocalAssets,
  ),
);
assert.equal(preserveEmailLinks(contact), `<!--email_off-->${contact}<!--/email_off-->`);
assert.equal(preserveEmailLinks(preserveEmailLinks(contact)), preserveEmailLinks(contact));
assert.equal(preserveEmailLinks('<a href="/pricing">Plans</a>'), '<a href="/pricing">Plans</a>');
const clientDirectory = new URL("../build/client/", import.meta.url);
const assetBaseUrl = process.env.WEB_ASSET_BASE_URL?.trim();
if (assetBaseUrl) {
  const parsedBaseUrl = new URL(assetBaseUrl.endsWith("/") ? assetBaseUrl : `${assetBaseUrl}/`);
  if (parsedBaseUrl.protocol !== "https:") throw new Error("WEB_ASSET_BASE_URL must use HTTPS");
  const manifestFiles = fs.globSync("assets/manifest-*.js", { cwd: clientDirectory });
  if (manifestFiles.length !== 1) {
    throw new Error(`Expected one React Router manifest, found ${manifestFiles.length}`);
  }
  const manifestSource = fs.readFileSync(new URL(manifestFiles[0], clientDirectory), "utf8");
  const assignment = manifestSource.match(/window\.__reactRouterManifest\s*=\s*({[\s\S]*});?\s*$/);
  if (!assignment) throw new Error(`Cannot parse React Router manifest: ${manifestFiles[0]}`);
  const localAssets = new Set(
    fs
      .globSync("assets/**/*", { cwd: clientDirectory })
      .map((file) => file.slice("assets/".length)),
  );
  validateManifestAssetUrls(JSON.parse(assignment[1]), parsedBaseUrl, localAssets);
  console.log(`[hosting] verified React Router manifest uses ${parsedBaseUrl.href}`);
}
for (const file of fs.globSync("**/*.html", { cwd: clientDirectory })) {
  const url = new URL(file, clientDirectory);
  const html = fs.readFileSync(url, "utf8");
  const transformed = preserveEmailLinks(html);
  if (transformed !== html) fs.writeFileSync(url, transformed);
}

// Page redirects live in _redirects (the production host's native extension).
// Migrated media
// redirects belong only in _redirects.caddy: the custom Caddyfile imports that
// file, preserves query strings, and accepts cross-origin destinations.
// Dumping hundreds of img.berryon.ai rules into _redirects is redundant and can
// prevent the static service from publishing a new artifact.
const source = fs.readFileSync(new URL("../public/_redirects", import.meta.url), "utf8");
const redirects = compilePageRedirects(source);
const pageRedirectCount = redirects.length;
const assets = JSON.parse(
  fs.readFileSync(
    new URL("../../../packages/shared/src/config/public-media-assets.json", import.meta.url),
    "utf8",
  ),
);
const mediaRedirects = Object.entries(assets).map(([from, asset]) => {
  if (
    !/^\/[\w/.-]+$/.test(from) ||
    from.includes("..") ||
    asset.url !== `https://img.berryon.ai/marketing/seo/${asset.sha256.slice(0, 16)}${from}`
  ) {
    throw new Error(`Invalid marketing asset redirect: ${from}`);
  }
  return `redir ${from} ${asset.url}{legacy_query} 301`;
});
redirects.push(...mediaRedirects);
const redirectSources = redirects.map((rule) => rule.split(/\s+/)[1]);
assert.equal(
  new Set(redirectSources).size,
  redirectSources.length,
  "Duplicate hosting redirect source",
);
fs.writeFileSync(new URL("../build/client/_redirects", import.meta.url), `${source.trimEnd()}\n`);
const output = new URL("../build/client/_redirects.caddy", import.meta.url);
fs.writeFileSync(output, `${redirects.join("\n")}\n`);
const appRoutes = productionAppRoutePaths();
fs.writeFileSync(
  new URL("_app-routes.caddy", clientDirectory),
  `# Generated from the production App route config.\n@app path_regexp app ${compileAppRouteMatcher(appRoutes)}\n`,
);
fs.copyFileSync(
  new URL("../Caddyfile", import.meta.url),
  new URL("_server.caddy", clientDirectory),
);
console.log(
  `[hosting] wrote server config, ${appRoutes.length} App routes, ${pageRedirectCount} page redirects and ${mediaRedirects.length} media redirects`,
);
