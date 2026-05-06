import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";

const sidebarMenuSource = readFileSync(
  resolve(import.meta.dirname, "./sidebar-user-menu.tsx"),
  "utf8",
);
const appHeaderSource = readFileSync(resolve(import.meta.dirname, "./app-header.tsx"), "utf8");

test("account menus link to legal pages", () => {
  for (const source of [sidebarMenuSource, appHeaderSource]) {
    assert.match(source, /to=\{ROUTES\.PRIVACY\}/);
    assert.match(source, /to=\{ROUTES\.TERMS\}/);
    assert.match(source, /common:legal\.privacy/);
    assert.match(source, /common:legal\.terms/);
  }
});
