import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

interface VercelRedirect {
  destination?: string;
  permanent?: boolean;
  source?: string;
}

interface VercelConfig {
  headers?: Array<{ headers?: Array<{ key?: string; value?: string }>; source?: string }>;
  redirects?: VercelRedirect[];
  rewrites?: Array<{ destination?: string; source?: string }>;
}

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

function readVercelConfig() {
  return JSON.parse(
    readFileSync(new URL("../../vercel.json", import.meta.url), "utf8"),
  ) as VercelConfig;
}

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

test("app host redirects legacy public growth paths at the edge", () => {
  const redirects = readVercelConfig().redirects ?? [];

  for (const [source, destination] of legacyPublicRoutes) {
    assert.deepEqual(
      redirects.find((redirect) => redirect.source === source),
      {
        source,
        destination,
        permanent: true,
      },
    );
  }
});

test("Zeabur static redirects mirror legacy app public routes", () => {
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

test("app host remains noindex while preserving SPA fallback", () => {
  const config = readVercelConfig();
  assert.deepEqual(config.rewrites, [{ source: "/(.*)", destination: "/index.html" }]);
  assert.equal(
    config.headers?.some((entry) =>
      entry.headers?.some(
        (header) => header.key === "X-Robots-Tag" && header.value === "noindex, nofollow",
      ),
    ),
    true,
  );
});
