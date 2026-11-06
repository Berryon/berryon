import assert from "node:assert/strict";
import test, { after, afterEach, beforeEach } from "node:test";
import {
  type NodeFlowNode,
  TTS_SPEED_MAX,
  TTS_SPEED_MIN,
  TTS_TEXT_MAX,
  ttsGenerateSchema,
} from "@repo/shared";
import { installDomTestGlobals } from "@/lib/dom-test-setup";

const dom = installDomTestGlobals();
const React = await import("react");
const { act, cleanup, fireEvent, render } = await import("@testing-library/react");
const { I18nextProvider } = await import("react-i18next");
const i18next = await import("i18next");
const { nodeFlow: nodeFlowEn } = await import("@/locales/en/node-flow");
const { createNodeFlowNode } = await import("@/lib/node-flow");
const { NODE_FLOW_AUDIO_WAVEFORM_BARS } = await import("@/lib/node-flow-audio-node");
const { NodeFlowAudioNodeCard } = await import("./audio-node");
const { NodeFlowAudioNodePanel, placeNodeFlowAudioPanel } = await import("./audio-node-panel");

const i18n = i18next.createInstance();
await i18n.init({
  lng: "en",
  fallbackLng: "en",
  defaultNS: "nodeFlow",
  resources: { en: { nodeFlow: nodeFlowEn } },
});

const CDN = "https://media.berryon.art";
const playCalls: number[] = [];
const pauseCalls: number[] = [];

function audioNode(withMedia = true): NodeFlowNode {
  const node = createNodeFlowNode(
    "audio",
    { x: 0, y: 0 },
    {
      id: "audio-1",
      title: "Narration",
      prompt: "",
    },
  );
  if (withMedia) node.media = { id: "media-1", url: `${CDN}/voice.mp3` };
  return node;
}

function cardElement(overrides: Record<string, unknown> = {}) {
  return React.createElement(
    I18nextProvider,
    { i18n },
    React.createElement(NodeFlowAudioNodeCard, {
      node: audioNode(),
      loadPeaks: async () => [0.2, 1, 0.6],
      ...overrides,
    } as never),
  );
}

function panelElement(overrides: Record<string, unknown> = {}) {
  return React.createElement(
    I18nextProvider,
    { i18n },
    React.createElement(NodeFlowAudioNodePanel, {
      node: audioNode(),
      onGenerate: () => {},
      onUpload: () => {},
      ...overrides,
    } as never),
  );
}

function renderCard(overrides: Record<string, unknown> = {}) {
  return render(cardElement(overrides));
}

function renderPanel(overrides: Record<string, unknown> = {}) {
  return render(panelElement(overrides));
}

beforeEach(() => {
  playCalls.length = 0;
  pauseCalls.length = 0;
  Object.defineProperty(window.HTMLMediaElement.prototype, "play", {
    configurable: true,
    value: () => {
      playCalls.push(1);
      return Promise.resolve();
    },
  });
  Object.defineProperty(window.HTMLMediaElement.prototype, "pause", {
    configurable: true,
    value: () => {
      pauseCalls.push(1);
    },
  });
  cleanup();
});
afterEach(() => cleanup());
after(() => dom.restore());

test("the waveform renders one bar per computed peak and tracks peak heights", async () => {
  const view = renderCard();
  await act(async () => {});
  const bars = view.container.querySelectorAll("[data-audio-wave] > span");
  assert.equal(bars.length, NODE_FLOW_AUDIO_WAVEFORM_BARS);
  const heights = [...bars].map((bar) => (bar as HTMLElement).style.height);
  assert.ok(heights.includes("100%"));
  assert.ok(heights.every((height) => Number.parseInt(height, 10) >= 4));
  assert.equal(view.container.querySelectorAll("[data-audio-node-player]").length, 1);
});

test("a failing peak loader keeps the deterministic placeholder waveform", async () => {
  const view = renderCard({
    loadPeaks: async () => {
      throw new Error("decode failed");
    },
  });
  await act(async () => {});
  const bars = view.container.querySelectorAll("[data-audio-wave] > span");
  assert.equal(bars.length, NODE_FLOW_AUDIO_WAVEFORM_BARS);
});

test("the custom play/pause control toggles the audio element", () => {
  const view = renderCard();
  const button = view.container.querySelector("[data-audio-play]") as HTMLButtonElement;
  fireEvent.click(button);
  assert.equal(playCalls.length, 1);
  assert.equal(button.getAttribute("aria-label"), nodeFlowEn.audioNode.pause);
  fireEvent.click(button);
  assert.equal(pauseCalls.length, 1);
  assert.equal(button.getAttribute("aria-label"), nodeFlowEn.audioNode.play);
});

test("the time display uses the media duration and current time", () => {
  const view = renderCard();
  const audio = view.container.querySelector("[data-audio-node-player]") as HTMLAudioElement;
  Object.defineProperty(audio, "duration", { configurable: true, value: 65 });
  Object.defineProperty(audio, "currentTime", { configurable: true, value: 3 });
  fireEvent.loadedMetadata(audio);
  fireEvent.timeUpdate(audio);
  assert.equal(view.container.querySelector("[data-audio-time]")?.textContent, "0:03 / 1:05");
});

test("download and save actions hand the node to the injected callbacks", () => {
  const downloaded: NodeFlowNode[] = [];
  const saved: NodeFlowNode[] = [];
  const view = renderCard({
    onDownload: (node: NodeFlowNode) => downloaded.push(node),
    onSave: (node: NodeFlowNode) => saved.push(node),
  });
  fireEvent.click(view.container.querySelector("[data-audio-download]") as Element);
  fireEvent.click(view.container.querySelector("[data-audio-save]") as Element);
  assert.deepEqual(
    downloaded.map((node) => node.id),
    ["audio-1"],
  );
  assert.deepEqual(
    saved.map((node) => node.id),
    ["audio-1"],
  );
  const withoutCallbacks = renderCard();
  assert.equal(
    (withoutCallbacks.container.querySelector("[data-audio-download]") as HTMLButtonElement)
      .disabled,
    true,
  );
});

test("the TTS form validates text and submits the exact generation payload", () => {
  const generated: unknown[] = [];
  const view = renderPanel({ onGenerate: (input: unknown) => generated.push(input) });
  const generate = view.container.querySelector("[data-audio-tts-generate]") as HTMLButtonElement;
  const text = view.container.querySelector("[data-audio-tts-text]") as HTMLTextAreaElement;
  assert.equal(generate.disabled, true);
  fireEvent.change(text, { target: { value: "Hello from the audio node" } });
  assert.equal(
    view.container.querySelector("[data-audio-tts-count]")?.textContent,
    `25/${TTS_TEXT_MAX}`,
  );
  assert.equal(generate.disabled, false);
  fireEvent.click(generate);
  assert.deepEqual(generated, [
    {
      model: "kokoro",
      text: "Hello from the audio node",
      voiceId: "af_heart",
      speed: 1,
      withSubtitles: false,
    },
  ]);
  // Voice, speed and subtitle toggles flow into the next payload.
  fireEvent.change(view.container.querySelector("[data-audio-tts-voice]") as Element, {
    target: { value: "am_michael" },
  });
  fireEvent.change(view.container.querySelector("[data-audio-tts-speed]") as Element, {
    target: { value: String(TTS_SPEED_MAX) },
  });
  fireEvent.click(view.container.querySelector("[data-audio-subtitles]") as Element);
  fireEvent.click(generate);
  assert.deepEqual(generated[1], {
    model: "kokoro",
    text: "Hello from the audio node",
    voiceId: "am_michael",
    speed: TTS_SPEED_MAX,
    withSubtitles: true,
  });
});

test("the speed slider is bounded by the shared TTS contract", () => {
  const generated: Array<{ model: string; text: string; voiceId: string; speed: number }> = [];
  const view = renderPanel({ onGenerate: (input: never) => generated.push(input) });
  const slider = view.container.querySelector("[data-audio-tts-speed]") as HTMLInputElement;
  assert.equal(slider.min, String(TTS_SPEED_MIN));
  assert.equal(slider.max, String(TTS_SPEED_MAX));
  const text = view.container.querySelector("[data-audio-tts-text]") as HTMLTextAreaElement;
  fireEvent.change(text, { target: { value: "Speed contract" } });
  const generate = view.container.querySelector("[data-audio-tts-generate]") as HTMLButtonElement;
  // 1.6-2.0 cannot be selected: the browser clamps the range to the shared contract maximum.
  for (const picked of ["1.6", "1.8", "2"]) {
    fireEvent.change(slider, { target: { value: picked } });
    assert.equal(slider.value, String(TTS_SPEED_MAX), `picked ${picked}`);
    assert.ok(Number(slider.value) <= TTS_SPEED_MAX);
  }
  fireEvent.click(generate);
  const payload = generated.at(-1) ?? { model: "kokoro", text: "", voiceId: "", speed: 0 };
  assert.equal(payload.speed, TTS_SPEED_MAX);
  assert.equal(
    ttsGenerateSchema.safeParse({
      text: payload.text,
      voiceId: payload.voiceId,
      speed: payload.speed,
    }).success,
    true,
  );
  assert.equal(
    ttsGenerateSchema.safeParse({ text: payload.text, voiceId: payload.voiceId, speed: 2 }).success,
    false,
  );
  // The default 1x and the bounds stay selectable and contract-valid.
  for (const accepted of ["1", String(TTS_SPEED_MIN), String(TTS_SPEED_MAX)]) {
    fireEvent.change(slider, { target: { value: accepted } });
    fireEvent.click(generate);
    assert.equal((generated.at(-1) ?? { speed: 0 }).speed, Number(accepted));
  }
});

test("over-limit text disables generation", () => {
  const view = renderPanel();
  const text = view.container.querySelector("[data-audio-tts-text]") as HTMLTextAreaElement;
  fireEvent.change(text, { target: { value: "x".repeat(TTS_TEXT_MAX + 1) } });
  assert.equal(
    (view.container.querySelector("[data-audio-tts-generate]") as HTMLButtonElement).disabled,
    true,
  );
  assert.equal(
    view.container.querySelector("[data-audio-tts-count]")?.textContent,
    `${TTS_TEXT_MAX + 1}/${TTS_TEXT_MAX}`,
  );
});

test("generating and error states disable the form and surface the failure", () => {
  const view = renderPanel({ generating: true, error: nodeFlowEn.audioNode.failed });
  const generate = view.container.querySelector("[data-audio-tts-generate]") as HTMLButtonElement;
  assert.ok(view.container.querySelector("[data-audio-generating]"));
  assert.equal(generate.disabled, true);
  assert.equal(
    (view.container.querySelector("[data-audio-tts-text]") as HTMLTextAreaElement).disabled,
    true,
  );
  assert.equal(
    (view.container.querySelector("[data-audio-upload]") as HTMLButtonElement).disabled,
    true,
  );
  const error = view.container.querySelector("[data-audio-error]") as HTMLElement;
  assert.ok(error);
  assert.equal(error.getAttribute("role"), "alert");
  assert.equal(error.textContent, nodeFlowEn.audioNode.failed);
});

test("upload and close actions call the host callbacks", () => {
  const uploads: number[] = [];
  const closes: number[] = [];
  const view = renderPanel({
    onUpload: () => uploads.push(1),
    onClose: () => closes.push(1),
  });
  fireEvent.click(view.container.querySelector("[data-audio-upload]") as Element);
  fireEvent.click(view.container.querySelector("[data-audio-panel-close]") as Element);
  assert.equal(uploads.length, 1);
  assert.equal(closes.length, 1);
});

test("locked audio cards and panels disable every action", () => {
  const card = renderCard({ locked: true });
  assert.equal(
    (card.container.querySelector("[data-audio-play]") as HTMLButtonElement).disabled,
    true,
  );
  assert.equal(
    (card.container.querySelector("[data-audio-download]") as HTMLButtonElement).disabled,
    true,
  );
  assert.equal(
    (card.container.querySelector("[data-audio-save]") as HTMLButtonElement).disabled,
    true,
  );
  const panel = renderPanel({ locked: true });
  for (const selector of [
    "[data-audio-tts-text]",
    "[data-audio-tts-voice]",
    "[data-audio-tts-speed]",
    "[data-audio-subtitles]",
    "[data-audio-tts-generate]",
    "[data-audio-upload]",
  ]) {
    assert.equal(
      (panel.container.querySelector(selector) as HTMLInputElement | HTMLButtonElement).disabled,
      true,
      selector,
    );
  }
});

test("nodes with existing audio show the regenerate header and the empty card shows its state", () => {
  const panel = renderPanel();
  assert.match(
    panel.container.querySelector(".nf-audio-panel-title")?.textContent ?? "",
    new RegExp(nodeFlowEn.audioNode.regenerate),
  );
  const empty = renderCard({ node: audioNode(false) });
  assert.equal(empty.container.querySelector("[data-audio-node-player]"), null);
  assert.equal(
    empty.container.querySelector(".nf-audio-node-empty-text")?.textContent,
    nodeFlowEn.audioNode.empty,
  );
});

interface ClampInput {
  naturalHeight: number;
  viewportWidth: number;
  viewportHeight: number;
  nodeTop: number;
  nodeBottom: number;
  nodeCenterX: number;
  panelWidth: number;
  nodeGap?: number;
  margin?: number;
}

/** Final screen-space rect implied by a clamp decision. */
function clampedRect(input: ClampInput) {
  const margin = input.margin ?? 8;
  const gap = input.nodeGap ?? 8;
  const placement = placeNodeFlowAudioPanel(input) as {
    side: "above" | "below";
    maxHeight: number | null;
    shiftX: number;
    shiftY: number;
    maxWidth: number | null;
  };
  const height = placement.maxHeight ?? input.naturalHeight;
  const width = Math.min(input.panelWidth, placement.maxWidth ?? input.panelWidth);
  const top =
    (placement.side === "above" ? input.nodeTop - gap - height : input.nodeBottom + gap) +
    placement.shiftY;
  const left = input.nodeCenterX - width / 2 + placement.shiftX;
  return { placement, top, left, width, height, margin };
}

function assertInsideViewport(input: ClampInput) {
  const rect = clampedRect(input);
  assert.equal(rect.placement.side === "above" || rect.placement.side === "below", true);
  assert.ok(rect.top >= rect.margin - 0.001, `top ${rect.top}`);
  assert.ok(rect.top + rect.height <= input.viewportHeight - rect.margin + 0.001, "bottom");
  assert.ok(rect.left >= rect.margin - 0.001, `left ${rect.left}`);
  assert.ok(rect.left + rect.width <= input.viewportWidth - rect.margin + 0.001, "right");
  return rect;
}

test("the D06 audio form stays inside the viewport for node position and zoom combinations", () => {
  const base: ClampInput = {
    naturalHeight: 241,
    viewportWidth: 1470,
    viewportHeight: 998,
    nodeTop: 400,
    nodeBottom: 560,
    nodeCenterX: 735,
    panelWidth: 320,
  };
  const centered = assertInsideViewport(base);
  assert.equal(centered.placement.side, "above");
  assert.equal(centered.placement.maxHeight, null);
  assert.equal(centered.placement.shiftX, 0);
  assert.equal(centered.placement.shiftY, 0);

  // Node dragged near the top: the form flips below instead of leaving the viewport.
  const nearTop = assertInsideViewport({ ...base, nodeTop: 60, nodeBottom: 220 });
  assert.equal(nearTop.placement.side, "below");
  assert.equal(nearTop.placement.maxHeight, null);

  // Node dragged near the bottom: the form stays above.
  const nearBottom = assertInsideViewport({ ...base, nodeTop: 820, nodeBottom: 980 });
  assert.equal(nearBottom.placement.side, "above");
  assert.equal(nearBottom.placement.maxHeight, null);

  // Node partly off the top edge still gets a fully visible form.
  const clippedTop = assertInsideViewport({ ...base, nodeTop: -120, nodeBottom: 40 });
  assert.equal(clippedTop.placement.side, "below");
  assert.equal(clippedTop.placement.maxHeight, null);

  // Horizontally clamped left/right nodes.
  const nearLeft = assertInsideViewport({ ...base, nodeCenterX: 40 });
  assert.ok(nearLeft.placement.shiftX > 0);
  const nearRight = assertInsideViewport({ ...base, nodeCenterX: 1440 });
  assert.ok(nearRight.placement.shiftX < 0);

  // Small viewport with a tall form: internal scrolling caps the height and keeps it visible.
  const small = assertInsideViewport({
    ...base,
    viewportWidth: 1280,
    viewportHeight: 720,
    nodeTop: 280,
    nodeBottom: 440,
    naturalHeight: 520,
  });
  assert.notEqual(small.placement.maxHeight, null);
  assert.ok((small.placement.maxHeight ?? 0) >= 120);

  // Zoomed-in canvas near an edge: the form cannot fit either side, so its height is capped.
  const zoomed = assertInsideViewport({
    ...base,
    naturalHeight: 241 * 2.2,
    panelWidth: 320 * 2.2,
    nodeTop: 500,
    nodeBottom: 660,
  });
  assert.notEqual(zoomed.placement.maxHeight, null);
  assert.ok((zoomed.placement.maxHeight ?? 0) >= 120);
});

test("the TTS panel renders the provider cost hint", () => {
  const view = renderPanel();
  const hint = view.container.querySelector("[data-audio-cost-hint]");
  assert.ok(hint);
  assert.match(hint.textContent ?? "", /external TTS service/);
  assert.match(hint.textContent ?? "", /No credits are charged/);
});

test("the model selector swaps the voice list and respects each model's text limit", () => {
  const generated: Array<{ model: string; text: string; voiceId: string; speed: number }> = [];
  const view = renderPanel({ onGenerate: (input: never) => generated.push(input) });
  const model = view.container.querySelector("[data-audio-tts-model]") as HTMLSelectElement;
  assert.deepEqual(
    [...model.options].map((option) => option.value),
    ["kokoro", "elevenlabs-v4", "minimax-speech-2.8"],
  );
  assert.equal(model.value, "kokoro");
  const voice = view.container.querySelector("[data-audio-tts-voice]") as HTMLSelectElement;
  assert.equal(voice.value, "af_heart");
  const text = view.container.querySelector("[data-audio-tts-text]") as HTMLTextAreaElement;
  assert.equal(text.maxLength, 1000);

  fireEvent.change(model, { target: { value: "elevenlabs-v4" } });
  assert.equal(voice.value, "Rachel");
  assert.deepEqual(
    [...voice.options].map((option) => option.value),
    [
      "Aria",
      "Rachel",
      "Charlotte",
      "Sarah",
      "Laura",
      "Charlie",
      "George",
      "Liam",
      "Alice",
      "Jessica",
      "Brian",
      "Daniel",
    ],
  );
  assert.equal(text.maxLength, 5000);
  // ElevenLabs v4 has no speed control in the API mapping.
  assert.equal(view.container.querySelector("[data-audio-tts-speed]"), null);

  fireEvent.change(model, { target: { value: "minimax-speech-2.8" } });
  assert.equal(voice.value, "Wise_Woman");
  assert.equal(text.maxLength, 10000);
  assert.ok(view.container.querySelector("[data-audio-tts-speed]"));

  fireEvent.change(text, { target: { value: "Premium line" } });
  fireEvent.click(view.container.querySelector("[data-audio-tts-generate]") as Element);
  assert.deepEqual(generated.at(-1), {
    model: "minimax-speech-2.8",
    text: "Premium line",
    voiceId: "Wise_Woman",
    speed: 1,
    withSubtitles: false,
  });
});
