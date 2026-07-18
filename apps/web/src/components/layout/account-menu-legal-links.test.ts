import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";

const sidebarAccountMenuSource = readFileSync(
  resolve(import.meta.dirname, "./sidebar-account-menu.tsx"),
  "utf8",
);
const appHeaderSource = readFileSync(resolve(import.meta.dirname, "./app-header.tsx"), "utf8");

test("account menus link to legal pages on the marketing apex", () => {
  for (const source of [sidebarAccountMenuSource, appHeaderSource]) {
    assert.match(source, /MARKETING_PRIVACY_URL = "https:\/\/berryon\.art\/privacy"/);
    assert.match(source, /MARKETING_TERMS_URL = "https:\/\/berryon\.art\/terms"/);
    assert.match(source, /href=\{MARKETING_PRIVACY_URL\}/);
    assert.match(source, /href=\{MARKETING_TERMS_URL\}/);
    assert.match(source, /common:legal\.privacy/);
    assert.match(source, /common:legal\.terms/);
  }
});

test("mobile account header does not expose the inactive Pro upgrade entrypoint", () => {
  assert.match(appHeaderSource, /openRechargeDialog/);
  assert.doesNotMatch(appHeaderSource, /openSubscriptionDialog/);
  assert.doesNotMatch(appHeaderSource, /app:header\.upgradeToPro/);
  assert.match(
    appHeaderSource,
    /<DropdownMenuItem onClick=\{\(\) => openSettingsModal\(\)\}>[\s\S]*<DropdownMenuItem onClick=\{\(\) => openSettingsModal\("billing"\)\}>/,
  );
});
