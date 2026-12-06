import assert from "node:assert/strict";
import test, { after } from "node:test";
import { generateVideoSchema, type NodeFlowRunRecord } from "@repo/shared";
import { installDomTestGlobals } from "@/lib/dom-test-setup";

const dom = installDomTestGlobals();
const i18next = await import("i18next");
const { nodeFlow: nodeFlowEn } = await import("@/locales/en/node-flow");
const { nodeFlow: nodeFlowZh } = await import("@/locales/zh-CN/node-flow");
const { resolveAudioNodeError } = await import("./nodes");

const PROJECT_ID = "00000000-0000-4000-8000-000000000001";

function audioRun(options: {
  status?: NodeFlowRunRecord["status"];
  taskId?: string | null;
  error?: string | null;
  errorCode?: string;
}): NodeFlowRunRecord {
  const input = generateVideoSchema.parse({ projectId: PROJECT_ID, prompt: "Audio narrator" });
  return {
    id: crypto.randomUUID(),
    nodeId: "audio-1",
    inputs: [],
    taskId: options.taskId === undefined ? "task-1" : options.taskId,
    status: options.status ?? "failed",
    results: [],
    error: options.error ?? null,
    ...(options.errorCode !== undefined ? { errorCode: options.errorCode } : {}),
    request: { kind: "video", input },
  };
}

const i18n = i18next.createInstance();
await i18n.init({
  lng: "en",
  fallbackLng: "en",
  defaultNS: "nodeFlow",
  resources: {
    en: { nodeFlow: nodeFlowEn },
    "zh-CN": { nodeFlow: nodeFlowZh },
  },
});

after(() => {
  dom.restore();
});

test("resolveAudioNodeError returns undefined unless run failed", () => {
  const t = (key: string) => i18n.t(key);
  const exists = (key: string) => i18n.exists(`nodeFlow:${key}`);

  assert.equal(resolveAudioNodeError(undefined, t, exists), undefined);
  assert.equal(resolveAudioNodeError(audioRun({ status: "running" }), t, exists), undefined);
  assert.equal(resolveAudioNodeError(audioRun({ status: "succeeded" }), t, exists), undefined);
});

test("resolveAudioNodeError maps errorCode across locales without leaking raw server error text", async () => {
  const t = (key: string) => i18n.t(key);
  const exists = (key: string) => i18n.exists(`nodeFlow:${key}`);
  const failedRun = audioRun({
    status: "failed",
    taskId: "task-1",
    errorCode: "PROVIDER_CONTENT_POLICY",
    error: "你的请求未通过内容安全审核（本次仅收输入费不收输出费）",
  });

  await i18n.changeLanguage("en");
  assert.equal(resolveAudioNodeError(failedRun, t, exists), nodeFlowEn.errors.contentPolicy);

  await i18n.changeLanguage("zh-CN");
  const zhText = resolveAudioNodeError(failedRun, t, exists);
  assert.equal(zhText, nodeFlowZh.errors.contentPolicy);
  assert.doesNotMatch(zhText ?? "", /仅收输入费/);

  const opaqueRun = audioRun({
    status: "failed",
    taskId: "task-2",
    errorCode: "provider_failed",
    error: "APIMart raw error prose",
  });
  const opaqueText = resolveAudioNodeError(opaqueRun, t, exists);
  assert.equal(opaqueText, nodeFlowZh.errors.failed);
  assert.doesNotMatch(opaqueText ?? "", /APIMart/);
  await i18n.changeLanguage("en");
});

test("resolveAudioNodeError falls back safely for client errors without taskId", () => {
  const t = (key: string) => i18n.t(key);
  const exists = (key: string) => i18n.exists(`nodeFlow:${key}`);

  const clientKeyed = audioRun({
    status: "failed",
    taskId: null,
    error: "audio.error",
  });
  assert.equal(resolveAudioNodeError(clientKeyed, t, exists), nodeFlowEn.audio.error);

  const clientArbitrary = audioRun({
    status: "failed",
    taskId: null,
    error: "Unhandled upstream string",
  });
  assert.equal(resolveAudioNodeError(clientArbitrary, t, exists), nodeFlowEn.audioNode.failed);
});
