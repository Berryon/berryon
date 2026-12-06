import assert from "node:assert/strict";
import test from "node:test";
import { installDomTestGlobals } from "@/lib/dom-test-setup";

installDomTestGlobals();
const i18next = await import("i18next");
const { canvas: canvasEn } = await import("@/locales/en/canvas");
const { canvas: canvasZh } = await import("@/locales/zh-CN/canvas");
const { resolveGenerationTaskSegmentError } = await import("./agent-message-bubble");

const i18n = i18next.createInstance();
await i18n.init({
  lng: "en",
  fallbackLng: "en",
  defaultNS: "canvas",
  resources: {
    en: { canvas: canvasEn },
    "zh-CN": { canvas: canvasZh },
  },
});

test("resolveGenerationTaskSegmentError maps errorCode dynamically across locales without leaking raw error text", async () => {
  await i18n.changeLanguage("en");
  const enPolicy = resolveGenerationTaskSegmentError(
    {
      errorCode: "PROVIDER_CONTENT_POLICY",
      error: "你的请求未通过内容安全审核（上游收取已审核输入费用、本次仅收输入费不收输出费）",
    },
    (key, options) => i18n.t(key, options),
  );
  assert.equal(enPolicy, canvasEn.errors.generation.contentPolicy);
  assert.doesNotMatch(enPolicy, /仅收输入费/);

  await i18n.changeLanguage("zh-CN");
  const zhPolicy = resolveGenerationTaskSegmentError(
    {
      errorCode: "PROVIDER_CONTENT_POLICY",
      error: "APIMart raw detail",
    },
    (key, options) => i18n.t(key, options),
  );
  assert.equal(zhPolicy, canvasZh.errors.generation.contentPolicy);

  const zhOpaque = resolveGenerationTaskSegmentError(
    {
      errorCode: "provider_failed",
      error: "APIMart rejected submission",
    },
    (key, options) => i18n.t(key, options),
  );
  assert.equal(zhOpaque, canvasZh.chat.generationTask.failedFallback);
  assert.doesNotMatch(zhOpaque, /APIMart rejected submission/);

  await i18n.changeLanguage("en");
  assert.equal(
    resolveGenerationTaskSegmentError({ error: "errors.provider.contentPolicy" }, (key, options) =>
      i18n.t(key, options),
    ),
    canvasEn.errors.generation.contentPolicy,
  );

  const uncodedFailed = resolveGenerationTaskSegmentError(
    {
      error: "你的请求未通过内容安全审核（本次仅收输入费不收输出费）",
    },
    (key, options) => i18n.t(key, options),
  );
  assert.equal(uncodedFailed, canvasEn.chat.generationTask.failedFallback);
  assert.doesNotMatch(uncodedFailed, /仅收输入费/);
});
