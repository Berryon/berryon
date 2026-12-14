import assert from "node:assert/strict";
import test from "node:test";
import { LOCALE_PREFERENCE_COOKIE_NAME, LOCALE_PREFERENCE_STORAGE_KEY } from "@/site/lib/i18n";
import { LANGUAGE_STORAGE_KEY } from "../i18n/config";
import { detectBrowserLanguage, detectInitialLanguage, persistLanguage } from "../i18n/language";
import { persistLocalePreference, readLocalePreference } from "./locale-preference";

test("public pages and the SPA share explicit language choices", (t) => {
  const windowDescriptor = Object.getOwnPropertyDescriptor(globalThis, "window");
  const documentDescriptor = Object.getOwnPropertyDescriptor(globalThis, "document");
  const storage = new Map<string, string>();
  const documentStub = { cookie: "" };
  const localStorage = {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, value),
  };
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: { localStorage, navigator: { language: "zh-CN" } },
  });
  Object.defineProperty(globalThis, "document", { configurable: true, value: documentStub });
  t.after(() => {
    for (const [name, descriptor] of [
      ["window", windowDescriptor],
      ["document", documentDescriptor],
    ] as const) {
      if (descriptor) Object.defineProperty(globalThis, name, descriptor);
      else Reflect.deleteProperty(globalThis, name);
    }
  });

  assert.equal(detectInitialLanguage(), "zh-CN");
  storage.set(LANGUAGE_STORAGE_KEY, "en");
  assert.equal(readLocalePreference(), "en", "migrate the existing SPA preference");

  storage.set(LANGUAGE_STORAGE_KEY, "zh-CN");
  persistLocalePreference("en");
  assert.equal(detectInitialLanguage(), "en", "homepage English wins over stale SPA Chinese");
  assert.equal(storage.get(LOCALE_PREFERENCE_STORAGE_KEY), "en");
  assert.match(documentStub.cookie, /berryon_marketing_locale=en;/);

  persistLanguage("zh-CN");
  assert.equal(readLocalePreference(), "zh-CN", "SPA changes also reach public pages");
  persistLanguage("en");
  assert.equal(readLocalePreference(), "en");

  for (const locale of ["ja", "ko"] as const) {
    persistLocalePreference(locale);
    assert.equal(detectInitialLanguage(), "en", "unsupported app locales fall back to English");
    assert.equal(readLocalePreference(), locale, "fallback must not overwrite public preference");
  }

  storage.clear();
  documentStub.cookie = `other=1; ${LOCALE_PREFERENCE_COOKIE_NAME}=en`;
  assert.equal(detectInitialLanguage(), "en", "cookie restores the shared preference");
  documentStub.cookie = `${LOCALE_PREFERENCE_COOKIE_NAME}=%broken`;
  assert.equal(detectInitialLanguage(), "zh-CN", "malformed cookie falls back to browser");

  localStorage.getItem = () => {
    throw new Error("blocked");
  };
  localStorage.setItem = () => {
    throw new Error("blocked");
  };
  persistLanguage("en");
  assert.equal(detectInitialLanguage(), "en", "cookie works when local storage is blocked");
});

test("locale preference access is safe during server rendering", () => {
  assert.equal(readLocalePreference(), undefined);
  assert.equal(detectInitialLanguage(), "en");
  assert.doesNotThrow(() => persistLocalePreference("en"));
});

test("browser fallback follows the ordered language list like the public pages", (t) => {
  const windowDescriptor = Object.getOwnPropertyDescriptor(globalThis, "window");
  const documentDescriptor = Object.getOwnPropertyDescriptor(globalThis, "document");
  const navigator: { language: string; languages?: string[] } = { language: "fr" };
  const localStorage = { getItem: () => null, setItem: () => undefined };
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: { localStorage, navigator },
  });
  Object.defineProperty(globalThis, "document", { configurable: true, value: { cookie: "" } });
  t.after(() => {
    for (const [name, descriptor] of [
      ["window", windowDescriptor],
      ["document", documentDescriptor],
    ] as const) {
      if (descriptor) Object.defineProperty(globalThis, name, descriptor);
      else Reflect.deleteProperty(globalThis, name);
    }
  });

  navigator.languages = ["fr", "zh-CN", "en"];
  assert.equal(
    detectInitialLanguage(),
    "zh-CN",
    "first supported tag wins, not only the first tag",
  );
  navigator.languages = ["en-US", "zh-CN"];
  assert.equal(detectInitialLanguage(), "en");
  navigator.languages = ["ja", "zh-CN"];
  assert.equal(detectInitialLanguage(), "en", "ja/ko have no app copy and fall back to English");
  navigator.languages = [];
  navigator.language = "zh-TW";
  assert.equal(detectInitialLanguage(), "zh-CN", "falls back to the single language tag");
  navigator.language = "de";
  assert.equal(detectInitialLanguage(), "en");
});

test("a browser that reports a bare zh tag gets the Chinese app", (t) => {
  const windowDescriptor = Object.getOwnPropertyDescriptor(globalThis, "window");
  t.after(() => {
    if (windowDescriptor) Object.defineProperty(globalThis, "window", windowDescriptor);
    else Reflect.deleteProperty(globalThis, "window");
  });
  const setNavigator = (navigator: { language?: string; languages?: string[] }) =>
    Object.defineProperty(globalThis, "window", { configurable: true, value: { navigator } });

  setNavigator({ language: "zh", languages: ["zh"] });
  assert.equal(detectBrowserLanguage(), "zh-CN");
  setNavigator({ language: "zh" });
  assert.equal(detectBrowserLanguage(), "zh-CN");
  setNavigator({ languages: ["fr", "zh", "en"] });
  assert.equal(detectBrowserLanguage(), "zh-CN");
  setNavigator({ language: "en-US", languages: ["en-US"] });
  assert.equal(detectBrowserLanguage(), "en");
});
