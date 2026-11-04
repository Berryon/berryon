import assert from "node:assert/strict";
import test from "node:test";
import { validateNodeFlowAudioFile } from "./node-flow-audio-upload.ts";

function audioFile(patch: Partial<{ name: string; size: number; type: string }> = {}) {
  return { name: "voice.mp3", size: 1024, type: "audio/mpeg", ...patch };
}

test("audio upload validation accepts supported audio types and sizes", () => {
  assert.doesNotThrow(() => validateNodeFlowAudioFile(audioFile()));
  assert.doesNotThrow(() =>
    validateNodeFlowAudioFile(audioFile({ type: "audio/wav", size: 20 * 1024 * 1024 })),
  );
});

test("audio upload validation rejects unsupported types, empty and oversized files", () => {
  assert.throws(
    () => validateNodeFlowAudioFile(audioFile({ type: "image/png" })),
    /unsupported audio type/,
  );
  assert.throws(() => validateNodeFlowAudioFile(audioFile({ size: 0 })), /empty/);
  assert.throws(() => validateNodeFlowAudioFile(audioFile({ size: 31 * 1024 * 1024 })), /30MB/);
});
