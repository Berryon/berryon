const DECODE_RATE = 8_000;
const PEAKS_PER_SECOND = 40;
const MAX_PEAKS = 24_000;
const SAMPLES_PER_TURN = 400_000;

export interface AudioPeaks {
  seconds: number;
  values: Float32Array;
}

const ready = new Map<string, AudioPeaks>();
const pending = new Map<string, Promise<AudioPeaks | null>>();
let queue: Promise<unknown> = Promise.resolve();

export async function measureAudioPeaks(
  samples: Float32Array,
  seconds: number,
  pause: () => Promise<unknown> = () => new Promise((resolve) => setTimeout(resolve)),
): Promise<AudioPeaks> {
  const count = Math.max(1, Math.min(MAX_PEAKS, Math.ceil(seconds * PEAKS_PER_SECOND)));
  const values = new Float32Array(count);
  let loudest = 0;
  let work = 0;
  for (let index = 0; index < count; index++) {
    const from = Math.floor((index * samples.length) / count);
    const to = Math.floor(((index + 1) * samples.length) / count);
    let sum = 0;
    for (let i = from; i < to; i++) sum += samples[i]! * samples[i]!;
    const value = to > from ? Math.sqrt(sum / (to - from)) : 0;
    values[index] = value;
    loudest = Math.max(loudest, value);
    work += to - from;
    if (work < SAMPLES_PER_TURN) continue;
    work = 0;
    await pause();
  }
  if (loudest > 0) for (let i = 0; i < count; i++) values[i]! /= loudest;
  return { seconds, values };
}

async function decode(url: string): Promise<AudioPeaks | null> {
  if (typeof OfflineAudioContext === "undefined") return null;
  try {
    const response = await fetch(url, { mode: "cors" });
    if (!response.ok) return null;
    const context = new OfflineAudioContext(1, 1, DECODE_RATE);
    const sound = await context.decodeAudioData(await response.arrayBuffer());
    return await measureAudioPeaks(sound.getChannelData(0), sound.duration);
  } catch {
    return null;
  }
}

export function readAudioPeaks(url: string) {
  return ready.get(url);
}

export function loadAudioPeaks(url: string): Promise<AudioPeaks | null> {
  const known = ready.get(url);
  if (known) return Promise.resolve(known);
  const active = pending.get(url);
  if (active) return active;
  const task = queue.then(async () => {
    const peaks = await decode(url);
    pending.delete(url);
    if (peaks) ready.set(url, peaks);
    return peaks;
  });
  pending.set(url, task);
  queue = task;
  return task;
}

export function waveformBars(
  peaks: AudioPeaks | undefined,
  { bars, seconds, level }: { bars: number; seconds: number; level?: (time: number) => number },
): number[] {
  return Array.from({ length: bars }, (_, bar) => {
    if (!peaks || !(peaks.seconds > 0)) return 0;
    const { values } = peaks;
    const from = ((bar * seconds) / bars) % peaks.seconds;
    const start = Math.floor((from / peaks.seconds) * values.length);
    const size = Math.max(1, Math.round((seconds / bars / peaks.seconds) * values.length));
    let loudest = 0;
    for (let i = start; i < Math.min(values.length, start + size); i++)
      loudest = Math.max(loudest, values[i]!);
    return loudest * (level?.(((bar + 0.5) * seconds) / bars) ?? 1);
  });
}
