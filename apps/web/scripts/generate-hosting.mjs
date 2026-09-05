import fs from "node:fs";

// Keep _redirects as the only redirect list. Caddy's native redirects preserve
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
const output = new URL("../build/client/_redirects.caddy", import.meta.url);
fs.writeFileSync(output, `${redirects.join("\n")}\n`);
console.log(`[hosting] wrote ${redirects.length} query-preserving redirects`);
