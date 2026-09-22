import assert from "node:assert/strict";
import fs from "node:fs";

// Cloudflare's documented per-address opt-out preserves native mailto links.
// ponytail: only generated HTML anchors; no arbitrary user HTML is processed here.
function preserveEmailLinks(html) {
  return html.replace(
    /(?<!<!--email_off-->)<a\b[^>]*\bhref="mailto:[^"]*"[^>]*>[\s\S]*?<\/a>/gi,
    (link) => `<!--email_off-->${link}<!--/email_off-->`,
  );
}
function rewriteBuiltAssetUrls(html, generatedAssets, assetBaseUrl) {
  for (const file of generatedAssets) {
    const localUrl = `/assets/${file}`;
    const pattern = new RegExp(`(?<![\\w-])${RegExp.escape(localUrl)}`, "g");
    html = html.replace(pattern, new URL(`assets/${file}`, assetBaseUrl).href);
  }
  return html;
}
const contact = '<a href="mailto:hello@berryon.art">Contact</a>';
const testAssetBase = "https://assets.berryon.art/web-assets/";
const testAssetHtml = '<script src="/assets/entry-abc.js"></script>';
const rewrittenAssetHtml = rewriteBuiltAssetUrls(testAssetHtml, ["entry-abc.js"], testAssetBase);
assert.equal(
  rewrittenAssetHtml,
  '<script src="https://assets.berryon.art/web-assets/assets/entry-abc.js"></script>',
);
assert.equal(
  rewriteBuiltAssetUrls(rewrittenAssetHtml, ["entry-abc.js"], testAssetBase),
  rewrittenAssetHtml,
);
assert.equal(
  rewriteBuiltAssetUrls("/assets/entry-abcXjs", ["entry-abc.js"], testAssetBase),
  "/assets/entry-abcXjs",
);
assert.equal(preserveEmailLinks(contact), `<!--email_off-->${contact}<!--/email_off-->`);
assert.equal(preserveEmailLinks(preserveEmailLinks(contact)), preserveEmailLinks(contact));
assert.equal(preserveEmailLinks('<a href="/pricing">Plans</a>'), '<a href="/pricing">Plans</a>');
const clientDirectory = new URL("../build/client/", import.meta.url);
const assetBaseUrl = process.env.WEB_ASSET_BASE_URL?.trim();
let generatedAssets = [];
if (assetBaseUrl) {
  const parsedBaseUrl = new URL(assetBaseUrl.endsWith("/") ? assetBaseUrl : `${assetBaseUrl}/`);
  if (parsedBaseUrl.protocol !== "https:") throw new Error("WEB_ASSET_BASE_URL must use HTTPS");
  const publicAssets = new Set(
    fs
      .globSync("assets/**/*", { cwd: new URL("../public/", import.meta.url) })
      .map((file) => file.slice("assets/".length)),
  );
  generatedAssets = fs
    .globSync("assets/**/*", { cwd: clientDirectory })
    .map((file) => file.slice("assets/".length))
    .filter((file) => !publicAssets.has(file));
}
for (const file of fs.globSync("**/*.html", { cwd: clientDirectory })) {
  const url = new URL(file, clientDirectory);
  const html = fs.readFileSync(url, "utf8");
  const transformed = rewriteBuiltAssetUrls(
    preserveEmailLinks(html),
    generatedAssets,
    assetBaseUrl,
  );
  if (transformed !== html) fs.writeFileSync(url, transformed);
}
if (generatedAssets.length) {
  console.log(`[hosting] pointed ${generatedAssets.length} generated assets at ${assetBaseUrl}`);
}

// Page redirects live in _redirects (Zeabur's native extension). Migrated media
// redirects belong only in _redirects.caddy: the custom Caddyfile imports that
// file, preserves query strings, and accepts cross-origin destinations.
// Dumping hundreds of img.berryon.art rules into _redirects is redundant and can
// prevent the static service from publishing a new artifact.
const source = fs.readFileSync(new URL("../public/_redirects", import.meta.url), "utf8");
const rules = source.split(/\r?\n/).filter((line) => line.trim() && !line.trim().startsWith("#"));
const redirects = rules.map((line) => {
  const [from, to, status, ...extra] = line.trim().split(/\s+/);
  // ponytail: exact legacy paths only; add pattern compilation if the list gains
  // wildcard/conditional rules or destination queries. Fail instead of guessing.
  if (
    extra.length ||
    !/^\/[\w/-]+$/.test(from) ||
    !/^(?:https:\/\/[\w.-]+)?\/[\w/-]*$/.test(to) ||
    !["301", "308"].includes(status)
  ) {
    throw new Error(`Unsupported hosting redirect: ${line}`);
  }
  return `redir ${from} ${to}{legacy_query} ${status}`;
});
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
    asset.url !== `https://img.berryon.art/marketing/seo/${asset.sha256.slice(0, 16)}${from}`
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
const legacyAssetFallback = `@missing_legacy_web_asset {
  path /assets/*
  not file
}
redir @missing_legacy_web_asset https://assets.berryon.art/web-assets{http.request.uri.path}{legacy_query} 301`;
fs.writeFileSync(output, `${redirects.join("\n")}\n${legacyAssetFallback}\n`);
console.log(
  `[hosting] wrote ${rules.length} page redirects and ${mediaRedirects.length} media redirects`,
);
