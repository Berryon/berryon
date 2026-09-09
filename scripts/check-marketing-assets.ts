import assert from "node:assert/strict";
import { existsSync, globSync, readFileSync } from "node:fs";
import path from "node:path";
import { marketingAssets } from "../apps/web/marketing/lib/marketing-assets";

export function checkMarketingAssets(root: string): void {
  const client = path.join(root, "apps/web/build/client");
  const redirects = readFileSync(path.join(client, "_redirects"), "utf8");
  const caddy = readFileSync(path.join(client, "_redirects.caddy"), "utf8");
  assert.ok(Object.keys(marketingAssets).length > 0, "empty marketing manifest");
  for (const [src, asset] of Object.entries(marketingAssets)) {
    assert.match(asset.sha256, /^[a-f0-9]{64}$/);
    assert.equal(
      asset.url,
      `https://img.berryon.art/marketing/seo/${asset.sha256.slice(0, 16)}${src}`,
    );
    assert.ok(asset.bytes > 0, `${src}: missing size`);
    assert.ok(!existsSync(path.join(client, src)), `${src}: still in deployment`);
    assert.ok(
      !redirects.includes(`${src} ${asset.url} 301`),
      `${src}: CDN media must not use Zeabur _redirects`,
    );
    assert.ok(caddy.includes(`redir ${src} ${asset.url}{legacy_query} 301\n`), src);
  }
  assert.ok(
    !redirects.includes("img.berryon.art/marketing/seo/"),
    "Zeabur _redirects must not ingest CDN media rules",
  );
  for (const file of globSync("**/*.html", { cwd: client })) {
    const html = readFileSync(path.join(client, file), "utf8");
    const markup = (html.match(/<(?:img|source|video|link|meta)\b[^>]*>/g) ?? []).join("\n");
    for (const [, value] of markup.matchAll(/(?:src|srcSet|poster|href|content)="([^"]+)"/gi)) {
      for (const candidate of value.split(/[\s,]+/)) {
        const src = candidate.replace(/^https:\/\/berryon\.art(?=\/)/, "");
        assert.ok(
          !Object.hasOwn(marketingAssets, src),
          `${file}: still requesting migrated media from origin: ${src}`,
        );
      }
    }
    for (const schema of html.matchAll(
      /<script type="application\/ld\+json">([\s\S]*?)<\/script>/g,
    )) {
      for (const src of Object.keys(marketingAssets)) {
        assert.ok(
          !schema[1].includes(`"https://berryon.art${src}"`),
          `${file}: JSON-LD still references origin: ${src}`,
        );
      }
    }
  }
}
