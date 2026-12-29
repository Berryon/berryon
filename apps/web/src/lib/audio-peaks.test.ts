import assert from "node:assert/strict";
import test from "node:test";
import { loadAudioPeaks, measureAudioPeaks, readAudioPeaks, waveformBars } from "./audio-peaks";

test("long recordings are measured in turns so the page keeps responding", async () => {
  let turns = 0;
  const samples = new Float32Array(2_000_000).fill(0.5);
  const { values } = await measureAudioPeaks(samples, 250, async () => {
    turns++;
  });
  assert.equal(values.length, 10_000);
  assert.ok(turns >= 4, `${turns} turns`);
  assert.equal(values[0], 1);
});

test("bars repeat a short track across the film and follow the level", async () => {
  const samples = Float32Array.from({ length: 8_000 }, (_, i) => (i < 4_000 ? 1 : 0));
  const peaks = await measureAudioPeaks(samples, 1);
  assert.deepEqual(waveformBars(peaks, { bars: 4, seconds: 2 }), [1, 0, 1, 0]);
  const level = (time: number) => (time < 1 ? 1 : 0.35);
  assert.deepEqual(waveformBars(peaks, { bars: 4, seconds: 2, level }), [1, 0, 0.35, 0]);
  assert.deepEqual(waveformBars(undefined, { bars: 3, seconds: 2 }), [0, 0, 0]);
});

test("each url is decoded once, and a failure can be tried again", async () => {
  const saved = { fetch: globalThis.fetch, context: globalThis.OfflineAudioContext };
  const requests: string[] = [];
  let ok = false;
  Object.assign(globalThis, {
    fetch: async (url: string) => {
      requests.push(url);
      return new Response(new ArrayBuffer(1), { status: ok ? 200 : 500 });
    },
    OfflineAudioContext: class {
      async decodeAudioData() {
        return { duration: 1, getChannelData: () => new Float32Array(8_000).fill(1) };
      }
    },
  });
  try {
    assert.equal(await loadAudioPeaks("voice"), null);
    ok = true;
    const [first, second] = await Promise.all([loadAudioPeaks("voice"), loadAudioPeaks("voice")]);
    assert.equal(first, second);
    assert.equal(await loadAudioPeaks("voice"), first);
    assert.equal(readAudioPeaks("voice"), first);
    assert.deepEqual(requests, ["voice", "voice"]);
  } finally {
    Object.assign(globalThis, { fetch: saved.fetch, OfflineAudioContext: saved.context });
  }
});
