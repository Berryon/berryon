import assert from "node:assert/strict";
import test from "node:test";
import { createInstance } from "i18next";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { I18nextProvider, initReactI18next } from "react-i18next";
import { DEFAULT_LANGUAGE, FALLBACK_LANGUAGE } from "../i18n/config";
import { auth as authEn } from "../locales/en/auth";
import { auth as authZh } from "../locales/zh-CN/auth";
import { OAuthCallbackPage } from "./oauth-callback";

for (const [language, expectedCopy] of [
  [DEFAULT_LANGUAGE, "Sign-in successful. Returning..."],
  ["zh-CN", "登录成功，正在返回..."],
  ["fr", "Sign-in successful. Returning..."],
]) {
  test(`OAuth callback renders localized success copy for ${language}`, async () => {
    const i18n = createInstance();
    await i18n.use(initReactI18next).init({
      lng: language,
      fallbackLng: FALLBACK_LANGUAGE,
      ns: ["auth"],
      resources: {
        en: { auth: authEn },
        "zh-CN": { auth: authZh },
      },
    });

    const html = renderToStaticMarkup(
      createElement(I18nextProvider, { i18n }, createElement(OAuthCallbackPage)),
    );

    assert.ok(html.includes(`<p>${expectedCopy}</p>`));
  });
}
