import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { matchPath } from "react-router";
import { productionAppRoutePaths } from "./app-route-config";
import { compileAppRouteMatcher, compilePageRedirects } from "./hosting-config";

interface StaticRedirect {
  destination: string;
  source: string;
  status: string;
}

const legacyPublicRoutes = [
  ["/landing", "https://berryon.ai/"],
  ["/welcome", "https://berryon.ai/"],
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

function appMatcher(paths = productionAppRoutePaths()) {
  return new RegExp(compileAppRouteMatcher(paths).replace(/^\(\?i\)/, ""), "i");
}

test("hosting rejects encoded path slashes while leaving query values intact", () => {
  const source = readFileSync(new URL("../../Caddyfile", import.meta.url), "utf8");
  const expression = source.match(
    /@encoded_slash expression `\{http.request.uri\}\.matches\('([^']+)'\)`/,
  );
  assert.ok(expression, "missing raw URI encoded-slash boundary");
  const matcher = new RegExp(expression[1].replace(/^\(\?i\)/, ""), "i");
  for (const [uri, rejected] of [
    ["/review/project/a%2Fb", true],
    ["/review/invite/a%2fb?token=safe", true],
    ["/canvas/a%2Fb/nested", true],
    ["/home%2F?tab=billing", true],
    ["/review/project/example?token=a%2Fb", false],
    ["/home?returnPath=%2fprojects", false],
    ["/review/project/example", false],
    ["/review/project/a%252Fb", false],
  ] as const) {
    assert.equal(matcher.test(uri), rejected, uri);
  }
});

test("hosting routes match the production router without broadening review or asset paths", () => {
  const paths = productionAppRoutePaths();
  const matcher = appMatcher(paths);
  for (const [url, expected] of [
    ["/review/project/project-id", true],
    ["/review/project/project-id?token=link-token", true],
    ["/review/invite/invite-token", true],
    ["/REVIEW/PROJECT/project-id/", true],
    ["/review/project/project.id//", true],
    ["/review/project/project-id/unknown", false],
    ["/review/invite/invite-token/unknown", false],
    ["/review/project", false],
    ["/review/project/", false],
    ["/review/unrelated/project-id", false],
    ["/brand-kits/brand-id", true],
    ["/brand-kits/brand-id/unknown", false],
    ["/moodboards/board-id/unknown", false],
    ["/admin/unknown", false],
    ["/canvas/legacy/nested/path", true],
    ["/projects/legacy/nested/path", true],
    ["/assets", true],
    ["/assets/missing.js", false],
    ["/api", false],
    ["/api/user", false],
    ["/_server.caddy", false],
    ["/_app-routes.caddy", false],
    ["/_redirects.caddy", false],
    ["/dev/agent-panel-lab", false],
    ["/pricing", false],
    ["/__missing_public_page__", false],
  ] as const) {
    const { pathname } = new URL(url, "https://berryon.ai");
    assert.equal(matcher.test(pathname), expected, url);
    assert.equal(
      paths.some((path) => matchPath(path, pathname)),
      expected,
      `router ${url}`,
    );
  }
  for (const path of paths) {
    const pathname = path.replace(/:[\w-]+/g, "example.id").replace(/\*$/, "nested/path");
    assert.ok(matcher.test(pathname), path);
  }
});

test("hosting compiler follows router segment, splat, case and end-match semantics", () => {
  for (const path of ["/literal.v1", "/workspace/:workspace-id", "/legacy/*"]) {
    const matcher = appMatcher([path]);
    for (const pathname of [
      "/literal.v1",
      "/LITERAL.V1/",
      "/literal-v1",
      "/literal.v1/extra",
      "/workspace/example.id",
      "/workspace/example.id//",
      "/workspace/",
      "/workspace/example.id/extra",
      "/legacy",
      "/legacy/",
      "/legacy/nested/path",
      "/legacy//nested",
      "/legacy-other",
      "/prefix/legacy",
    ]) {
      assert.equal(
        matcher.test(pathname),
        Boolean(matchPath(path, pathname)),
        `${path}: ${pathname}`,
      );
    }
  }
});

test("new routes propagate through hosting compilation and unsupported patterns fail closed", () => {
  const paths = productionAppRoutePaths();
  assert.equal(appMatcher(paths).test("/new-workspace/workspace-id"), false);
  const matcher = appMatcher([...paths, "/new-workspace/:id", "/literal.v1"]);
  assert.ok(matcher.test("/new-workspace/workspace-id"));
  assert.equal(matcher.test("/new-workspace/workspace-id/unknown"), false);
  assert.ok(matcher.test("/literal.v1"));
  assert.equal(matcher.test("/literal-v1"), false);
  for (const path of ["*", "/*", "/", "/optional/:id?", "/files/name*", "/x/*/y", "/x/:id.json"]) {
    assert.throws(() => compileAppRouteMatcher([path]), /Unsupported hosting App route/);
  }
  assert.throws(() => compileAppRouteMatcher([]), /No production App routes/);
});

test("legacy redirect compilation preserves billing and launch queries", () => {
  const source = readFileSync(new URL("../../public/_redirects", import.meta.url), "utf8");
  const redirects = compilePageRedirects(source);
  for (const [from, destination] of [
    ["/home", "/app"],
    ["/canvas", "/projects"],
    ["/settings", "/app"],
    ["/landing", "https://berryon.ai/"],
    ["/scribble", "/clumsy-scribble-generator"],
    ["/zh-CN/scribble", "/zh-CN/clumsy-scribble-generator"],
    ["/ja/scribble", "/ja/clumsy-scribble-generator"],
    ["/ko/scribble", "/ko/clumsy-scribble-generator"],
  ]) {
    const rule = redirects.find((redirect) => redirect.startsWith(`redir ${from} `));
    assert.ok(rule, from);
    for (const query of [
      "",
      "tab=billing",
      "token=link-token&utm_source=review",
      "utm_source=taaft&utm_medium=referral&ref=taaft",
    ]) {
      assert.equal(
        rule.replace("{legacy_query}", query ? `?${query}` : ""),
        `redir ${from} ${destination}${query ? `?${query}` : ""} 301`,
      );
    }
  }
  assert.equal(redirects.length, readStaticRedirects().length);
  for (const source of ["/* /app 301", "/home /app?tab=billing 301", "/home /app 200"]) {
    assert.throws(() => compilePageRedirects(source), /Unsupported hosting redirect/);
  }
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

  assert.match(html, /\{ property: "og:url", content: siteUrl\("\/app"\) \}/);
  assert.match(html, /\.\.\.getDefaultSocialImageMeta\(\)/);
});

test("app robots allow answer-engine crawlers and block low-value scrapers", () => {
  const robots = readFileSync(new URL("../../public/robots.txt", import.meta.url), "utf8");

  assert.match(robots, /User-agent:\s*\*\nAllow:\s*\//);
  assert.doesNotMatch(robots, /User-agent:\s*\*\nDisallow:\s*\//);
  assert.doesNotMatch(robots, /Disallow:\s*\/app(?:\r?\n|$)/);
  assert.match(robots, /Sitemap:\s*https:\/\/berryon\.ai\/sitemap-index\.xml/);

  for (const bot of [
    "OAI-SearchBot",
    "Bingbot",
    "BingPreview",
    "Googlebot",
    "ChatGPT-User",
    "Applebot",
    "\\*",
  ]) {
    assert.match(
      robots,
      new RegExp(
        `User-agent:\\s*${bot}\\nAllow:\\s*/\\nDisallow:\\s*/app\\$\\nDisallow:\\s*/app/\\nDisallow:\\s*/app\\?\\nDisallow:\\s*/canvas`,
      ),
    );
  }

  for (const bot of ["CCBot", "Bytespider"]) {
    assert.match(robots, new RegExp(`User-agent:\\s*${bot}\\nDisallow:\\s*/`));
  }

  for (const bot of ["GPTBot", "ClaudeBot", "Google-Extended", "Applebot-Extended"]) {
    assert.doesNotMatch(robots, new RegExp(`User-agent:\\s*${bot}\\nDisallow:\\s*/`));
  }
});

test("legacy Open Graph image stays available for existing shares", () => {
  const png = readFileSync(new URL("../../public/og-image.png", import.meta.url));

  assert.equal(png.toString("ascii", 1, 4), "PNG");
  assert.equal(png.readUInt32BE(16), 1200);
  assert.equal(png.readUInt32BE(20), 630);
  assert.ok(png.byteLength > 50_000);
});
