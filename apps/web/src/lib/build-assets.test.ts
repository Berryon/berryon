import assert from "node:assert/strict";
import test from "node:test";
import { buildAssetFileName } from "./build-assets";

test("CSS gets a stable new cache namespace even when its content hash is unchanged", () => {
  for (const names of [["home.css"], ["root.css"], ["shared", "route.css"]]) {
    const pattern = buildAssetFileName({ names });
    assert.equal(pattern, "assets/[name]-cors-v1-[hash][extname]");
    assert.notEqual(
      pattern.replace("[name]", "home").replace("[hash]", "samehash").replace("[extname]", ".css"),
      "assets/home-samehash.css",
    );
  }
});

test("other build assets retain their normal content-hashed names", () => {
  for (const names of [[], ["font.woff2"], ["logo.svg"], ["image.png"]]) {
    assert.equal(buildAssetFileName({ names }), "assets/[name]-[hash][extname]");
  }
});
