import assert from "node:assert/strict";
import test, { after, afterEach } from "node:test";
import { DEFAULT_FILM_VOICE, type NodeFlowNode, quoteTtsMicroUsd, TTS_MODELS } from "@repo/shared";
import { formatCostLabel } from "@/lib/billing-display";
import { installDesktopAccount, signedInAccount } from "@/lib/desktop-account-test-harness";
import { installDomTestGlobals } from "@/lib/dom-test-setup";
import { createNodeFlowNode } from "@/lib/node-flow";

const dom = installDomTestGlobals();
const { act, cleanup, render, fireEvent } = await import("@testing-library/react");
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
  const generate = container.querySelector<HTMLButtonElement>("[data-audio-tts-generate] button")!;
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
      (text) =>
        quoteTtsMicroUsd({ modelId: "minimax-speech-2.8", textLength: text.length }).microUsd,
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

test("a live quote follows the script length and the selected model", async () => {
  const view = await mountLocalized("en");
  const estimate = () => view.container.querySelector("[data-composer-price]")?.textContent ?? null;
  const selectModel = async (label: string) => {
    if (!document.querySelector("[data-audio-tts-model]"))
      fireEvent.click(view.container.querySelector("[data-audio-settings]")!);
    const trigger = document.querySelector("[data-audio-tts-model]")!;
    trigger.scrollIntoView = () => {};
    fireEvent.keyDown(trigger, { key: "Enter" });
    const option = [...document.querySelectorAll('[role="option"]')].find(
      (item) => item.textContent === label,
    );
    assert.ok(option, label);
    fireEvent.keyDown(option, { key: "Enter" });
  };
  const labels = Object.fromEntries(TTS_MODELS.map((model) => [model.id, model.label]));
  // No script, no quote.
  assert.equal(estimate(), null);

  const input = view.container.querySelector("textarea")!;
  fireEvent.change(input, { target: { value: "x".repeat(100) } });
  const short = quoteTtsMicroUsd({ modelId: "minimax-speech-2.8", textLength: 100 }).microUsd;
  assert.equal(estimate(), formatCostLabel(short, true));

  fireEvent.change(input, { target: { value: "x".repeat(400) } });
  const longer = quoteTtsMicroUsd({ modelId: "minimax-speech-2.8", textLength: 400 }).microUsd;
  assert.ok(longer > short);
  assert.equal(estimate(), formatCostLabel(longer, true));

  for (const modelId of ["elevenlabs-v4", "kokoro"] as const) {
    await selectModel(labels[modelId]);
    const quote = quoteTtsMicroUsd({ modelId, textLength: 400 }).microUsd;
    assert.equal(estimate(), formatCostLabel(quote, true));
  }
});

test("self-hosted audio nodes never quote a price when switching models", async (t) => {
  const original = env.VITE_SELF_HOST_MODE;
  t.after(() => {
    env.VITE_SELF_HOST_MODE = original;
  });
  env.VITE_SELF_HOST_MODE = true;
  const view = await mountLocalized("en");
  const estimate = () => view.container.querySelector("[data-composer-price]")?.textContent ?? null;
  const selectModel = async (label: string) => {
    if (!document.querySelector("[data-audio-tts-model]"))
      fireEvent.click(view.container.querySelector("[data-audio-settings]")!);
    const trigger = document.querySelector("[data-audio-tts-model]")!;
    trigger.scrollIntoView = () => {};
    fireEvent.keyDown(trigger, { key: "Enter" });
    const option = [...document.querySelectorAll('[role="option"]')].find(
      (item) => item.textContent === label,
    );
    assert.ok(option, label);
    fireEvent.keyDown(option, { key: "Enter" });
  };
  const labels = Object.fromEntries(TTS_MODELS.map((model) => [model.id, model.label]));
  assert.equal(estimate(), null);
  const input = view.container.querySelector("textarea")!;
  fireEvent.change(input, { target: { value: "a" } });
  assert.equal(estimate(), null);
  fireEvent.change(input, { target: { value: "x".repeat(400) } });
  for (const modelId of ["kokoro", "elevenlabs-v4", "minimax-speech-2.8"] as const) {
    await selectModel(labels[modelId]);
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
  assert.equal(view.container.querySelector("[data-composer-price]"), null);
  assert.equal(
    view.container.querySelector<HTMLButtonElement>("[data-audio-tts-generate] button")?.disabled,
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
  click('[data-mode="music"]');
  fireEvent.change(text, { target: { value: "Warm piano" } });
  click("[data-audio-tts-generate] button");
  const setting = (selector: string) => {
    if (!document.querySelector(selector)) click("[data-audio-settings]");
    return document.querySelector(selector);
  };
  fireEvent.click(setting('[role="switch"]')!);
  click("[data-audio-tts-generate] button");
  click('[data-mode="effect"]');
  assert.equal(text.value, "");
  assert.equal(document.querySelector('[role="switch"]'), null);
  fireEvent.change(text, { target: { value: "Rain" } });
  fireEvent.change(setting('input[type="range"]')!, { target: { value: "7" } });
  click("[data-audio-tts-generate] button");
  assert.match(container.textContent ?? "", /\$0\.017/);
  click('[data-mode="music"]');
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

test("Berryon Cloud says up front that it cannot make audio, and keeps the script", async (t) => {
  const original = env.VITE_SELF_HOST_MODE;
  env.VITE_SELF_HOST_MODE = true;
  const desktop = installDesktopAccount(signedInAccount);
  t.after(() => {
    cleanup();
    desktop.remove();
    env.VITE_SELF_HOST_MODE = original;
  });
  desktop.publish(signedInAccount);
  const view = await mountLocalized("en");
  const input = view.container.querySelector("textarea")!;
  fireEvent.change(input, { target: { value: "Hello there" } });
  const generate = () =>
    view.container.querySelector<HTMLButtonElement>("[data-audio-tts-generate] button");
  assert.ok(view.container.querySelector("[data-audio-unsupported]"));
  assert.equal(generate()?.disabled, true);
  assert.equal(view.container.querySelector("[data-composer-price]"), null);
  act(() => desktop.publish({ ...signedInAccount, aiSource: "byok" }));
  assert.equal(view.container.querySelector("[data-audio-unsupported]"), null);
  assert.equal(generate()?.disabled, false);
  assert.equal(input.value, "Hello there");
});

async function mountVoice(draft: Partial<NodeFlowNode["draft"]>, lng: "en" | "zh-CN" = "en") {
  const node = createNodeFlowNode("audio", { x: 0, y: 0 }, { id: "audio", title: "Voice" });
  Object.assign(node.draft, draft);
  const submissions: unknown[] = [];
  const { container } = render(
    <I18nextProvider i18n={await localizedI18n(lng)}>
      <NodeFlowAudioNodePanel
        node={node}
        onGenerate={(input) => submissions.push(input)}
        onUpload={() => {}}
      />
    </I18nextProvider>,
  );
  const text = container.querySelector("textarea")!;
  return {
    text,
    submissions,
    type: (value: string) => fireEvent.change(text, { target: { value } }),
    note: () => container.querySelector("[data-audio-english-only]")?.textContent ?? null,
    generate: () => fireEvent.click(container.querySelector("[data-audio-tts-generate] button")!),
  };
}

test("a new node starts with the film voice, which speaks Chinese", async () => {
  const view = await mountVoice({});
  view.type("你好");
  assert.equal(view.note(), null);
  view.generate();
  assert.deepEqual(view.submissions, [
    {
      ...DEFAULT_FILM_VOICE,
      text: "你好",
      withSubtitles: false,
      approvedMicroUsd: quoteTtsMicroUsd({ modelId: DEFAULT_FILM_VOICE.model, textLength: 2 })
        .microUsd,
    },
  ]);
});

test("a node made by the Agent starts from its own script, voice, model and speed", async () => {
  const voice = { model: "minimax-speech-2.8", voiceId: "Wise_Woman", speed: 1.2 } as const;
  const view = await mountVoice({ prompt: "Good morning", audio: { mode: "voice", ...voice } });
  assert.equal(view.text.value, "Good morning");
  view.generate();
  assert.deepEqual(view.submissions, [
    {
      ...voice,
      text: "Good morning",
      withSubtitles: false,
      approvedMicroUsd: quoteTtsMicroUsd({ modelId: voice.model, textLength: 12 }).microUsd,
    },
  ]);
});

test("a voice its model no longer offers falls back to that model's default", async () => {
  const view = await mountVoice({
    prompt: "Hi",
    audio: { mode: "voice", model: "minimax-speech-2.8", voiceId: "retired", speed: 1 },
  });
  view.generate();
  assert.equal((view.submissions[0] as { voiceId: string }).voiceId, "Calm_Woman");
});

test("Kokoro says it only speaks English while the script has CJK characters", async () => {
  const audio = { mode: "voice", model: "kokoro", voiceId: "af_heart", speed: 1 } as const;
  const english = await mountVoice({ prompt: "Hello", audio });
  assert.equal(english.note(), null);
  for (const script of ["Hello 世界", "こんにちは", "안녕하세요"]) {
    english.type(script);
    assert.equal(english.note(), "This model only speaks English");
  }
  english.type("Hello");
  assert.equal(english.note(), null);
  cleanup();
  const chinese = await mountVoice({ prompt: "你好", audio }, "zh-CN");
  assert.equal(chinese.note(), "这个模型只会英文");
});
