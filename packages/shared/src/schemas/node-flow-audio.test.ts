import { assert, test } from "vitest";
import {
  DEFAULT_FILM_VOICE,
  isNodeFlowVoiceAvailable,
  nodeFlowAudioDraftSchema,
} from "./node-flow-audio";
import { AUDIO_CLIP_MODELS, TTS_SPEED_MAX } from "./tts";

const voice = { model: "minimax-speech-2.8", voiceId: "Calm_Woman", speed: 1 } as const;

test("a voice belongs to its own model", () => {
  assert.equal(isNodeFlowVoiceAvailable(DEFAULT_FILM_VOICE), true);
  assert.equal(isNodeFlowVoiceAvailable(voice), true);
  assert.equal(isNodeFlowVoiceAvailable({ ...voice, model: "kokoro" }), false);
});

test("settings stay inside what the providers accept", () => {
  const { minSeconds, maxSeconds } = AUDIO_CLIP_MODELS.music;
  const music = (durationSeconds: number) =>
    nodeFlowAudioDraftSchema.safeParse({ mode: "music", durationSeconds, instrumental: true })
      .success;
  assert.deepEqual([minSeconds - 1, minSeconds, maxSeconds, maxSeconds + 1].map(music), [
    false,
    true,
    true,
    false,
  ]);
  const speed = nodeFlowAudioDraftSchema.safeParse({
    ...voice,
    mode: "voice",
    speed: TTS_SPEED_MAX + 0.1,
  });
  assert.equal(speed.success, false);
});
