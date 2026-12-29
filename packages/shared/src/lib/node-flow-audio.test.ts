import { assert, test } from "vitest";
import { createNodeFlowDocument, type NodeFlowNode } from "../schemas/node-flow";
import type { NodeFlowAudioDraft } from "../schemas/node-flow-audio";
import { flowRegenerationBaselines } from "./flow-runs";
import { resolveNodeFlowAudioRequest } from "./node-flow-audio";
import { planNodeFlowGroupExecution } from "./node-flow-group-execution";
import { quoteAudioClipMicroUsd, quoteTtsMicroUsd } from "./tts-pricing";

const voice = {
  mode: "voice",
  model: "minimax-speech-2.8",
  voiceId: "Calm_Woman",
  speed: 1,
} as const;
const music = { mode: "music", durationSeconds: 20, instrumental: true } as const;
const node = (id: string, prompt: string, audio?: NodeFlowAudioDraft): NodeFlowNode => ({
  id,
  type: "audio",
  position: { x: 0, y: 0 },
  title: id,
  media: null,
  draft: { prompt, count: 1, ...(audio && { audio }) },
  origin: null,
});
const line = "牛奶慢慢倒进去，花就开了。";

test("voice and music use the published prices", () => {
  const document = {
    ...createNodeFlowDocument(),
    nodes: [node("v", line, voice), node("m", "warm piano", music)],
  };
  const [first, second] = document.nodes.map((item) => resolveNodeFlowAudioRequest(document, item));
  assert.equal(
    first.microUsd,
    quoteTtsMicroUsd({ modelId: voice.model, textLength: line.length }).microUsd,
  );
  assert.equal(second.microUsd, quoteAudioClipMicroUsd("music", 20).microUsd);
  assert.equal("requestKey" in second.input, false);
});

test("connected text is the script when the node has none", () => {
  const text = { ...node("t", ""), type: "text" as const, text: line };
  const target = node("v", "", voice);
  const document = {
    ...createNodeFlowDocument(),
    nodes: [text, target],
    edges: [{ id: "e", source: "t", target: "v" }],
  };
  assert.equal(resolveNodeFlowAudioRequest(document, target).input.text, line);
});

test("a voice from another model or an empty script is rejected", () => {
  const document = createNodeFlowDocument();
  assert.throws(() =>
    resolveNodeFlowAudioRequest(document, node("v", line, { ...voice, voiceId: "af_heart" })),
  );
  assert.throws(
    () => resolveNodeFlowAudioRequest(document, node("v", " ", voice)),
    /missingPrompt/,
  );
});

test("audio runs only when the request asks for it, and a new take needs a baseline", () => {
  const document = { ...createNodeFlowDocument(), nodes: [node("v", line, voice)] };
  const target = { id: "film", title: "", nodeIds: ["v"] };
  assert.equal(planNodeFlowGroupExecution(document, target)?.canRun, false);
  assert.equal(planNodeFlowGroupExecution(document, { ...target, audio: true })?.canRun, true);
  document.nodes[0].media = { id: "take-1", url: "https://cdn.test/a.mp3" };
  assert.equal(planNodeFlowGroupExecution(document, { ...target, audio: true })?.canRun, false);
  const regenerate = flowRegenerationBaselines(document, ["v"]);
  assert.deepEqual(regenerate, { v: "take-1" });
  assert.equal(
    planNodeFlowGroupExecution(document, { ...target, audio: true, regenerate })?.canRun,
    true,
  );
});
