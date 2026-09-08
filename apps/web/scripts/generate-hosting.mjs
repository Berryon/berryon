import fs from "node:fs";

// Page redirects live in _redirects; migrated media redirects come from the manifest.
// Caddy's native redirects preserve
// query strings; Zeabur's _redirects extension drops them on legacy paths.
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
  fs.readFileSync(new URL("../marketing/data/asset-manifest.json", import.meta.url), "utf8"),
);
const mediaRules = Object.entries(assets).map(([from, asset]) => {
  if (
    !/^\/[\w/.-]+$/.test(from) ||
    from.includes("..") ||
    asset.url !== `https://img.berryon.art/marketing/seo/${asset.sha256.slice(0, 16)}${from}`
  ) {
    throw new Error(`Invalid marketing asset redirect: ${from}`);
  }
  return `${from} ${asset.url} 301`;
});
redirects.push(
  ...mediaRules.map((rule) => {
    const [from, to] = rule.split(" ");
    return `redir ${from} ${to}{legacy_query} 301`;
  }),
);
fs.writeFileSync(
  new URL("../build/client/_redirects", import.meta.url),
  `${source.trimEnd()}\n\n# Migrated marketing media\n${mediaRules.join("\n")}\n`,
);
const output = new URL("../build/client/_redirects.caddy", import.meta.url);
fs.writeFileSync(output, `${redirects.join("\n")}\n`);
console.log(`[hosting] wrote ${redirects.length} query-preserving redirects`);
