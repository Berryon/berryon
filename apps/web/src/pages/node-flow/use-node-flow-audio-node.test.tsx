import assert from "node:assert/strict";
import test, { after, afterEach } from "node:test";
import { createNodeFlowDocument, type NodeFlowDocument } from "@repo/shared";
import { installDomTestGlobals } from "@/lib/dom-test-setup";

const dom = installDomTestGlobals();
const React = await import("react");
const { act, cleanup, renderHook } = await import("@testing-library/react");
const { I18nextProvider } = await import("react-i18next");
const i18next = await import("i18next");
const { nodeFlow: nodeFlowEn } = await import("@/locales/en/node-flow");
const { createNodeFlowNode } = await import("@/lib/node-flow");
const { useNodeFlowAudioNode } = await import("./use-node-flow-audio-node");

const i18n = i18next.createInstance();
await i18n.init({
  lng: "en",
  fallbackLng: "en",
  defaultNS: "nodeFlow",
  resources: { en: { nodeFlow: nodeFlowEn } },
});

const realFetch = globalThis.fetch;

interface CapturedRequest {
  body: { model: string; text: string; voiceId: string; speed: number; requestKey?: string };
}

/** Serve a TTS generate response; `failures` leading calls reject like a dropped network. */
function stubTts(failures: number) {
  const calls: CapturedRequest[] = [];
  let remainingFailures = failures;
  globalThis.fetch = (async (_input: RequestInfo | URL, init?: RequestInit) => {
    calls.push({ body: JSON.parse(String(init?.body)) });
    if (remainingFailures > 0) {
      remainingFailures -= 1;
      throw new Error("network down");
    }
    return new Response(
      JSON.stringify({
        success: true,
        data: {
          assetId: "asset-tts-1",
          url: "https://media.berryon.art/tts.wav",
          title: "tts.wav",
          mimeType: "audio/wav",
          durationSeconds: 2,
        },
      }),
      { status: 200, headers: { "content-type": "application/json" } },
    );
  }) as typeof fetch;
  return calls;
}

function audioDocument(): NodeFlowDocument {
  const document = createNodeFlowDocument();
  document.nodes.push(
    createNodeFlowNode("audio", { x: 0, y: 0 }, { id: "audio-1", title: "Narration", prompt: "" }),
  );
  return document;
}

function renderAudioNodeHook(document: NodeFlowDocument) {
  const updates: Array<{ nodeId: string; patch: unknown }> = [];
  const editor = {
    updateNode: (nodeId: string, patch: unknown) => {
      updates.push({ nodeId, patch });
      return true;
    },
    addNode: () => null,
    remove: () => {},
  };
  const wrapper = ({ children }: { children: React.ReactNode }) =>
    React.createElement(I18nextProvider, { i18n }, children);
  const hook = renderHook(() => useNodeFlowAudioNode(document, editor as never, () => {}), {
    wrapper,
  });
  return { hook, updates, editor };
}

afterEach(() => {
  globalThis.fetch = realFetch;
  cleanup();
});
after(() => dom.restore());

test("generateTts clamps the speed to the shared contract and reuses the request key on retry", async () => {
  const calls = stubTts(1);
  const { hook, updates } = renderAudioNodeHook(audioDocument());

  // First attempt: the transport fails, so the generated payload never reaches the server.
  await act(async () => {
    await hook.result.current.generateTts("audio-1", {
      model: "kokoro",
      text: "Hello",
      voiceId: "af_heart",
      speed: 2,
      withSubtitles: false,
    });
  });
  assert.equal(calls.length, 1);
  assert.equal(calls[0]?.body.speed, 1.5);
  assert.match(calls[0]?.body.requestKey ?? "", /^[0-9a-f-]{36}$/i);
  const firstKey = calls[0]?.body.requestKey;

  // Retry of the unchanged payload reuses the idempotency key.
  await act(async () => {
    await hook.result.current.generateTts("audio-1", {
      model: "kokoro",
      text: "Hello",
      voiceId: "af_heart",
      speed: 2,
      withSubtitles: false,
    });
  });
  assert.equal(calls.length, 2);
  assert.equal(calls[1]?.body.speed, 1.5);
  assert.equal(calls[1]?.body.requestKey, firstKey);
  assert.equal(updates.length, 1);
  const firstUpdate = updates[0];
  assert.ok(firstUpdate);
  assert.equal(
    (firstUpdate.patch as { media?: { url?: string } }).media?.url,
    "https://media.berryon.art/tts.wav",
  );

  // A generate action after a successful response starts a new logical attempt.
  await act(async () => {
    await hook.result.current.generateTts("audio-1", {
      model: "kokoro",
      text: "Hello",
      voiceId: "af_heart",
      speed: 2,
      withSubtitles: false,
    });
  });
  assert.equal(calls.length, 3);
  assert.equal(calls[2]?.body.requestKey?.startsWith(firstKey ?? ""), false);
  assert.notEqual(calls[2]?.body.requestKey, firstKey);
});

test("generateTts starts a new attempt when the payload changes", async () => {
  const calls = stubTts(2);
  const { hook } = renderAudioNodeHook(audioDocument());
  const input = {
    model: "kokoro",
    text: "Hello",
    voiceId: "af_heart",
    speed: 1,
    withSubtitles: false,
  };
  await act(async () => {
    await hook.result.current.generateTts("audio-1", input);
  });
  await act(async () => {
    await hook.result.current.generateTts("audio-1", input);
  });
  assert.equal(calls[0]?.body.requestKey, calls[1]?.body.requestKey);
  await act(async () => {
    await hook.result.current.generateTts("audio-1", { ...input, text: "Hello again" });
  });
  assert.notEqual(calls[2]?.body.requestKey, calls[0]?.body.requestKey);
});
