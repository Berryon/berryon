import { admin as adminEn } from "@/locales/en/admin";
import { app as appEn } from "@/locales/en/app";
import { assets as assetsEn } from "@/locales/en/assets";
import { auth as authEn } from "@/locales/en/auth";
import { canvas as canvasEn } from "@/locales/en/canvas";
import { changelog as changelogEn } from "@/locales/en/changelog";
import { common as commonEn } from "@/locales/en/common";
import { legal as legalEn } from "@/locales/en/legal";
import { projects as projectsEn } from "@/locales/en/projects";
import { publicMessages as publicEn } from "@/locales/en/public";
import { settings as settingsEn } from "@/locales/en/settings";
import { admin as adminZh } from "@/locales/zh-CN/admin";
import { app as appZh } from "@/locales/zh-CN/app";
import { assets as assetsZh } from "@/locales/zh-CN/assets";
import { auth as authZh } from "@/locales/zh-CN/auth";
import { canvas as canvasZh } from "@/locales/zh-CN/canvas";
import { changelog as changelogZh } from "@/locales/zh-CN/changelog";
import { common as commonZh } from "@/locales/zh-CN/common";
import { legal as legalZh } from "@/locales/zh-CN/legal";
import { projects as projectsZh } from "@/locales/zh-CN/projects";
import { publicMessages as publicZh } from "@/locales/zh-CN/public";
import { settings as settingsZh } from "@/locales/zh-CN/settings";
import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import { type AppLanguage, DEFAULT_LANGUAGE, FALLBACK_LANGUAGE } from "./config";
import { detectInitialLanguage, persistLanguage } from "./language";

const resources = {
  en: {
    common: commonEn,
    public: publicEn,
    auth: authEn,
    canvas: canvasEn,
    app: appEn,
    admin: adminEn,
    assets: assetsEn,
    settings: settingsEn,
    projects: projectsEn,
    changelog: changelogEn,
    legal: legalEn,
  },
  "zh-CN": {
    common: commonZh,
    public: publicZh,
    auth: authZh,
    canvas: canvasZh,
    app: appZh,
    admin: adminZh,
    assets: assetsZh,
    settings: settingsZh,
    projects: projectsZh,
    changelog: changelogZh,
    legal: legalZh,
  },
} as const;

function syncDocumentLanguage(language: string) {
  if (typeof document === "undefined") {
    return;
  }

  document.documentElement.lang = language;
}

void i18n.use(initReactI18next).init({
  resources,
  lng: detectInitialLanguage(),
  fallbackLng: FALLBACK_LANGUAGE,
  supportedLngs: [DEFAULT_LANGUAGE, "zh-CN"],
  defaultNS: "common",
  ns: [
    "common",
    "public",
    "auth",
    "app",
    "settings",
    "projects",
    "admin",
    "canvas",
    "changelog",
    "assets",
    "legal",
  ],
  interpolation: {
    escapeValue: false,
  },
});

syncDocumentLanguage(i18n.language);

i18n.on("languageChanged", (language) => {
  persistLanguage(language as AppLanguage);
  syncDocumentLanguage(language);
});

export { i18n };
