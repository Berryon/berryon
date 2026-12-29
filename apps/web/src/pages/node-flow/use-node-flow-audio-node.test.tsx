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
const { audioClipStorage } = await import("@/lib/node-flow-tts");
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

function renderAudioNodeHook(
  document: NodeFlowDocument,
  ownerId = "owner-a",
  projectId = "project-1",
  save = async () => true,
) {
  const updates: Array<{ nodeId: string; patch: unknown }> = [];
  const editor = {
    setAudioPending: () => {},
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
    (props: { document: NodeFlowDocument; ownerId: string }) =>
      useNodeFlowAudioNode(
        props.document,
        editor as never,
        () => {},
        props.ownerId,
        projectId,
        save,
      ),
    {
      wrapper,
      initialProps: { document, ownerId },
    },
  );
  return { hook, updates, editor };
}

afterEach(() => {
  dom.window.localStorage.clear();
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

  const recorded = audioDocument();
  recorded.nodes[0].media = { id: "asset-tts-1", url: "https://media.berryon.ai/tts.wav" };
  hook.rerender({ document: recorded, ownerId: "owner-a" });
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

test("the same take keeps its request key after a reload and in another tab", async () => {
  const calls = stubTts(1);
  const input = {
    model: "kokoro" as const,
    text: "Hello",
    voiceId: "af_heart",
    speed: 1,
    withSubtitles: false,
  };
  for (let open = 0; open < 2; open += 1) {
    const { hook } = renderAudioNodeHook(audioDocument());
    await act(async () => {
      await hook.result.current.generateTts("audio-1", { ...input, approvedMicroUsd: open });
    });
    hook.unmount();
  }
  assert.equal(calls.length, 2);
  assert.equal(calls[0]?.body.requestKey, calls[1]?.body.requestKey);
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

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

const music = {
  model: "music",
  text: "Warm piano",
  durationSeconds: 30,
  instrumental: true,
  approvedMicroUsd: 76000,
} as const;
const store = audioClipStorage("owner-a", "project-1");
function savedMusic() {
  return {
    ownerId: "owner-a",
    projectId: "project-1",
    nodeId: "audio-1",
    request: { ...music, requestKey: crypto.randomUUID() },
    createdAt: Date.now(),
    mediaUrl: null,
  };
}
const flush = () =>
  act(async () => {
    await Promise.resolve();
  });

test("a failed request is durable before POST, reopens with the original cap and saves exactly once", async () => {
  const calls = stubTts(1);
  const send = globalThis.fetch;
  let before: unknown;
  globalThis.fetch = async (...args) => {
    before = store.get("audio-1");
    return send(...args);
  };
  const first = renderAudioNodeHook(audioDocument());
  await act(async () => first.hook.result.current.generateTts("audio-1", music));
  const saved = store.get("audio-1");
  assert.ok(saved);
  assert.deepEqual(before, saved);
  assert.deepEqual(saved.request, calls[0].body);
  assert.ok(saved.createdAt > 0);
  first.hook.unmount();
  const gate = deferred<boolean>();
  const second = renderAudioNodeHook(audioDocument(), "owner-a", "project-1", () => gate.promise);
  await flush();
  assert.deepEqual(calls[0], calls[1]);
  assert.ok(second.hook.result.current.generating.has("audio-1"));
  assert.equal(second.updates.length, 1);
  assert.deepEqual(store.get("audio-1"), saved);
  await act(async () => gate.resolve(true));
  assert.equal(second.hook.result.current.generating.size, 0);
  assert.equal(store.get("audio-1"), null);
  second.hook.unmount();
  renderAudioNodeHook(audioDocument());
  await flush();
  assert.equal(calls.length, 2);
});

test("a terminal submission message clears the saved attempt and Generate rotates the key", async () => {
  const saved = savedMusic();
  store.save(saved);
  const calls = stubTtsFailure(502, "AUDIO_SUBMIT_UNKNOWN");
  const errors: string[] = [];
  mock.method(toast, "error", (message: string) => {
    errors.push(message);
    return "id";
  });
  const { hook } = renderAudioNodeHook(audioDocument());
  await flush();
  assert.equal(store.get("audio-1"), null);
  assert.match(errors[0], /start a new request/);
  await act(async () => hook.result.current.generateTts("audio-1", music));
  assert.notEqual(calls[1].body.requestKey, saved.request.requestKey);
  assert.equal(store.get("audio-1"), null);
});

test("a switch cancels pending work and never exposes another owner's attempt or result", async () => {
  const saved = savedMusic();
  store.save(saved);
  const gate = deferred<void>();
  const calls = stubTts(0);
  const send = globalThis.fetch;
  globalThis.fetch = async (...args) => {
    const result = await send(...args);
    await gate.promise;
    return result;
  };
  const doc = audioDocument();
  const { hook, updates } = renderAudioNodeHook(doc);
  await flush();
  assert.ok(hook.result.current.generating.has("audio-1"));
  hook.rerender({ document: doc, ownerId: "owner-b" });
  await act(async () => gate.resolve());
  assert.equal(calls.length, 1);
  assert.equal(updates.length, 0);
  assert.equal(hook.result.current.generating.size, 0);
  assert.deepEqual(store.get("audio-1"), saved);
  renderAudioNodeHook(doc, "owner-a", "project-2");
  await flush();
  assert.equal(calls.length, 1);
  hook.rerender({ document: doc, ownerId: "owner-a" });
  await flush();
  assert.equal(updates.length, 1);
  assert.deepEqual(calls[1], calls[0]);
  assert.equal(store.get("audio-1"), null);
});

test("a removed node is pruned on load and late completion cannot resurrect it", async () => {
  const calls = stubTts(0);
  store.save(savedMusic());
  const missing = renderAudioNodeHook(createNodeFlowDocument());
  await flush();
  assert.equal(store.get("audio-1"), null);
  assert.equal(calls.length, 0);
  missing.hook.unmount();
  store.save(savedMusic());
  const send = globalThis.fetch;
  const gate = deferred<void>();
  globalThis.fetch = async (...args) => {
    const result = await send(...args);
    await gate.promise;
    return result;
  };
  const { hook, updates } = renderAudioNodeHook(audioDocument());
  await flush();
  hook.rerender({ document: createNodeFlowDocument(), ownerId: "owner-a" });
  assert.equal(store.get("audio-1"), null);
  await act(async () => gate.resolve());
  hook.rerender({ document: audioDocument(), ownerId: "owner-a" });
  await flush();
  assert.equal(updates.length, 0);
  assert.equal(calls.length, 1);
});

test("invalid records are ignored and a stale tab cannot erase a replacement key", async () => {
  const first = savedMusic();
  store.save(first);
  const key = dom.window.localStorage.key(0)!;
  const calls = stubTts(0);
  for (const value of [
    "bad json",
    JSON.stringify({ ...first, ownerId: "other" }),
    JSON.stringify({ ...first, request: { ...first.request, approvedMicroUsd: -1 } }),
  ]) {
    dom.window.localStorage.setItem(key, value);
    const { hook } = renderAudioNodeHook(audioDocument());
    await flush();
    hook.unmount();
  }
  assert.equal(calls.length, 0);
  const replacement = savedMusic();
  store.save(replacement);
  store.remove(first);
  assert.deepEqual(store.get(first.nodeId), replacement);
});

test("two tabs recover one request key and a saved completion prevents a late second write", async () => {
  const saved = savedMusic();
  store.save(saved);
  const calls = stubTts(0);
  const send = globalThis.fetch;
  const gate = deferred<void>();
  globalThis.fetch = async (...args) => {
    const response = send(...args);
    if (calls.length === 2) await gate.promise;
    return response;
  };
  const notices: string[] = [];
  mock.method(toast, "info", (message: string) => {
    notices.push(message);
    return "id";
  });
  const a = renderAudioNodeHook(audioDocument());
  const b = renderAudioNodeHook(audioDocument());
  await flush();
  assert.deepEqual(
    calls.map((c) => c.body.requestKey),
    [saved.request.requestKey, saved.request.requestKey],
  );
  await act(async () => gate.resolve());
  assert.equal(a.updates.length + b.updates.length, 1);
  assert.match(notices[0], /another tab/);
  assert.equal(store.get("audio-1"), null);
});

test("the ten-minute limit reports pending, retains the key and never shows failure", async () => {
  const saved = savedMusic();
  store.save(saved);
  const notices: string[] = [];
  const errors: string[] = [];
  mock.method(toast, "info", (message: string) => {
    notices.push(message);
    return "id";
  });
  mock.method(toast, "error", (message: string) => {
    errors.push(message);
    return "id";
  });
  let count = 0;
  globalThis.fetch = async () => {
    count++;
    return Response.json({ success: true, data: { pending: true } }, { status: 202 });
  };
  const original = globalThis.setTimeout;
  mock.method(globalThis, "setTimeout", (callback: () => void, ms: number, ...args: unknown[]) => {
    if (ms === 4000) {
      queueMicrotask(callback);
      return 0;
    }
    return original(callback, ms, ...args);
  });
  renderAudioNodeHook(audioDocument());
  await flush();
  assert.equal(count, 150);
  assert.equal(errors.length, 0);
  assert.match(notices[0], /still being made.*Reopen/);
  assert.deepEqual(store.get("audio-1"), saved);
});

test("an unavailable local queue prevents a paid submission", async () => {
  const calls = stubTts(0);
  mock.method(dom.window.localStorage, "setItem", () => {
    throw new Error("quota exceeded");
  });
  const { hook } = renderAudioNodeHook(audioDocument());
  await act(async () => hook.result.current.generateTts("audio-1", music));
  assert.equal(calls.length, 0);
  assert.equal(store.get("audio-1"), null);
});

test("a failed canvas save keeps the receipt and a previously saved asset needs no second edit", async () => {
  const saved = savedMusic();
  store.save(saved);
  const calls = stubTts(0);
  const first = renderAudioNodeHook(audioDocument(), "owner-a", "project-1", async () => false);
  await flush();
  assert.equal(first.updates.length, 1);
  assert.deepEqual(store.get("audio-1"), saved);
  first.hook.unmount();
  const doc = audioDocument();
  doc.nodes[0].media = { id: "asset-tts-1", url: "https://media.berryon.ai/tts.wav" };
  const second = renderAudioNodeHook(doc);
  await flush();
  assert.equal(second.updates.length, 0);
  assert.deepEqual(calls[0], calls[1]);
  assert.equal(store.get("audio-1"), null);
});
