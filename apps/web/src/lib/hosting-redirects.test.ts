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
