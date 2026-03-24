import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";

function read(relativePath: string) {
  return readFileSync(resolve(import.meta.dirname, relativePath), "utf8");
}

test("core UI surfaces use opaque background tokens by default", () => {
  const card = read("./card.tsx");
  const input = read("./input.tsx");
  const button = read("./button.tsx");
  const dropdownMenu = read("./dropdown-menu.tsx");

  assert.equal(card.includes("bg-card/"), false);
  assert.equal(card.includes("bg-card"), true);

  assert.equal(input.includes("bg-card/"), false);
  assert.equal(input.includes("bg-card"), true);

  assert.equal(button.includes("bg-card/"), false);
  assert.equal(button.includes("bg-card"), true);

  assert.equal(dropdownMenu.includes("bg-popover/"), false);
  assert.equal(dropdownMenu.includes("bg-popover"), true);
});
