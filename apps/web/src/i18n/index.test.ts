import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";

const source = readFileSync(resolve(import.meta.dirname, "./index.ts"), "utf8");

test("i18n preloads only core namespaces and uses dynamic locale loaders", () => {
  assert.match(source, /const CORE_NAMESPACES = \["common", "public", "auth", "app"\] as const;/);
  assert.match(
    source,
    /const initialResources = await loadNamespaces\(initialLanguage, CORE_NAMESPACES\);/,
  );
  assert.match(source, /partialBundledLanguages: true,/);
  assert.match(source, /read\(language, namespace, callback\)/);

  assert.doesNotMatch(source, /import \{ legal as legalEn \} from "@\/locales\/en\/legal";/);
  assert.doesNotMatch(source, /import \{ legal as legalZh \} from "@\/locales\/zh-CN\/legal";/);
  assert.doesNotMatch(source, /"legal"/);
  assert.doesNotMatch(source, /import \{ canvas as canvasEn \} from "@\/locales\/en\/canvas";/);
  assert.doesNotMatch(source, /import \{ canvas as canvasZh \} from "@\/locales\/zh-CN\/canvas";/);
});
