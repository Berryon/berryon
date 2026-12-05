import assert from "node:assert/strict";
import test from "node:test";
import { createInstance } from "i18next";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { I18nextProvider, initReactI18next } from "react-i18next";
import { common as commonEn } from "../../locales/en/common";
import { common as commonZh } from "../../locales/zh-CN/common";
import { LanguageSwitcher } from "./language-switcher";

const NATIVE_LANGUAGE_NAMES = /中文|日本語|한국어/;

async function renderSwitcher(language: "en" | "zh-CN") {
  const i18n = createInstance();
  await i18n.use(initReactI18next).init({
    lng: language,
    fallbackLng: "en",
    ns: ["common"],
    defaultNS: "common",
    resources: {
      en: { common: commonEn },
      "zh-CN": { common: commonZh },
    },
    interpolation: { escapeValue: false },
  });

  return renderToStaticMarkup(
    createElement(I18nextProvider, { i18n }, createElement(LanguageSwitcher)),
  );
}

test("English app language control stays English until the menu is opened", async () => {
  const markup = await renderSwitcher("en");

  assert.match(markup, /data-testid="app-language-switch"/);
  assert.match(markup, />EN</);
  assert.doesNotMatch(markup, NATIVE_LANGUAGE_NAMES);
});

test("Chinese app language control shows the current locale", async () => {
  const markup = await renderSwitcher("zh-CN");

  assert.match(markup, /data-testid="app-language-switch"/);
  assert.match(markup, /中文/);
});
