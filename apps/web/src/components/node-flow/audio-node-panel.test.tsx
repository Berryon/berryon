import assert from "node:assert/strict";
import test, { after, afterEach } from "node:test";
import { formatCostUsd, quoteTtsMicroUsd } from "@repo/shared";
import { installDomTestGlobals } from "@/lib/dom-test-setup";
import { createNodeFlowNode } from "@/lib/node-flow";

const dom = installDomTestGlobals();
const { cleanup, render, fireEvent } = await import("@testing-library/react");
const { I18nextProvider } = await import("react-i18next");
const i18n = (await import("i18next")).createInstance();
const { env } = await import("@/env");
const { NodeFlowAudioNodePanel } = await import("./audio-node-panel");
const { audioNode: audioNodeEn } = await import("@/locales/en/node-flow-audio");
const { audioNode: audioNodeZh } = await import("@/locales/zh-CN/node-flow-audio");
await i18n.init({ lng: "en", resources: {} });

afterEach(cleanup);
after(() => dom.restore());

test("audio generation uses the connected script unless locally overridden and validates both", () => {
  const node = createNodeFlowNode("audio", { x: 0, y: 0 }, { id: "audio", title: "Voice" });
  const submissions: string[] = [];
  const caps: (number | undefined)[] = [];
  const panel = (upstreamText: string) => (
    <I18nextProvider i18n={i18n}>
      <NodeFlowAudioNodePanel
        node={node}
        upstreamText={upstreamText}
        onGenerate={({ text, approvedMicroUsd }) => {
          submissions.push(text);
          caps.push(approvedMicroUsd);
        }}
        onUpload={() => {}}
      />
    </I18nextProvider>
  );
  const { container, rerender } = render(panel("Connected text"));
  const input = container.querySelector("textarea")!;
  const generate = container.querySelector<HTMLButtonElement>("[data-audio-tts-generate]")!;
  assert.equal(input.placeholder, "Connected text");
  assert.equal(generate.disabled, false);
  fireEvent.click(generate);
  rerender(panel("x".repeat(100000)));
  assert.equal(generate.disabled, true);
  fireEvent.change(input, { target: { value: " Override " } });
  fireEvent.click(generate);
  assert.deepEqual(submissions, ["Connected text", "Override"]);
  assert.deepEqual(
    caps,
    submissions.map(
      (text) => quoteTtsMicroUsd({ modelId: "kokoro", textLength: text.length }).microUsd,
    ),
  );
});

async function localizedI18n(lng: "en" | "zh-CN") {
  const instance = (await import("i18next")).createInstance();
  await instance.init({
    lng,
    fallbackLng: lng,
    defaultNS: "nodeFlow",
    resources: {
      en: { nodeFlow: { audioNode: audioNodeEn } },
      "zh-CN": { nodeFlow: { audioNode: audioNodeZh } },
    },
  });
  return instance;
}

async function mountLocalized(lng: "en" | "zh-CN") {
  const node = createNodeFlowNode("audio", { x: 0, y: 0 }, { id: "audio", title: "Voice" });
  const instance = await localizedI18n(lng);
  return render(
    <I18nextProvider i18n={instance}>
      <NodeFlowAudioNodePanel node={node} onGenerate={() => {}} onUpload={() => {}} />
    </I18nextProvider>,
  );
}

test("the cost hint is honest pay-as-you-go copy in both languages", async () => {
  const en = await mountLocalized("en");
  const enHint = en.container.querySelector("[data-audio-cost-hint]")?.textContent ?? "";
  assert.match(enHint, /per character from your balance/);
  assert.match(enHint, /own key|self-hosted/);
  assert.doesNotMatch(enHint, /not charged|platform covers/i);
  cleanup();

  const zh = await mountLocalized("zh-CN");
  const zhHint = zh.container.querySelector("[data-audio-cost-hint]")?.textContent ?? "";
  assert.match(zhHint, /\u4f59\u989d/);
  assert.doesNotMatch(zhHint, /\u4e0d\u5411\u4f60\u6263\u8d39|\u7531\u5e73\u53f0\u627f\u62c5/);
  assert.doesNotMatch(zhHint, /\u79ef\u5206|\u70b9\u6570/);
});

test("a live quote follows the script length and the selected model", async () => {
  const view = await mountLocalized("en");
  const estimate = () =>
    view.container.querySelector("[data-audio-cost-estimate]")?.textContent ?? null;
  // No script, no quote.
  assert.equal(estimate(), null);

  const input = view.container.querySelector("textarea")!;
  fireEvent.change(input, { target: { value: "x".repeat(100) } });
  const kokoro = quoteTtsMicroUsd({ modelId: "kokoro", textLength: 100 }).microUsd;
  assert.equal(estimate(), `Estimated cost: ${formatCostUsd(kokoro)}`);

  fireEvent.change(input, { target: { value: "x".repeat(400) } });
  const longer = quoteTtsMicroUsd({ modelId: "kokoro", textLength: 400 }).microUsd;
  assert.ok(longer > kokoro);
  assert.equal(estimate(), `Estimated cost: ${formatCostUsd(longer)}`);

  const select = view.container.querySelector<HTMLSelectElement>("[data-audio-tts-model]")!;
  fireEvent.change(select, { target: { value: "elevenlabs-v4" } });
  const eleven = quoteTtsMicroUsd({ modelId: "elevenlabs-v4", textLength: 400 }).microUsd;
  assert.ok(eleven > longer);
  assert.equal(estimate(), `Estimated cost: ${formatCostUsd(eleven)}`);
});

test("self-hosted audio nodes never quote a price when switching models", async (t) => {
  const original = env.VITE_SELF_HOST_MODE;
  t.after(() => {
    env.VITE_SELF_HOST_MODE = original;
  });
  env.VITE_SELF_HOST_MODE = true;
  const view = await mountLocalized("en");
  const estimate = () =>
    view.container.querySelector("[data-audio-cost-estimate]")?.textContent ?? null;
  assert.match(view.container.textContent ?? "", /provider determines the final charge/);
  assert.equal(estimate(), null);
  const input = view.container.querySelector("textarea")!;
  fireEvent.change(input, { target: { value: "a" } });
  assert.equal(estimate(), null);
  fireEvent.change(input, { target: { value: "x".repeat(400) } });
  const select = view.container.querySelector<HTMLSelectElement>("[data-audio-tts-model]")!;
  for (const modelId of ["kokoro", "elevenlabs-v4", "minimax-speech-2.8"] as const) {
    fireEvent.change(select, { target: { value: modelId } });
    assert.equal(estimate(), null);
  }
  fireEvent.change(input, { target: { value: "x".repeat(100000) } });
  assert.equal(estimate(), null);
});

test("an over-long script shows no quote instead of a clamped, misleading one", async () => {
  const view = await mountLocalized("en");
  // maxLength on the textarea does not apply to programmatic changes in the test DOM.
  fireEvent.change(view.container.querySelector("textarea")!, {
    target: { value: "x".repeat(100000) },
  });
  assert.equal(view.container.querySelector("[data-audio-cost-estimate]"), null);
  assert.equal(
    view.container.querySelector<HTMLButtonElement>("[data-audio-tts-generate]")?.disabled,
    true,
  );
});

test("music and effects retain separate drafts, controls and caps", async () => {
  const node = createNodeFlowNode("audio", { x: 0, y: 0 }, { id: "a", title: "Audio" });
  const submissions: unknown[] = [];
  const { container } = render(
    <I18nextProvider i18n={await localizedI18n("en")}>
      <NodeFlowAudioNodePanel
        node={node}
        onGenerate={(input) => submissions.push(input)}
        onUpload={() => {}}
      />
    </I18nextProvider>,
  );
  const click = (selector: string) => fireEvent.click(container.querySelector(selector)!);
  const text = container.querySelector("textarea")!;
  click('[data-audio-mode="music"]');
  fireEvent.change(text, { target: { value: "Warm piano" } });
  click("[data-audio-tts-generate]");
  click('input[type="checkbox"]');
  click("[data-audio-tts-generate]");
  click('[data-audio-mode="effect"]');
  assert.equal(text.value, "");
  assert.equal(container.querySelector('input[type="checkbox"]'), null);
  fireEvent.change(text, { target: { value: "Rain" } });
  fireEvent.change(container.querySelector('input[type="range"]')!, { target: { value: "7" } });
  click("[data-audio-tts-generate]");
  assert.match(container.textContent ?? "", /\$0\.0168/);
  click('[data-audio-mode="music"]');
  assert.equal(text.value, "Warm piano");
  const music = {
    model: "music",
    text: "Warm piano",
    durationSeconds: 30,
    approvedMicroUsd: 75000,
  };
  assert.deepEqual(submissions, [
    { ...music, instrumental: true },
    { ...music, instrumental: false },
    { model: "effect", text: "Rain", durationSeconds: 7, approvedMicroUsd: 16800 },
  ]);
});
