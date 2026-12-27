import assert from "node:assert/strict";
import test, { after, afterEach, mock } from "node:test";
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
const { toast } = await import("sonner");
const { useRechargeStore } = await import("@/stores/use-recharge-store");

const i18n = i18next.createInstance();
await i18n.init({
  lng: "en",
  fallbackLng: "en",
  defaultNS: "nodeFlow",
  resources: { en: { nodeFlow: nodeFlowEn } },
});

const realFetch = globalThis.fetch;

interface CapturedRequest {
  owner: string | null;
  body: { model: string; text: string; voiceId: string; speed: number; requestKey?: string };
}

/** Serve a TTS generate response; `failures` leading calls reject like a dropped network. */
function stubTts(failures: number) {
  const calls: CapturedRequest[] = [];
  let remainingFailures = failures;
  globalThis.fetch = (async (_input: RequestInfo | URL, init?: RequestInit) => {
    calls.push({
      body: JSON.parse(String(init?.body)),
      owner: new Headers(init?.headers).get("X-Expected-User-Id"),
    });
    if (remainingFailures > 0) {
      remainingFailures -= 1;
      throw new Error("network down");
    }
    return new Response(
      JSON.stringify({
        success: true,
        data: {
          assetId: "asset-tts-1",
          url: "https://media.berryon.ai/tts.wav",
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

function renderAudioNodeHook(document: NodeFlowDocument, ownerId = "owner-a") {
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
  const hook = renderHook(
    () => useNodeFlowAudioNode(document, editor as never, () => {}, ownerId),
    {
      wrapper,
    },
  );
  return { hook, updates, editor };
}

afterEach(() => {
  globalThis.fetch = realFetch;
  mock.restoreAll();
  useRechargeStore.getState().close();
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
  assert.deepEqual(
    calls.map(({ owner }) => owner),
    ["owner-a", "owner-a"],
  );
  assert.equal(calls[1]?.body.requestKey, firstKey);
  assert.equal(updates.length, 1);
  const firstUpdate = updates[0];
  assert.ok(firstUpdate);
  assert.equal(
    (firstUpdate.patch as { media?: { url?: string } }).media?.url,
    "https://media.berryon.ai/tts.wav",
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
    model: "kokoro" as const,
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

/** Serve one API failure envelope with the given status. */
function stubTtsFailure(status: number, code: string, details?: Record<string, unknown>) {
  const calls: CapturedRequest[] = [];
  globalThis.fetch = (async (_input: RequestInfo | URL, init?: RequestInit) => {
    calls.push({
      body: JSON.parse(String(init?.body)),
      owner: new Headers(init?.headers).get("X-Expected-User-Id"),
    });
    return new Response(
      JSON.stringify({ success: false, error: { message: "server text", code, details } }),
      { status, headers: { "content-type": "application/json" } },
    );
  }) as typeof fetch;
  return calls;
}

const TTS_INPUT = {
  model: "kokoro" as const,
  text: "Hello",
  voiceId: "af_heart",
  speed: 1,
  withSubtitles: false,
};

test("an unconfirmed audio node owner cannot start a paid request", async () => {
  const calls = stubTts(0);
  const { hook, updates } = renderAudioNodeHook(audioDocument(), "");
  await act(async () => {
    await hook.result.current.generateTts("audio-1", TTS_INPUT);
  });
  assert.deepEqual(calls, []);
  assert.deepEqual(updates, []);
});

test("a 429 shows the localized retry-after wait and keeps the key for the retry", async () => {
  const calls = stubTtsFailure(429, "RATE_LIMITED", { retryAfterSeconds: 12.2, window: "minute" });
  const errors: string[] = [];
  mock.method(toast, "error", (message: string) => {
    errors.push(message);
    return "id";
  });
  const { hook, updates } = renderAudioNodeHook(audioDocument());
  await act(async () => {
    await hook.result.current.generateTts("audio-1", TTS_INPUT);
  });
  await act(async () => {
    await hook.result.current.generateTts("audio-1", TTS_INPUT);
  });
  assert.deepEqual(errors, [
    "Too many audio requests. Try again in 13s.",
    "Too many audio requests. Try again in 13s.",
  ]);
  assert.equal(updates.length, 0);
  assert.equal(calls[0]?.body.requestKey, calls[1]?.body.requestKey);
  assert.equal(useRechargeStore.getState().isOpen, false);
});

test("a 429 without retryAfterSeconds falls back to the generic wait copy", async () => {
  stubTtsFailure(429, "RATE_LIMITED");
  const errors: string[] = [];
  mock.method(toast, "error", (message: string) => {
    errors.push(message);
    return "id";
  });
  const { hook } = renderAudioNodeHook(audioDocument());
  await act(async () => {
    await hook.result.current.generateTts("audio-1", TTS_INPUT);
  });
  assert.deepEqual(errors, ["Too many audio requests. Try again shortly."]);
});

test("a 402 insufficient balance opens the top-up dialog with localized copy", async () => {
  stubTtsFailure(402, "INSUFFICIENT_BALANCE", { requiredMicroUsd: 5, balanceMicroUsd: 1 });
  const errors: string[] = [];
  mock.method(toast, "error", (message: string) => {
    errors.push(message);
    return "id";
  });
  const { hook, updates } = renderAudioNodeHook(audioDocument());
  await act(async () => {
    await hook.result.current.generateTts("audio-1", TTS_INPUT);
  });
  assert.deepEqual(errors, ["Not enough balance for this audio. Top up and try again."]);
  assert.equal(updates.length, 0);
  assert.equal(useRechargeStore.getState().isOpen, true);
});

test("other failures keep the generic audio failure copy", async () => {
  stubTtsFailure(500, "INTERNAL_ERROR");
  const errors: string[] = [];
  mock.method(toast, "error", (message: string) => {
    errors.push(message);
    return "id";
  });
  const { hook } = renderAudioNodeHook(audioDocument());
  await act(async () => {
    await hook.result.current.generateTts("audio-1", TTS_INPUT);
  });
  assert.deepEqual(errors, ["Audio generation failed."]);
  assert.equal(useRechargeStore.getState().isOpen, false);
});

test("terminal retry-limit and deleted-asset failures rotate requestKey so the next click recovers", async () => {
  for (const [status, code] of [
    [429, "TTS_ATTEMPTS_EXHAUSTED"],
    [409, "TTS_ASSET_MISSING"],
  ] as const) {
    const calls = stubTtsFailure(status, code);
    const errors: string[] = [];
    mock.method(toast, "error", (message: string) => {
      errors.push(message);
      return "id";
    });
    const { hook } = renderAudioNodeHook(audioDocument());
    await act(async () => {
      await hook.result.current.generateTts("audio-1", TTS_INPUT);
    });
    await act(async () => {
      await hook.result.current.generateTts("audio-1", TTS_INPUT);
    });
    assert.deepEqual(errors, ["Audio generation failed.", "Audio generation failed."]);
    assert.notEqual(calls[0]?.body.requestKey, calls[1]?.body.requestKey);
    mock.restoreAll();
  }
});

test("a timed clip retries the same key and writes its playable asset to the node", async () => {
  const calls = stubTts(1);
  const { hook, updates } = renderAudioNodeHook(audioDocument());
  const input = {
    model: "effect",
    text: "Rain",
    durationSeconds: 2,
    approvedMicroUsd: 4800,
  } as const;
  for (let i = 0; i < 2; i++)
    await act(async () => {
      await hook.result.current.generateTts("audio-1", input);
    });
  assert.equal(calls.length, 2);
  assert.deepEqual(calls[0].body, { ...input, requestKey: calls[1].body.requestKey });
  assert.equal(updates.length, 1);
  assert.deepEqual(updates[0].patch, {
    media: { id: "asset-tts-1", url: "https://media.berryon.ai/tts.wav", duration: 2 },
    title: "tts.wav",
  });
});
