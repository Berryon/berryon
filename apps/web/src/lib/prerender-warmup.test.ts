import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import type { ConfigEnv, Plugin, PreviewServer } from "vite";
import viteConfig from "../../vite.config";

const configEnv = { command: "build", mode: "test" } as ConfigEnv;

async function runPreviewHook(root: string, outDir: string) {
  const plugins = viteConfig(configEnv).plugins as Plugin[];
  const plugin = plugins.find(({ name }) => name === "prerender-ssr-warmup");
  assert.ok(plugin);
  const hook = plugin.configurePreviewServer;
  assert.ok(typeof hook === "function");

  await (hook as (server: PreviewServer) => Promise<void>)({
    config: { root, environments: { ssr: { build: { outDir } } } },
  } as unknown as PreviewServer);
}

test("prerender preview awaits SSR loading and propagates missing bundles", async () => {
  const root = mkdtempSync(path.join(tmpdir(), "berryon-prerender-warmup-"));
  const originalBuildRequest = process.env.IS_RR_BUILD_REQUEST;

  try {
    delete process.env.IS_RR_BUILD_REQUEST;
    await runPreviewHook(root, "missing");

    writeFileSync(path.join(root, "package.json"), '{"type":"module"}');
    const outDir = "build/server";
    const bundleDir = path.join(root, outDir);
    const marker = path.join(root, "loaded");
    mkdirSync(bundleDir, { recursive: true });
    writeFileSync(
      path.join(bundleDir, "index.js"),
      `await new Promise((resolve) => setTimeout(resolve, 50));\n(await import("node:fs")).writeFileSync(${JSON.stringify(marker)}, "loaded");\n`,
    );

    process.env.IS_RR_BUILD_REQUEST = "yes";
    const warmup = runPreviewHook(root, outDir);
    assert.equal(existsSync(marker), false);
    await warmup;
    assert.equal(readFileSync(marker, "utf8"), "loaded");

    await assert.rejects(runPreviewHook(root, "missing"), { code: "ERR_MODULE_NOT_FOUND" });
  } finally {
    if (originalBuildRequest === undefined) delete process.env.IS_RR_BUILD_REQUEST;
    else process.env.IS_RR_BUILD_REQUEST = originalBuildRequest;
    rmSync(root, { recursive: true, force: true });
  }
});
