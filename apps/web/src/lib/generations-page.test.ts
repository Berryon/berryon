import assert from "node:assert/strict";
import test from "node:test";
import { MARKETING_LOCALES } from "@/site/lib/i18n";
import { generationsPage } from "./generations-page";

test("a configured page is an in-app path with a label in every public language", () => {
  if (!generationsPage) return;
  assert.match(generationsPage.href, /^\/[a-z]/);
  for (const locale of MARKETING_LOCALES) assert.ok(generationsPage.linkLabel[locale].trim());
});
