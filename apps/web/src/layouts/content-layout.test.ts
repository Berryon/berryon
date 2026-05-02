import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";

const layoutSource = readFileSync(resolve(import.meta.dirname, "./content-layout.tsx"), "utf8");

test("content layout avoids public header and footer chrome", () => {
  assert.equal(layoutSource.includes("PublicHeader"), false);
  assert.equal(layoutSource.includes("PublicFooter"), false);
  assert.match(layoutSource, /<Outlet \/>/);
});
