import assert from "node:assert/strict";
import test, { after, afterEach, beforeEach } from "node:test";
import {
  createNodeFlowDocument,
  type NodeFlowDocument,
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
const { buildNodeFlowTimeline, setNodeFlowTimelineAudio, updateNodeFlowTimelineShot } =
  await import("@/lib/node-flow-timeline");
const { NodeFlowAudioPanel } = await import("./audio-panel");

const i18n = i18next.createInstance();
await i18n.init({
  lng: "en",
  fallbackLng: "en",
  defaultNS: "nodeFlow",
  resources: { en: { nodeFlow: nodeFlowEn } },
});

const CDN = "https://img.berryon.art";

function videoNode(id: string, position: { x: number; y: number }, title: string): NodeFlowNode {
  return createNodeFlowNode("video", position, {
    id,
    title,
    prompt: `Prompt ${id}`,
    video: {
      model: "veo-3.1-fast-generate-preview",
      mode: "text",
      duration: 4,
      aspectRatio: "16:9",
    },
  });
}

/** Three shots in timeline order; shot-a carries narration+dialogue, shot-b only dialogue. */
function baseDocument(): NodeFlowDocument {
  const document = createNodeFlowDocument();
  document.nodes.push(
    videoNode("shot-a", { x: 0, y: 0 }, "Opening"),
    videoNode("shot-b", { x: 400, y: 0 }, "Middle"),
    videoNode("shot-c", { x: 800, y: 0 }, "Closing"),
  );
  const withA = updateNodeFlowTimelineShot(document, "shot-a", {
    narration: "Opening narration",
    dialogue: "Opening line",
  });
  return updateNodeFlowTimelineShot(withA, "shot-b", { dialogue: "Middle line" });
}

interface FakeEditorState {
  editor: unknown;
  commits: NodeFlowDocument[];
  current: NodeFlowDocument;
}

function createFakeEditor(document: NodeFlowDocument): FakeEditorState {
  let current = document;
  const commits: NodeFlowDocument[] = [];
  const state: FakeEditorState = {
    commits,
    get current() {
      return current;
    },
    editor: undefined,
  };
  state.editor = {
    commit: (update: (document: NodeFlowDocument) => NodeFlowDocument): boolean => {
      const next = update(current);
      if (next === current) return false;
      current = next;
      commits.push(next);
      return true;
    },
  };
  return state;
}

function fakeGenerator(
  result = {
    assetId: "asset-1",
    url: `${CDN}/tts.wav`,
    title: "tts-af_heart.wav",
    mimeType: "audio/wav",
    durationSeconds: 2.5,
  },
) {
  const calls: Array<{ model: string; text: string; voiceId: string; speed: number }> = [];
  const generate = async (input: {
    model: string;
    text: string;
    voiceId: string;
    speed: number;
  }) => {
    calls.push(input);
    return result;
  };
  return { calls, generate };
}

function audioElement(
  document: NodeFlowDocument,
  editor: unknown,
  overrides: Record<string, unknown> = {},
) {
  return React.createElement(
    I18nextProvider,
    { i18n },
    React.createElement(NodeFlowAudioPanel, {
      document,
      editor,
      locked: false,
      loadAudioAssets: async () => [],
      ...overrides,
    } as never),
  );
}

function renderAudioPanel(
  document: NodeFlowDocument,
  editor: unknown,
  overrides: Record<string, unknown> = {},
) {
  return render(audioElement(document, editor, overrides));
}

function openPanel() {
  fireEvent.click(window.document.querySelector("[data-audio-trigger]") as Element);
}

function shotRows(container: HTMLElement) {
  return [...container.querySelectorAll("[data-audio-shot]")];
}

beforeEach(() => cleanup());
afterEach(() => cleanup());
after(() => dom.restore());

test("shots list in timeline order and selecting a shot prefills the voiceover text", () => {
  const fake = createFakeEditor(baseDocument());
  const { container } = renderAudioPanel(fake.current, fake.editor);
  openPanel();
  const rows = shotRows(container);
  assert.equal(rows.length, 3);
  assert.match(rows[0]?.textContent ?? "", /Opening/);
  assert.match(rows[2]?.textContent ?? "", /Closing/);
  assert.match(rows[0]?.textContent ?? "", new RegExp(nodeFlowEn.audio.noVoice));
  // The first shot is selected on open and prefills narration over dialogue.
  assert.equal(rows[0]?.getAttribute("data-audio-shot-selected"), "true");
  const text = container.querySelector("[data-audio-text]") as HTMLTextAreaElement;
  assert.equal(text.value, "Opening narration");
  fireEvent.click(rows[1] as Element);
  assert.equal(shotRows(container)[1]?.getAttribute("data-audio-shot-selected"), "true");
  assert.equal(shotRows(container)[0]?.getAttribute("data-audio-shot-selected"), null);
  assert.equal(text.value, "Middle line");
});

test("generating a voiceover calls the injected generator with the UI parameters", async () => {
  const fake = createFakeEditor(baseDocument());
  const generator = fakeGenerator();
  const view = renderAudioPanel(fake.current, fake.editor, {
    generateVoiceover: generator.generate,
  });
  openPanel();
  const text = view.container.querySelector("[data-audio-text]") as HTMLTextAreaElement;
  fireEvent.change(text, { target: { value: "A calmer opening line" } });
  const voice = view.container.querySelector("[data-audio-voice]") as HTMLSelectElement;
  assert.equal(voice.value, "af_heart");
  fireEvent.change(voice, { target: { value: "am_michael" } });
  const speed = view.container.querySelector("[data-audio-speed]") as HTMLInputElement;
  assert.equal(speed.value, "1");
  fireEvent.change(speed, { target: { value: "1.2" } });
  await act(async () => {
    fireEvent.click(view.container.querySelector("[data-audio-generate]") as Element);
  });
  assert.deepEqual(generator.calls, [
    { model: "kokoro", text: "A calmer opening line", voiceId: "am_michael", speed: 1.2 },
  ]);
  assert.equal(fake.commits.length, 1);
  const plan = buildNodeFlowTimeline(fake.current);
  assert.equal(plan.shots[0]?.voiceoverUrl, `${CDN}/tts.wav`);
  assert.equal(plan.shots[0]?.voiceoverName, "tts-af_heart.wav");
  assert.match(
    view.container.querySelector("[data-audio-status]")?.textContent ?? "",
    new RegExp(nodeFlowEn.audio.generated),
  );
  // The committed document updates the shot row and the preview source.
  view.rerender(audioElement(fake.current, fake.editor, { generateVoiceover: generator.generate }));
  assert.match(shotRows(view.container)[0]?.textContent ?? "", /tts-af_heart/);
  const preview = view.container.querySelector("[data-audio-preview]") as HTMLAudioElement;
  assert.equal(preview.getAttribute("src"), `${CDN}/tts.wav`);
  assert.equal(
    view.container.querySelector("[data-audio-preview-label]")?.textContent,
    "tts-af_heart.wav",
  );
});

test("a failed generation shows an inline alert and never writes the document", async () => {
  const fake = createFakeEditor(baseDocument());
  const generateVoiceover = async () => {
    throw new Error("provider failed");
  };
  const view = renderAudioPanel(fake.current, fake.editor, { generateVoiceover });
  openPanel();
  await act(async () => {
    fireEvent.click(view.container.querySelector("[data-audio-generate]") as Element);
  });
  const alert = view.container.querySelector("[data-audio-error]") as HTMLElement;
  assert.ok(alert);
  assert.equal(alert.getAttribute("role"), "alert");
  assert.equal(alert.textContent, nodeFlowEn.audio.error);
  assert.equal(fake.commits.length, 0);
  assert.equal(view.container.querySelector("[data-audio-status]"), null);
});

test("locked panels disable generation, preview clearing and the textarea", () => {
  const fake = createFakeEditor(baseDocument());
  const view = renderAudioPanel(fake.current, fake.editor, { locked: true });
  openPanel();
  assert.equal(
    (view.container.querySelector("[data-audio-text]") as HTMLTextAreaElement).disabled,
    true,
  );
  assert.equal(
    (view.container.querySelector("[data-audio-generate]") as HTMLButtonElement).disabled,
    true,
  );
  assert.equal(
    (view.container.querySelector("[data-audio-clear-voice]") as HTMLButtonElement).disabled,
    true,
  );
  assert.ok(view.container.querySelector("[data-audio-locked]"));
});

test("generation is disabled for empty and over-limit text", async () => {
  const fake = createFakeEditor(baseDocument());
  const view = renderAudioPanel(fake.current, fake.editor, {
    generateVoiceover: fakeGenerator().generate,
  });
  openPanel();
  const rows = shotRows(view.container);
  fireEvent.click(rows[2] as Element);
  const generate = view.container.querySelector("[data-audio-generate]") as HTMLButtonElement;
  assert.equal(
    (view.container.querySelector("[data-audio-text]") as HTMLTextAreaElement).value,
    "",
  );
  assert.equal(generate.disabled, true);
  const text = view.container.querySelector("[data-audio-text]") as HTMLTextAreaElement;
  await act(async () => {
    fireEvent.change(text, { target: { value: "x".repeat(TTS_TEXT_MAX) } });
  });
  assert.equal(generate.disabled, false);
  await act(async () => {
    fireEvent.change(text, { target: { value: "x".repeat(TTS_TEXT_MAX + 1) } });
  });
  assert.equal(generate.disabled, true);
});

test("preview prioritises voiceover, then custom music, then the built-in track", () => {
  const voiceoverDocument = updateNodeFlowTimelineShot(baseDocument(), "shot-a", {
    voiceoverUrl: `${CDN}/voice.wav`,
    voiceoverName: "voice.wav",
  });
  const voiceover = createFakeEditor(voiceoverDocument);
  const first = renderAudioPanel(voiceover.current, voiceover.editor);
  openPanel();
  assert.equal(
    (first.container.querySelector("[data-audio-preview]") as HTMLAudioElement).getAttribute("src"),
    `${CDN}/voice.wav`,
  );
  assert.equal(
    first.container.querySelector("[data-audio-preview-label]")?.textContent,
    "voice.wav",
  );
  first.unmount();

  const musicDocument = setNodeFlowTimelineAudio(baseDocument(), {
    musicUrl: `${CDN}/custom.mp3`,
    musicName: "custom.mp3",
  });
  const music = createFakeEditor(musicDocument);
  const second = renderAudioPanel(music.current, music.editor);
  openPanel();
  assert.equal(
    (second.container.querySelector("[data-audio-preview]") as HTMLAudioElement).getAttribute(
      "src",
    ),
    `${CDN}/custom.mp3`,
  );
  assert.equal(
    second.container.querySelector("[data-audio-preview-label]")?.textContent,
    "custom.mp3",
  );
  second.unmount();

  const builtinDocument = setNodeFlowTimelineAudio(baseDocument(), {
    musicTrack: "soft-pulse",
  });
  const builtin = createFakeEditor(builtinDocument);
  const third = renderAudioPanel(builtin.current, builtin.editor);
  openPanel();
  assert.equal(
    (third.container.querySelector("[data-audio-preview]") as HTMLAudioElement).getAttribute("src"),
    "/audio/soft-pulse.mp3",
  );
  assert.equal(
    third.container.querySelector("[data-audio-preview-label]")?.textContent,
    nodeFlowEn.timeline.musicSoftPulse,
  );
  third.unmount();

  const silent = createFakeEditor(baseDocument());
  const fourth = renderAudioPanel(silent.current, silent.editor);
  openPanel();
  assert.equal(fourth.container.querySelector("[data-audio-preview]"), null);
});

test("clearing the shot voiceover removes it from the timeline", () => {
  const document = updateNodeFlowTimelineShot(baseDocument(), "shot-a", {
    voiceoverUrl: `${CDN}/voice.wav`,
    voiceoverName: "voice.wav",
  });
  const fake = createFakeEditor(document);
  const view = renderAudioPanel(fake.current, fake.editor);
  openPanel();
  const clear = view.container.querySelector("[data-audio-clear-voice]") as HTMLButtonElement;
  assert.equal(clear.disabled, false);
  fireEvent.click(clear);
  assert.equal(fake.commits.length, 1);
  const plan = buildNodeFlowTimeline(fake.current);
  assert.equal(plan.shots[0]?.voiceoverUrl, null);
  assert.equal(plan.shots[0]?.voiceoverName, null);
  view.rerender(audioElement(fake.current, fake.editor));
  assert.match(
    shotRows(view.container)[0]?.textContent ?? "",
    new RegExp(nodeFlowEn.audio.noVoice),
  );
  assert.equal(
    (view.container.querySelector("[data-audio-clear-voice]") as HTMLButtonElement).disabled,
    true,
  );
});

test("speed input clamps out-of-range values and empty input to the shared contract range", () => {
  const fake = createFakeEditor(baseDocument());
  const view = renderAudioPanel(fake.current, fake.editor, {
    generateVoiceover: fakeGenerator(),
  });
  openPanel();
  const speed = view.container.querySelector("[data-audio-speed]") as HTMLInputElement;
  assert.equal(speed.min, String(TTS_SPEED_MIN));
  assert.equal(speed.max, String(TTS_SPEED_MAX));
  fireEvent.change(speed, { target: { value: "0" } });
  assert.equal(speed.value, String(TTS_SPEED_MIN));
  fireEvent.change(speed, { target: { value: "1.9" } });
  assert.equal(speed.value, String(TTS_SPEED_MAX));
  fireEvent.change(speed, { target: { value: "2" } });
  assert.equal(speed.value, String(TTS_SPEED_MAX));
  fireEvent.change(speed, { target: { value: "" } });
  assert.equal(speed.value, String(TTS_SPEED_MIN));
});

test("the numeric speed input cannot submit a value the shared contract rejects", async () => {
  const fake = createFakeEditor(baseDocument());
  const generator = fakeGenerator();
  const view = renderAudioPanel(fake.current, fake.editor, {
    generateVoiceover: generator.generate,
  });
  openPanel();
  const text = view.container.querySelector("[data-audio-text]") as HTMLTextAreaElement;
  fireEvent.change(text, { target: { value: "Speed contract" } });
  const speed = view.container.querySelector("[data-audio-speed]") as HTMLInputElement;
  fireEvent.change(speed, { target: { value: "2" } });
  await act(async () => {
    fireEvent.click(view.container.querySelector("[data-audio-generate]") as Element);
  });
  const payload = generator.calls.at(-1) ?? { model: "kokoro", text: "", voiceId: "", speed: 0 };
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
});

test("a pending generation ignores a second click", async () => {
  let calls = 0;
  const pending = new Promise<never>(() => {});
  const view = renderAudioPanel(baseDocument(), createFakeEditor(baseDocument()).editor, {
    generateVoiceover: () => {
      calls += 1;
      return pending;
    },
  });
  openPanel();
  const generate = view.container.querySelector("[data-audio-generate]") as HTMLButtonElement;
  await act(async () => {
    fireEvent.click(generate);
    fireEvent.click(generate);
  });
  assert.equal(calls, 1);
});

interface TestAudioAsset {
  id: string;
  title: string;
  url: string;
  duration: number | null;
}

function asset(id: string, title: string, duration: number | null = 2.5): TestAudioAsset {
  return { id, title, url: `${CDN}/assets/${id}.mp3`, duration };
}

function fakeAssetLoader(assets: TestAudioAsset[]) {
  let calls = 0;
  const load = async () => {
    calls += 1;
    return assets;
  };
  return {
    load,
    get calls() {
      return calls;
    },
  };
}

async function flushLibrary() {
  await act(async () => {});
}

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function capturingGenerator(failures: number) {
  const calls: Array<{ text: string; voiceId: string; speed: number; requestKey?: string }> = [];
  let remainingFailures = failures;
  const generate = async (
    input: { text: string; voiceId: string; speed: number },
    requestKey?: string,
  ) => {
    calls.push({ ...input, requestKey });
    if (remainingFailures > 0) {
      remainingFailures -= 1;
      throw new Error("provider failed");
    }
    return {
      assetId: "asset-1",
      url: `${CDN}/tts.wav`,
      title: "tts.wav",
      mimeType: "audio/wav",
      durationSeconds: 2.5,
    };
  };
  return { calls, generate };
}

test("a failed retry reuses the request key and the key is never written into the document", async () => {
  const fake = createFakeEditor(baseDocument());
  const generator = capturingGenerator(1);
  const view = renderAudioPanel(fake.current, fake.editor, {
    generateVoiceover: generator.generate,
  });
  openPanel();
  const text = view.container.querySelector("[data-audio-text]") as HTMLTextAreaElement;
  fireEvent.change(text, { target: { value: "Retry me" } });
  const generate = view.container.querySelector("[data-audio-generate]") as Element;

  await act(async () => {
    fireEvent.click(generate);
  });
  assert.equal(generator.calls.length, 1);
  const failedKey = generator.calls[0]?.requestKey;
  assert.match(failedKey ?? "", UUID_V4);
  assert.equal(fake.commits.length, 0);

  // Same payload retry: the idempotency key is reused so the server can replay its result.
  await act(async () => {
    fireEvent.click(generate);
  });
  assert.equal(generator.calls.length, 2);
  assert.equal(generator.calls[1]?.requestKey, failedKey);
  assert.equal(fake.commits.length, 1);
  assert.equal(JSON.stringify(fake.current).includes(failedKey as string), false);

  // A new generate action after success mints a fresh key; it never lands in the document.
  await act(async () => {
    fireEvent.click(generate);
  });
  assert.equal(generator.calls.length, 3);
  assert.match(generator.calls[2]?.requestKey ?? "", UUID_V4);
  assert.notEqual(generator.calls[2]?.requestKey, failedKey);
  assert.equal(
    JSON.stringify(fake.current).includes(generator.calls[2]?.requestKey as string),
    false,
  );
});

test("closing the panel abandons a failed attempt so reopening starts a new request key", async () => {
  const fake = createFakeEditor(baseDocument());
  const generator = capturingGenerator(1);
  const view = renderAudioPanel(fake.current, fake.editor, {
    generateVoiceover: generator.generate,
  });
  openPanel();
  const generate = view.container.querySelector("[data-audio-generate]") as Element;
  await act(async () => {
    fireEvent.click(generate);
  });
  assert.equal(generator.calls.length, 1);
  const abandonedKey = generator.calls[0]?.requestKey;
  assert.match(abandonedKey ?? "", UUID_V4);

  fireEvent.click(view.container.querySelector("[data-audio-trigger]") as Element);
  assert.equal(view.container.querySelector("[data-audio-panel]"), null);
  fireEvent.click(view.container.querySelector("[data-audio-trigger]") as Element);
  const reopened = view.container.querySelector("[data-audio-generate]") as Element;
  await act(async () => {
    fireEvent.click(reopened);
  });
  assert.equal(generator.calls.length, 2);
  assert.match(generator.calls[1]?.requestKey ?? "", UUID_V4);
  assert.notEqual(generator.calls[1]?.requestKey, abandonedKey);
});

test("the audio library lists stored assets with title and duration", async () => {
  const fake = createFakeEditor(baseDocument());
  const loader = fakeAssetLoader([
    asset("audio-1", "Opening take", 2.5),
    asset("audio-2", "No duration", null),
  ]);
  const view = renderAudioPanel(fake.current, fake.editor, { loadAudioAssets: loader.load });
  openPanel();
  await flushLibrary();
  assert.equal(loader.calls, 1);
  const rows = [...view.container.querySelectorAll("[data-audio-asset]")];
  assert.equal(rows.length, 2);
  assert.equal(rows[0]?.getAttribute("data-audio-asset-id"), "audio-1");
  assert.match(rows[0]?.textContent ?? "", /Opening take/);
  assert.match(rows[0]?.textContent ?? "", /2\.5s/);
  assert.match(rows[1]?.textContent ?? "", /No duration/);
  assert.match(rows[1]?.textContent ?? "", /—/);
  assert.equal(view.container.querySelector("[data-audio-library-loading]"), null);
});

test("playing a stored asset switches the library preview", async () => {
  const fake = createFakeEditor(baseDocument());
  const [first, second] = [asset("audio-1", "One"), asset("audio-2", "Two")];
  const loader = fakeAssetLoader([first as TestAudioAsset, second as TestAudioAsset]);
  const view = renderAudioPanel(fake.current, fake.editor, { loadAudioAssets: loader.load });
  openPanel();
  await flushLibrary();
  const buttons = [...view.container.querySelectorAll("[data-audio-asset-play]")];
  fireEvent.click(buttons[0] as Element);
  assert.equal(
    (view.container.querySelector("[data-audio-asset-preview]") as HTMLAudioElement).getAttribute(
      "src",
    ),
    first?.url,
  );
  fireEvent.click(buttons[1] as Element);
  assert.equal(
    (view.container.querySelector("[data-audio-asset-preview]") as HTMLAudioElement).getAttribute(
      "src",
    ),
    second?.url,
  );
  // Clicking the active asset stops the preview.
  fireEvent.click(buttons[1] as Element);
  assert.equal(view.container.querySelector("[data-audio-asset-preview]"), null);
});

test("using a stored asset as voiceover commits it on the selected shot", async () => {
  const fake = createFakeEditor(baseDocument());
  const loader = fakeAssetLoader([asset("audio-1", "Opening take")]);
  const view = renderAudioPanel(fake.current, fake.editor, { loadAudioAssets: loader.load });
  openPanel();
  await flushLibrary();
  fireEvent.click(shotRows(view.container)[1] as Element);
  fireEvent.click(view.container.querySelector("[data-audio-asset-use-voice]") as Element);
  const plan = buildNodeFlowTimeline(fake.current);
  assert.equal(plan.shots[1]?.voiceoverUrl, `${CDN}/assets/audio-1.mp3`);
  assert.equal(plan.shots[1]?.voiceoverName, "Opening take");
  assert.equal(plan.shots[0]?.voiceoverUrl, null);
  assert.match(
    view.container.querySelector("[data-audio-asset-status]")?.textContent ?? "",
    /Opening take/,
  );
});

test("using a stored asset as music commits the timeline soundtrack", async () => {
  const fake = createFakeEditor(baseDocument());
  const loader = fakeAssetLoader([asset("audio-1", "Night bed")]);
  const view = renderAudioPanel(fake.current, fake.editor, { loadAudioAssets: loader.load });
  openPanel();
  await flushLibrary();
  fireEvent.click(view.container.querySelector("[data-audio-asset-use-music]") as Element);
  const plan = buildNodeFlowTimeline(fake.current);
  assert.equal(plan.audio.musicUrl, `${CDN}/assets/audio-1.mp3`);
  assert.equal(plan.audio.musicName, "Night bed");
  assert.match(
    view.container.querySelector("[data-audio-asset-status]")?.textContent ?? "",
    /Night bed/,
  );
});

test("locked panels disable library playback and reuse actions", async () => {
  const fake = createFakeEditor(baseDocument());
  const loader = fakeAssetLoader([asset("audio-1", "Opening take")]);
  const view = renderAudioPanel(fake.current, fake.editor, {
    loadAudioAssets: loader.load,
    locked: true,
  });
  openPanel();
  await flushLibrary();
  for (const selector of [
    "[data-audio-library-refresh]",
    "[data-audio-asset-play]",
    "[data-audio-asset-use-voice]",
    "[data-audio-asset-use-music]",
  ]) {
    assert.equal(
      (view.container.querySelector(selector) as HTMLButtonElement).disabled,
      true,
      selector,
    );
  }
});

test("an empty library shows the empty state", async () => {
  const fake = createFakeEditor(baseDocument());
  const loader = fakeAssetLoader([]);
  const view = renderAudioPanel(fake.current, fake.editor, { loadAudioAssets: loader.load });
  openPanel();
  await flushLibrary();
  assert.equal(
    view.container.querySelector("[data-audio-library-empty]")?.textContent,
    nodeFlowEn.audio.libraryEmpty,
  );
  assert.equal(view.container.querySelectorAll("[data-audio-asset]").length, 0);
});

test("a failed library load shows an alert and keeps the rest of the panel usable", async () => {
  const fake = createFakeEditor(baseDocument());
  const view = renderAudioPanel(fake.current, fake.editor, {
    loadAudioAssets: async () => {
      throw new Error("network");
    },
  });
  openPanel();
  await flushLibrary();
  const alert = view.container.querySelector("[data-audio-library-error]") as HTMLElement;
  assert.ok(alert);
  assert.equal(alert.getAttribute("role"), "alert");
  assert.equal(alert.textContent, nodeFlowEn.audio.libraryError);
  assert.ok(view.container.querySelector("[data-audio-text]"));
});

test("refresh reloads the audio library", async () => {
  const fake = createFakeEditor(baseDocument());
  let calls = 0;
  const loadAudioAssets = async () => {
    calls += 1;
    return calls === 1
      ? [asset("audio-1", "One")]
      : [asset("audio-1", "One"), asset("audio-2", "Two")];
  };
  const view = renderAudioPanel(fake.current, fake.editor, { loadAudioAssets });
  openPanel();
  await flushLibrary();
  assert.equal(calls, 1);
  assert.equal(view.container.querySelectorAll("[data-audio-asset]").length, 1);
  await act(async () => {
    fireEvent.click(view.container.querySelector("[data-audio-library-refresh]") as Element);
  });
  assert.equal(calls, 2);
  assert.equal(view.container.querySelectorAll("[data-audio-asset]").length, 2);
});

test("the model selector swaps the curated voice list and adapts the text limit", () => {
  const fake = createFakeEditor(baseDocument());
  const view = renderAudioPanel(fake.current, fake.editor, {
    generateVoiceover: fakeGenerator().generate,
  });
  openPanel();
  const model = view.container.querySelector("[data-audio-model]") as HTMLSelectElement;
  assert.deepEqual(
    [...model.options].map((option) => option.value),
    ["kokoro", "elevenlabs-v4", "minimax-speech-2.8"],
  );
  assert.equal(model.value, "kokoro");
  const voice = view.container.querySelector("[data-audio-voice]") as HTMLSelectElement;
  assert.equal(voice.value, "af_heart");
  const text = view.container.querySelector("[data-audio-text]") as HTMLTextAreaElement;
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
  // ElevenLabs v4 has no speed control: the UI must not offer one.
  assert.equal(view.container.querySelector("[data-audio-speed]"), null);

  fireEvent.change(model, { target: { value: "minimax-speech-2.8" } });
  assert.equal(voice.value, "Wise_Woman");
  assert.equal(text.maxLength, 10000);
  assert.ok(view.container.querySelector("[data-audio-speed]"));
});
