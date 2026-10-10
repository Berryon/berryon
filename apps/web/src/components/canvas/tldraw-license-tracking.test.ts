import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import test from "node:test";
import { runInNewContext } from "node:vm";
import { transformSync } from "esbuild";

const require = createRequire(import.meta.url);
const editorEntry = createRequire(require.resolve("tldraw")).resolve("@tldraw/editor");
const editorRoot = resolve(dirname(editorEntry), "..");

for (const file of [
  "dist-cjs/lib/license/LicenseManager.js",
  "dist-esm/lib/license/LicenseManager.mjs",
]) {
  test(`${file}: failed tracking preserves the unlicensed state without an unhandled rejection`, async () => {
    let requests = 0;
    const module = { exports: {} as { LicenseManager: new (...args: unknown[]) => unknown } };
    runInNewContext(
      transformSync(readFileSync(resolve(editorRoot, file), "utf8"), { format: "cjs" }).code,
      {
        module,
        exports: module.exports,
        process: { env: { NODE_ENV: "test" } },
        crypto: { subtle: {} },
        require(name: string) {
          if (name === "@tldraw/state") {
            return {
              atom: (_name: string, value: string) => ({
                get: () => value,
                set: (next: string) => {
                  value = next;
                },
              }),
            };
          }
          if (name === "@tldraw/utils") {
            return {
              fetch: (url: string) => {
                assert.match(url, /\/watermarks\/watermark-track\.svg$/);
                requests++;
                return Promise.reject(new TypeError("Failed to fetch"));
              },
            };
          }
          if (/\/utils\/assets(?:\.mjs)?$/.test(name)) {
            return { getDefaultCdnBaseUrl: () => "https://cdn.tldraw.com/3.15.6" };
          }
          return {};
        },
      },
    );
    const manager = new module.exports.LicenseManager(undefined, undefined, "production") as {
      state: { get(): string };
    };
    await new Promise(setImmediate);
    assert.equal(requests, 1);
    assert.equal(manager.state.get(), "unlicensed");
  });
}
