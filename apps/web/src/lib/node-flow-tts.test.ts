import assert from "node:assert/strict";
import test, { afterEach } from "node:test";
import { TTS_SPEED_MAX, TTS_SPEED_MIN, TTS_TEXT_MAX, ttsGenerateSchema } from "@repo/shared";
import {
  defaultNodeFlowTtsVoiceId,
  generateNodeFlowVoiceover,
  listNodeFlowTtsModels,
  listNodeFlowTtsVoices,
  nextNodeFlowTtsAttempt,
  nodeFlowTtsAttemptSignature,
  nodeFlowTtsSupportsSpeed,
  nodeFlowTtsTextLimit,
  TTS_TEXT_LIMIT,
} from "./node-flow-tts";

const TTS_ASSET = {
  assetId: "asset-tts-1",
  url: "https://img.berryon.art/tts.wav",
  title: "tts-af_heart.wav",
  mimeType: "audio/wav",
  durationSeconds: 2.5,
};

const realFetch = globalThis.fetch;

/** Capture the JSON body the typed client sends for POST /api/tts/generate. */
function stubTtsGenerate(captured: Array<Record<string, unknown>>) {
  globalThis.fetch = (async (_input: RequestInfo | URL, init?: RequestInit) => {
    captured.push(JSON.parse(String(init?.body)));
    return new Response(JSON.stringify({ success: true, data: TTS_ASSET }), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  }) as typeof fetch;
}

afterEach(() => {
  globalThis.fetch = realFetch;
});

test("the text limit re-exports the shared contract constant", () => {
  assert.equal(TTS_TEXT_LIMIT, TTS_TEXT_MAX);
  assert.equal(ttsGenerateSchema.safeParse({ text: "x".repeat(TTS_TEXT_MAX) }).success, true);
  assert.equal(ttsGenerateSchema.safeParse({ text: "x".repeat(TTS_TEXT_MAX + 1) }).success, false);
});

test("the shared speed contract accepts the bounds the UI offers and rejects beyond them", () => {
  assert.equal(ttsGenerateSchema.safeParse({ text: "Hi", speed: TTS_SPEED_MIN }).success, true);
  assert.equal(ttsGenerateSchema.safeParse({ text: "Hi", speed: TTS_SPEED_MAX }).success, true);
  assert.equal(ttsGenerateSchema.safeParse({ text: "Hi", speed: 1 }).success, true);
  for (const speed of [1.6, 1.8, 2, TTS_SPEED_MAX + 0.1, TTS_SPEED_MIN - 0.1]) {
    assert.equal(
      ttsGenerateSchema.safeParse({ text: "Hi", speed }).success,
      false,
      `speed ${speed}`,
    );
  }
});

test("voiceover generation sends the payload unchanged when no request key is supplied", async () => {
  const captured: Array<Record<string, unknown>> = [];
  stubTtsGenerate(captured);
  const asset = await generateNodeFlowVoiceover({
    model: "kokoro",
    text: "Narration line",
    voiceId: "am_michael",
    speed: TTS_SPEED_MAX,
  });
  assert.deepEqual(asset, TTS_ASSET);
  assert.deepEqual(captured, [
    { model: "kokoro", text: "Narration line", voiceId: "am_michael", speed: TTS_SPEED_MAX },
  ]);
  assert.equal("requestKey" in (captured[0] ?? {}), false);
});

test("voiceover generation forwards the idempotency request key to the API", async () => {
  const captured: Array<Record<string, unknown>> = [];
  stubTtsGenerate(captured);
  await generateNodeFlowVoiceover(
    { model: "kokoro", text: "Narration line", voiceId: "af_heart", speed: 1 },
    "11111111-2222-4333-8444-555555555555",
  );
  assert.deepEqual(captured, [
    {
      model: "kokoro",
      text: "Narration line",
      voiceId: "af_heart",
      speed: 1,
      requestKey: "11111111-2222-4333-8444-555555555555",
    },
  ]);
});

test("a pending attempt keeps its key for an unchanged retry and mints a new key after edits", () => {
  const input = { model: "kokoro" as const, text: "Take one", voiceId: "af_heart", speed: 1 };
  const keys = ["key-a", "key-b", "key-c"];
  let index = 0;
  const createKey = () => keys[index++] ?? `key-${index}`;

  const first = nextNodeFlowTtsAttempt(null, input, createKey);
  assert.deepEqual(first, { signature: nodeFlowTtsAttemptSignature(input), requestKey: "key-a" });

  // A failed retry with the same payload reuses the key so the server can replay its result.
  const retry = nextNodeFlowTtsAttempt(first, input, createKey);
  assert.equal(retry, first);

  // Any edited parameter is a new logical attempt.
  const retriedWithDifferentSpeed = nextNodeFlowTtsAttempt(
    first,
    { ...input, speed: 1.2 },
    createKey,
  );
  assert.equal(retriedWithDifferentSpeed.requestKey, "key-b");
  assert.notEqual(retriedWithDifferentSpeed.signature, first.signature);

  const retriedWithDifferentText = nextNodeFlowTtsAttempt(
    first,
    { ...input, text: "Take two" },
    createKey,
  );
  assert.equal(retriedWithDifferentText.requestKey, "key-c");
});

test("the UI exposes every TTS model with its own curated voices and limits", () => {
  const models = listNodeFlowTtsModels();
  assert.deepEqual(
    models.map((model) => model.id),
    ["kokoro", "elevenlabs-v4", "minimax-speech-2.8"],
  );
  assert.equal(models[0]?.label, "Kokoro");
  assert.equal(defaultNodeFlowTtsVoiceId("kokoro"), "af_heart");
  assert.equal(defaultNodeFlowTtsVoiceId("elevenlabs-v4"), "Rachel");
  assert.equal(defaultNodeFlowTtsVoiceId("minimax-speech-2.8"), "Wise_Woman");

  const kokoro = listNodeFlowTtsVoices();
  assert.equal(kokoro.length, 7);
  assert.ok(kokoro.some((voice) => voice.id === "af_heart"));
  const eleven = listNodeFlowTtsVoices("elevenlabs-v4");
  assert.ok(eleven.some((voice) => voice.id === "Aria"));
  assert.equal(
    eleven.some((voice) => voice.id === "af_heart"),
    false,
  );
  const minimax = listNodeFlowTtsVoices("minimax-speech-2.8");
  assert.ok(minimax.some((voice) => voice.id === "Wise_Woman"));
  assert.equal(
    minimax.some((voice) => voice.id === "Aria"),
    false,
  );

  assert.equal(nodeFlowTtsTextLimit("kokoro"), TTS_TEXT_MAX);
  assert.equal(nodeFlowTtsTextLimit("elevenlabs-v4"), 5000);
  assert.equal(nodeFlowTtsTextLimit("minimax-speech-2.8"), 10000);
  assert.equal(nodeFlowTtsSupportsSpeed("kokoro"), true);
  assert.equal(nodeFlowTtsSupportsSpeed("elevenlabs-v4"), false);
  assert.equal(nodeFlowTtsSupportsSpeed("minimax-speech-2.8"), true);
});

test("the attempt signature changes when the model changes", () => {
  const base = { model: "kokoro" as const, text: "Same line", voiceId: "af_heart", speed: 1 };
  assert.notEqual(
    nodeFlowTtsAttemptSignature(base),
    nodeFlowTtsAttemptSignature({ ...base, model: "elevenlabs-v4", voiceId: "Aria" }),
  );
});
