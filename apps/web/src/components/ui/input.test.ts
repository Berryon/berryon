import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";

test("global styles define dark-theme autofill overrides", () => {
  const cssPath = resolve(import.meta.dirname, "../../index.css");
  const css = readFileSync(cssPath, "utf8");

  assert.equal(css.includes("input:-webkit-autofill"), true);
  assert.equal(css.includes("-webkit-text-fill-color: hsl(var(--foreground))"), true);
  assert.equal(css.includes("box-shadow: 0 0 0 1000px hsl(var(--card) / 0.92) inset"), true);
});
