import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";

const source = readFileSync(resolve(import.meta.dirname, "./index.ts"), "utf8");

test("i18n initializes, loads canvas translations, and switches language", async () => {
  const { i18n, i18nReady } = await import("./index");
  await i18nReady;
  assert.equal(i18n.t("actions.signIn"), "Sign In");
  assert.equal(i18n.t("themeToggle.triggerLabel", { theme: "Dark" }), "Theme: Dark");
  assert.equal(i18n.hasResourceBundle("en", "canvas"), false);
  await i18n.loadNamespaces("canvas");
  assert.equal(i18n.t("topBar.saveProject", { ns: "canvas" }), "Save project");
  await i18n.changeLanguage("zh-CN");
  assert.equal(i18n.t("actions.signIn"), "登录");
  assert.equal(i18n.t("themeToggle.triggerLabel", { theme: "深色" }), "主题：深色");
  assert.equal(i18n.t("topBar.saveProject", { ns: "canvas" }), "保存项目");
  await i18n.changeLanguage("en");
  assert.equal(i18n.t("actions.signIn"), "Sign In");
});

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
