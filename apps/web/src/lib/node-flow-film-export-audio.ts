import {
  type getNodeFlowTimelineSubtitleCues,
  NODE_FLOW_MUSIC_TRACK_URLS,
  type NodeFlowTimelineAudioPlan,
} from "./node-flow-timeline";

/**
 * Audio side of the client-side film export: decode shot ambience, music and shot voiceovers, mix
 * them and duck the music under real voiceover windows (falling back to narration cue windows).
 */

export const FADE_SECONDS = 0.25;
const TARGET_AUDIO_RMS_DBFS = -21;
const MUSIC_DUCK_RATIO = 0.35;

export interface LoadedShot {
  video: HTMLVideoElement;
  audio: AudioBuffer | null;
  trim: { start: number; end: number; duration: number };
  narration: string;
  voiceover: AudioBuffer | null;
}

export async function loadShotAudio(
  url: string,
  signal?: AbortSignal,
): Promise<AudioBuffer | null> {
  try {
    signal?.throwIfAborted();
    const response = await fetch(url, { mode: "cors", signal });
    if (!response.ok) return null;
    const buffer = await response.arrayBuffer();
    const context = new OfflineAudioContext(2, 48_000, 48_000);
    return await context.decodeAudioData(buffer);
  } catch {
    signal?.throwIfAborted();
    return null;
  }
}

const musicTrackCache = new Map<string, AudioBuffer>();

async function loadMusicTrack(
  track: Exclude<NodeFlowTimelineAudioPlan["musicTrack"], "none">,
  signal?: AbortSignal,
): Promise<AudioBuffer> {
  const cached = musicTrackCache.get(track);
  if (cached) return cached;
  const path = NODE_FLOW_MUSIC_TRACK_URLS[track];
  const response = await fetch(new URL(path, window.location.origin).toString(), { signal });
  if (!response.ok) throw new Error(`could not load the selected music track (${path})`);
  const buffer = await response.arrayBuffer();
  const context = new OfflineAudioContext(2, 48_000, 48_000);
  const decoded = await context.decodeAudioData(buffer);
  musicTrackCache.set(track, decoded);
  return decoded;
}

async function loadNodeFlowCustomAudio(url: string, signal?: AbortSignal): Promise<AudioBuffer> {
  const decoded = await loadShotAudio(url, signal);
  if (!decoded) throw new Error("could not load the uploaded audio track");
  return decoded;
}

export async function loadVoiceover(
  url: string | null,
  signal?: AbortSignal,
): Promise<AudioBuffer | null> {
  if (!url) return null;
  const decoded = await loadShotAudio(url, signal);
  if (!decoded) throw new Error("could not load a shot voiceover audio file");
  return decoded;
}

/** Gain a music bus should use while narration/subtitles are active (no floor: mute must stay mute). */
export function getNodeFlowMusicDuckLevel(musicVolume: number): number {
  return Math.max(0, Math.min(1, musicVolume)) * MUSIC_DUCK_RATIO;
}

/** Decode and mix shot ambience, built-in music and narration ducking into one 48kHz buffer. */
export async function mixNodeFlowFilmAudio(
  shots: LoadedShot[],
  totalSeconds: number,
  transition: "cut" | "fade",
  audio: NodeFlowTimelineAudioPlan,
  cues: ReturnType<typeof getNodeFlowTimelineSubtitleCues>,
  signal?: AbortSignal,
): Promise<AudioBuffer> {
  const sampleRate = 48_000;
  const context = new OfflineAudioContext(2, Math.ceil(totalSeconds * sampleRate), sampleRate);
  let offset = 0;
  for (const shot of shots) {
    if (shot.audio) {
      const source = context.createBufferSource();
      source.buffer = shot.audio;
      const gain = context.createGain();
      gain.gain.value = audio.shotAudioVolume;
      source.connect(gain);
      gain.connect(context.destination);
      if (transition === "fade") {
        const startAt = offset;
        const endAt = offset + shot.trim.duration;
        gain.gain.setValueAtTime(0, startAt);
        gain.gain.linearRampToValueAtTime(audio.shotAudioVolume, startAt + FADE_SECONDS);
        gain.gain.setValueAtTime(
          audio.shotAudioVolume,
          Math.max(startAt + FADE_SECONDS, endAt - FADE_SECONDS),
        );
        gain.gain.linearRampToValueAtTime(0, endAt);
      }
      source.start(offset, shot.trim.start, shot.trim.duration);
    }
    offset += shot.trim.duration;
  }

  const musicBuffer = audio.musicUrl
    ? await loadNodeFlowCustomAudio(audio.musicUrl, signal)
    : audio.musicTrack !== "none"
      ? await loadMusicTrack(audio.musicTrack, signal)
      : null;
  const voiceWindows: Array<{ start: number; end: number }> = [];
  let voiceOffset = 0;
  for (const shot of shots) {
    if (shot.voiceover) {
      const voiceDuration = Math.min(
        shot.voiceover.duration,
        Math.max(0, shot.trim.duration - 0.2),
      );
      if (voiceDuration > 0.05) {
        voiceWindows.push({ start: voiceOffset + 0.2, end: voiceOffset + 0.2 + voiceDuration });
      }
    }
    voiceOffset += shot.trim.duration;
  }
  if (musicBuffer) {
    const musicGain = context.createGain();
    musicGain.connect(context.destination);
    musicGain.gain.setValueAtTime(audio.musicVolume, 0);
    const duckWindows =
      audio.duckMusic && voiceWindows.length > 0
        ? voiceWindows
        : audio.duckMusic
          ? cues.map((cue) => ({ start: cue.startSeconds, end: cue.endSeconds }))
          : [];
    if (duckWindows.length > 0) {
      const duckLevel = getNodeFlowMusicDuckLevel(audio.musicVolume);
      let cursor = 0;
      for (const windowRange of duckWindows) {
        const windowStart = Math.max(cursor, Math.min(windowRange.start, totalSeconds));
        const duckStart = Math.max(cursor + 0.01, windowStart - 0.05);
        const duckSettled = Math.min(totalSeconds, windowStart + 0.08);
        const windowEnd = Math.min(totalSeconds, Math.max(windowRange.end, windowStart + 0.1));
        musicGain.gain.setValueAtTime(audio.musicVolume, duckStart);
        musicGain.gain.linearRampToValueAtTime(duckLevel, duckSettled);
        musicGain.gain.setValueAtTime(duckLevel, windowEnd);
        musicGain.gain.linearRampToValueAtTime(
          audio.musicVolume,
          Math.min(totalSeconds, windowEnd + 0.25),
        );
        cursor = Math.min(totalSeconds, windowEnd + 0.25);
        if (cursor >= totalSeconds) break;
      }
      musicGain.gain.setValueAtTime(audio.musicVolume, totalSeconds);
    }
    let musicCursor = 0;
    while (musicCursor < totalSeconds) {
      const source = context.createBufferSource();
      source.buffer = musicBuffer;
      source.connect(musicGain);
      source.start(musicCursor);
      musicCursor += musicBuffer.duration;
    }
  }
  let shotOffset = 0;
  for (const shot of shots) {
    if (shot.voiceover) {
      const voiceDuration = Math.min(
        shot.voiceover.duration,
        Math.max(0, shot.trim.duration - 0.2),
      );
      if (voiceDuration > 0.05) {
        const source = context.createBufferSource();
        source.buffer = shot.voiceover;
        source.connect(context.destination);
        source.start(shotOffset + 0.2, 0, voiceDuration);
      }
    }
    shotOffset += shot.trim.duration;
  }

  signal?.throwIfAborted();
  const mixed = await context.startRendering();
  signal?.throwIfAborted();
  // Approximate delivery normalization: stable RMS plus a soft limiter (not EBU R128 measured).
  let sumSquares = 0;
  let count = 0;
  for (let channel = 0; channel < mixed.numberOfChannels; channel += 1) {
    const data = mixed.getChannelData(channel);
    for (let index = 0; index < data.length; index += 1) sumSquares += data[index]! * data[index]!;
    count += data.length;
  }
  const rms = Math.sqrt(sumSquares / Math.max(1, count));
  if (rms > 0.00001) {
    const target = 10 ** (TARGET_AUDIO_RMS_DBFS / 20);
    const gain = Math.min(8, target / rms);
    for (let channel = 0; channel < mixed.numberOfChannels; channel += 1) {
      const data = mixed.getChannelData(channel);
      for (let index = 0; index < data.length; index += 1) {
        data[index] = Math.max(-0.95, Math.min(0.95, data[index]! * gain));
      }
    }
  }
  return mixed;
}
