import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";

test("both authenticated layout families render the impersonation banner", () => {
  const files = ["app-frame.tsx", "canvas-layout.tsx"];

  for (const file of files) {
    const source = readFileSync(resolve(import.meta.dirname, file), "utf8");
    assert.match(source, /import \{ ImpersonationBanner \}/, `${file} must import the banner`);
    assert.match(source, /<ImpersonationBanner \/>/, `${file} must render the banner`);
  }
});
