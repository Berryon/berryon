import i18n, { type BackendModule, type ResourceKey } from "i18next";
import { initReactI18next } from "react-i18next";
import { getDocumentLanguage } from "../lib/public-locale";
import { type AppLanguage, DEFAULT_LANGUAGE, FALLBACK_LANGUAGE } from "./config";
import { detectInitialLanguage, normalizeLanguage, persistLanguage } from "./language";

const ALL_NAMESPACES = [
  "common",
  "public",
  "auth",
  "app",
  "settings",
  "projects",
  "starterCases",
  "admin",
  "canvas",
  "nodeFlow",
  "brandKits",
  "assets",
  "editTextLab",
  "review",
  "sharing",
] as const;

const CORE_NAMESPACES = ["common", "public", "auth", "app"] as const;

type AppNamespace = (typeof ALL_NAMESPACES)[number];

type NamespaceLoader = () => Promise<ResourceKey>;

const namespaceLoaders: Record<AppLanguage, Record<AppNamespace, NamespaceLoader>> = {
  en: {
    common: () => import("../locales/en/common").then((m) => m.common),
    public: () => import("../locales/en/public").then((m) => m.publicMessages),
    auth: () => import("../locales/en/auth").then((m) => m.auth),
    app: () => import("../locales/en/app").then((m) => m.app),
    settings: () => import("../locales/en/settings").then((m) => m.settings),
    projects: () => import("../locales/en/projects").then((m) => m.projects),
    starterCases: () => import("../locales/en/starter-cases").then((m) => m.starterCases),
    admin: () => import("../locales/en/admin").then((m) => m.admin),
    canvas: () => import("../locales/en/canvas").then((m) => m.canvas),
    nodeFlow: () => import("../locales/en/node-flow").then((m) => m.nodeFlow),
    brandKits: () => import("../locales/en/brand-kits").then((m) => m.brandKits),
    assets: () => import("../locales/en/assets").then((m) => m.assets),
    editTextLab: () => import("../locales/en/edit-text-lab").then((m) => m.editTextLab),
    review: () => import("../locales/en/review").then((m) => m.review),
    sharing: () => import("../locales/en/sharing").then((m) => m.sharing),
  },
  "zh-CN": {
    common: () => import("../locales/zh-CN/common").then((m) => m.common),
    public: () => import("../locales/zh-CN/public").then((m) => m.publicMessages),
    auth: () => import("../locales/zh-CN/auth").then((m) => m.auth),
    app: () => import("../locales/zh-CN/app").then((m) => m.app),
    settings: () => import("../locales/zh-CN/settings").then((m) => m.settings),
    projects: () => import("../locales/zh-CN/projects").then((m) => m.projects),
    starterCases: () => import("../locales/zh-CN/starter-cases").then((m) => m.starterCases),
    admin: () => import("../locales/zh-CN/admin").then((m) => m.admin),
    canvas: () => import("../locales/zh-CN/canvas").then((m) => m.canvas),
    nodeFlow: () => import("../locales/zh-CN/node-flow").then((m) => m.nodeFlow),
    brandKits: () => import("../locales/zh-CN/brand-kits").then((m) => m.brandKits),
    assets: () => import("../locales/zh-CN/assets").then((m) => m.assets),
    editTextLab: () => import("../locales/zh-CN/edit-text-lab").then((m) => m.editTextLab),
    review: () => import("../locales/zh-CN/review").then((m) => m.review),
    sharing: () => import("../locales/zh-CN/sharing").then((m) => m.sharing),
  },
};

const namespaceCache = new Map<string, Promise<ResourceKey>>();

function isAppNamespace(value: string): value is AppNamespace {
  return (ALL_NAMESPACES as readonly string[]).includes(value);
}

function syncDocumentLanguage(language: string) {
  if (typeof document === "undefined") {
    return;
  }

  document.documentElement.lang = getDocumentLanguage(window.location.pathname, language);
}

async function loadNamespace(language: AppLanguage, namespace: AppNamespace): Promise<ResourceKey> {
  const cacheKey = `${language}:${namespace}`;
  const cached = namespaceCache.get(cacheKey);
  if (cached) {
    return cached;
  }

  const loader = namespaceLoaders[language][namespace];
  const promise = loader();
  namespaceCache.set(cacheKey, promise);
  return promise;
}

async function loadNamespaces(language: AppLanguage, namespaces: readonly AppNamespace[]) {
  const entries = await Promise.all(
    namespaces.map(
      async (namespace) => [namespace, await loadNamespace(language, namespace)] as const,
    ),
  );

  return Object.fromEntries(entries);
}

const dynamicNamespaceBackend: BackendModule = {
  type: "backend",
  init() {},
  read(language, namespace, callback) {
    const normalizedLanguage = normalizeLanguage(language);
    if (!isAppNamespace(namespace)) {
      callback(new Error(`Unknown i18n namespace: ${namespace}`), false);
      return;
    }

    void loadNamespace(normalizedLanguage, namespace)
      .then((resource) => callback(null, resource))
      .catch((error) => callback(error instanceof Error ? error : new Error(String(error)), false));
  },
};

async function initializeI18n() {
  const initialLanguage = detectInitialLanguage();
  const initialResources = await loadNamespaces(initialLanguage, CORE_NAMESPACES);

  await i18n
    .use(dynamicNamespaceBackend)
    .use(initReactI18next)
    .init({
      resources: {
        [initialLanguage]: initialResources,
      },
      lng: initialLanguage,
      fallbackLng: FALLBACK_LANGUAGE,
      supportedLngs: [DEFAULT_LANGUAGE, "zh-CN"],
      defaultNS: "common",
      ns: CORE_NAMESPACES,
      partialBundledLanguages: true,
      interpolation: {
        escapeValue: false,
      },
    });

  syncDocumentLanguage(i18n.language);

  i18n.on("languageChanged", (language) => {
    persistLanguage(language as AppLanguage);
    syncDocumentLanguage(language);
  });
}

const i18nReady = initializeI18n();

export { i18n, i18nReady };
