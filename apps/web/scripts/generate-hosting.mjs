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
const contact = '<a href="mailto:hello@berryon.art">Contact</a>';
assert.equal(preserveEmailLinks(contact), `<!--email_off-->${contact}<!--/email_off-->`);
assert.equal(preserveEmailLinks(preserveEmailLinks(contact)), preserveEmailLinks(contact));
assert.equal(preserveEmailLinks('<a href="/pricing">Plans</a>'), '<a href="/pricing">Plans</a>');
const clientDirectory = new URL("../build/client/", import.meta.url);
for (const file of fs.globSync("**/*.html", { cwd: clientDirectory })) {
  const url = new URL(file, clientDirectory);
  const html = fs.readFileSync(url, "utf8");
  const transformed = preserveEmailLinks(html);
  if (transformed !== html) fs.writeFileSync(url, transformed);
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
fs.writeFileSync(new URL("../build/client/_redirects", import.meta.url), `${source.trimEnd()}\n`);
const output = new URL("../build/client/_redirects.caddy", import.meta.url);
fs.writeFileSync(output, `${redirects.join("\n")}\n`);
console.log(
  `[hosting] wrote ${rules.length} page redirects and ${mediaRedirects.length} media redirects`,
);
