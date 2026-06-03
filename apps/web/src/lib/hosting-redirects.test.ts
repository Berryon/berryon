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
  ["/changelog", "https://berryon.art/changelog"],
  ["/image-tools", "https://berryon.art/image-tools"],
  ["/privacy", "https://berryon.art/privacy"],
  ["/terms", "https://berryon.art/terms"],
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

test("app host ships crawler noindex directives in static artifacts", () => {
  const headers = readFileSync(new URL("../../public/_headers", import.meta.url), "utf8");
  const html = readFileSync(new URL("../../index.html", import.meta.url), "utf8");

  assert.match(headers, /X-Robots-Tag:\s*noindex,\s*nofollow/);
  assert.match(html, /<meta name="robots" content="noindex,nofollow" \/>/);
});

test("app host exposes social preview metadata with absolute image URLs", () => {
  const html = readFileSync(new URL("../../index.html", import.meta.url), "utf8");

  assert.match(html, /<meta property="og:url" content="https:\/\/app\.berryon\.art\/" \/>/);
  assert.match(
    html,
    /<meta property="og:image" content="https:\/\/app\.berryon\.art\/assets\/og-image\.png" \/>/,
  );
  assert.match(html, /<meta property="og:image:width" content="1200" \/>/);
  assert.match(html, /<meta property="og:image:height" content="630" \/>/);
  assert.match(
    html,
    /<meta name="twitter:image" content="https:\/\/app\.berryon\.art\/assets\/og-image\.png" \/>/,
  );
});

test("app robots allow social previews while blocking unwanted training crawlers", () => {
  const robots = readFileSync(new URL("../../public/robots.txt", import.meta.url), "utf8");

  assert.match(robots, /User-agent:\s*\*\nAllow:\s*\//);
  assert.doesNotMatch(robots, /User-agent:\s*\*\nDisallow:\s*\//);

  for (const bot of ["GPTBot", "ClaudeBot", "CCBot", "Bytespider", "Google-Extended"]) {
    assert.match(robots, new RegExp(`User-agent:\\s*${bot}\\nDisallow:\\s*/`));
  }
});

test("generated app Open Graph image uses the expected social card dimensions", () => {
  const png = readFileSync(new URL("../../public/assets/og-image.png", import.meta.url));

  assert.equal(png.toString("ascii", 1, 4), "PNG");
  assert.equal(png.readUInt32BE(16), 1200);
  assert.equal(png.readUInt32BE(20), 630);
  assert.ok(png.byteLength > 50_000);
});
