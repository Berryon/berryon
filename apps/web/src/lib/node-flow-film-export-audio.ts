import { FILM_VOICE_LEAD_SECONDS } from "@repo/shared";
import {
  getFilmDuckWindows,
  getFilmMusicLevels,
  getFilmMusicUrl,
  getFilmVoiceLength,
  getFilmVoiceWindows,
} from "./node-flow-film-sound";
import type {
  getNodeFlowTimelineSubtitleCues,
  NodeFlowTimelineAudioPlan,
} from "./node-flow-timeline";

/**
 * Audio side of the client-side film export: decode shot ambience, music and shot voiceovers, mix
 * them and duck the music under real voiceover windows (falling back to narration cue windows).
 */

export const FADE_SECONDS = 0.25;
const TARGET_AUDIO_RMS_DBFS = -21;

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

async function loadMusicTrack(path: string, signal?: AbortSignal): Promise<AudioBuffer> {
  const cached = musicTrackCache.get(path);
  if (cached) return cached;
  const response = await fetch(new URL(path, window.location.origin).toString(), { signal });
  if (!response.ok) throw new Error(`could not load the selected music track (${path})`);
  const buffer = await response.arrayBuffer();
  const context = new OfflineAudioContext(2, 48_000, 48_000);
  const decoded = await context.decodeAudioData(buffer);
  musicTrackCache.set(path, decoded);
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

  const musicUrl = getFilmMusicUrl(audio);
  let musicBuffer: AudioBuffer | null = null;
  if (musicUrl)
    musicBuffer = audio.musicUrl
      ? await loadNodeFlowCustomAudio(musicUrl, signal)
      : await loadMusicTrack(musicUrl, signal);
  if (musicBuffer) {
    const musicGain = context.createGain();
    musicGain.connect(context.destination);
    const voices = getFilmVoiceWindows(
      shots.map((shot) => ({
        duration: shot.trim.duration,
        voiceSeconds: shot.voiceover?.duration ?? null,
      })),
    );
    const windows = getFilmDuckWindows(audio.duckMusic, voices, cues);
    const [first, ...levels] = getFilmMusicLevels(windows, audio.musicVolume, totalSeconds);
    if (first) musicGain.gain.setValueAtTime(first.gain, first.time);
    for (const { time, gain } of levels) musicGain.gain.linearRampToValueAtTime(gain, time);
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
      const voiceDuration = getFilmVoiceLength(shot.voiceover.duration, shot.trim.duration);
      if (voiceDuration) {
        const source = context.createBufferSource();
        source.buffer = shot.voiceover;
        source.connect(context.destination);
        source.start(shotOffset + FILM_VOICE_LEAD_SECONDS, 0, voiceDuration);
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
