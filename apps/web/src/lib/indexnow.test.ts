import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { publicNoindexPaths, publicPrerenderPaths } from "../../public-routes";
import {
  buildIndexNowRequest,
  DEFAULT_INDEXNOW_PATHS,
  findIndexNowKey,
  INDEXNOW_ENDPOINT,
  INDEXNOW_ORIGIN,
  parseIndexNowArgs,
  runIndexNow,
  toIndexNowUrl,
} from "../../scripts/indexnow-submit.ts";

const keyInfo = findIndexNowKey();

test("public IndexNow key file is hosted at the site root", () => {
  assert.match(keyInfo.key, /^[a-f0-9]{32}$/);
  assert.equal(keyInfo.fileName, `${keyInfo.key}.txt`);
  assert.equal(keyInfo.keyLocation, `${INDEXNOW_ORIGIN}/${keyInfo.fileName}`);
});

test("default IndexNow batch covers core landers that are actually prerendered", () => {
  const defaults = new Set<string>(DEFAULT_INDEXNOW_PATHS);
  const prerendered = new Set(publicPrerenderPaths);
  const noindex = new Set(publicNoindexPaths);
  for (const route of [
    "/",
    "/megastructure",
    "/ai-megastructure-video",
    "/megalophobia-pictures",
    "/seedream-5-lite",
    "/styles",
    "/pricing",
  ]) {
    assert.ok(defaults.has(route), route);
  }
  assert.equal(defaults.has("/photo-to-cartoon"), false);
  assert.equal(defaults.has("/ai-thumbnail-generator"), false);
  for (const route of DEFAULT_INDEXNOW_PATHS) {
    assert.ok(prerendered.has(route), route);
    assert.equal(noindex.has(route), false, `${route} is noindex and must not be in IndexNow`);
  }
});

test("IndexNow URLs stay on the apex host", () => {
  assert.equal(INDEXNOW_ORIGIN, "https://berryon.ai");
  assert.equal(toIndexNowUrl("/pricing"), "https://berryon.ai/pricing");
  assert.equal(toIndexNowUrl("https://berryon.ai/styles"), "https://berryon.ai/styles");
  assert.equal(toIndexNowUrl("/pricing#plans"), "https://berryon.ai/pricing");
  assert.throws(() => toIndexNowUrl("https://example.com/pricing"), /https:\/\/berryon\.ai/);
  assert.throws(() => toIndexNowUrl("https://www.berryon.ai/pricing"), /https:\/\/berryon\.ai/);
  assert.throws(() => toIndexNowUrl("http://berryon.ai/pricing"), /https:\/\/berryon\.ai/);
});

test("IndexNow request uses the public key location", () => {
  const payload = buildIndexNowRequest(keyInfo, ["/pricing", "/pricing"]);
  assert.deepEqual(payload, {
    host: "berryon.ai",
    key: keyInfo.key,
    keyLocation: keyInfo.keyLocation,
    urlList: ["https://berryon.ai/pricing"],
  });
});

test("CLI defaults to the core batch and can take extra URLs", () => {
  assert.equal(parseIndexNowArgs([]).dryRun, false);
  assert.deepEqual(parseIndexNowArgs([]).paths, [...DEFAULT_INDEXNOW_PATHS]);
  assert.deepEqual(parseIndexNowArgs(["--dry-run", "--url", "/pricing", "styles"]).paths, [
    "/pricing",
    "styles",
  ]);
  assert.equal(parseIndexNowArgs(["--dry-run"]).dryRun, true);
});

test("dry run does not call the network", async () => {
  const result = await runIndexNow(["--dry-run"], {
    fetchImpl: async () => {
      throw new Error("fetch should not run");
    },
  });
  assert.equal(result.dryRun, true);
  assert.equal(result.payload.urlList[0], "https://berryon.ai/");
  assert.ok(result.payload.urlList.includes("https://berryon.ai/seedream-5-lite"));
});

test("submission waits until the key file is live, then posts the batch", async () => {
  const calls: string[] = [];
  await assert.rejects(
    runIndexNow(["/pricing"], {
      fetchImpl: async (url) => {
        calls.push(String(url));
        return new Response("missing", { status: 404 });
      },
    }),
    /not publicly available/,
  );
  assert.deepEqual(calls, [keyInfo.keyLocation]);

  const posted: Array<{ url: string; body: string }> = [];
  const result = await runIndexNow(["--url=/megastructure"], {
    endpoint: INDEXNOW_ENDPOINT,
    fetchImpl: async (url, init) => {
      const target = String(url);
      if (target === keyInfo.keyLocation) return new Response(`${keyInfo.key}\n`, { status: 200 });
      posted.push({ url: target, body: String(init?.body) });
      return new Response("", { status: 202 });
    },
  });
  assert.equal(result.dryRun, false);
  if (!result.dryRun) assert.equal(result.status, 202);
  assert.equal(posted.length, 1);
  assert.equal(posted[0]?.url, INDEXNOW_ENDPOINT);
  assert.equal(
    posted[0]?.body,
    JSON.stringify({
      host: "berryon.ai",
      key: keyInfo.key,
      keyLocation: keyInfo.keyLocation,
      urlList: ["https://berryon.ai/megastructure"],
    }),
  );
});

test("IndexNow rejects a missing or ambiguous key file", () => {
  const directory = mkdtempSync(path.join(tmpdir(), "berryon-indexnow-"));
  try {
    assert.throws(() => findIndexNowKey(directory), /Found 0/);
    writeFileSync(path.join(directory, "robots.txt"), "User-agent: *\nAllow: /\n");
    writeFileSync(path.join(directory, "aaaaaaa1.txt"), "aaaaaaa1\n");
    writeFileSync(path.join(directory, "bbbbbbb2.txt"), "not-the-name\n");
    assert.equal(findIndexNowKey(directory).key, "aaaaaaa1");
    writeFileSync(path.join(directory, "ccccccc3.txt"), "ccccccc3\n");
    assert.throws(() => findIndexNowKey(directory), /Found 2/);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});
