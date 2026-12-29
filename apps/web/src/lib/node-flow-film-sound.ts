import { FILM_VOICE_LEAD_SECONDS } from "@repo/shared";
import {
  getNodeFlowTimelineSubtitleCues,
  NODE_FLOW_MUSIC_TRACK_URLS,
  type NodeFlowTimelineAudioPlan,
  type NodeFlowTimelinePlan,
  type NodeFlowTimelineShotPlan,
} from "./node-flow-timeline";

const MIN_VOICE_SECONDS = 0.05;
const MUSIC_DUCK_RATIO = 0.35;
const DUCK_LEAD_SECONDS = 0.05;
const DUCK_ATTACK_SECONDS = 0.08;
const DUCK_RELEASE_SECONDS = 0.25;
const MIN_DUCK_SECONDS = 0.1;

export interface FilmSoundWindow {
  start: number;
  end: number;
}

export interface FilmMusicLevel {
  time: number;
  gain: number;
}

export type FilmVoiceSeconds = (shot: NodeFlowTimelineShotPlan) => number | undefined;

export function getFilmMusicUrl(
  audio: Pick<NodeFlowTimelineAudioPlan, "musicNodeId" | "musicTrack" | "musicUrl">,
): string | null {
  if (audio.musicUrl || audio.musicNodeId) return audio.musicUrl;
  return audio.musicTrack === "none" ? null : NODE_FLOW_MUSIC_TRACK_URLS[audio.musicTrack];
}

export function isFilmVoicePending(
  shot: Pick<NodeFlowTimelineShotPlan, "voiceoverNodeId" | "voiceoverUrl">,
) {
  return !!shot.voiceoverNodeId && !shot.voiceoverUrl;
}

export function isFilmMusicPending(
  audio: Pick<NodeFlowTimelineAudioPlan, "musicNodeId" | "musicUrl">,
) {
  return !!audio.musicNodeId && !audio.musicUrl;
}

export function countPendingFilmAudio(
  plan: NodeFlowTimelinePlan,
  isGenerating: (nodeId: string) => boolean = () => false,
) {
  const waits = (nodeId: string | null | undefined, missing: boolean) =>
    missing || (!!nodeId && isGenerating(nodeId));
  return (
    plan.shots.filter((shot) => waits(shot.voiceoverNodeId, isFilmVoicePending(shot))).length +
    Number(waits(plan.audio.musicNodeId, isFilmMusicPending(plan.audio)))
  );
}

export function getFilmVoiceLength(voiceSeconds: number, shotSeconds: number) {
  const length = Math.min(voiceSeconds, Math.max(0, shotSeconds - FILM_VOICE_LEAD_SECONDS));
  return length > MIN_VOICE_SECONDS ? length : 0;
}

export function getFilmVoiceWindows(
  shots: readonly { duration: number; voiceSeconds: number | null }[],
): FilmSoundWindow[] {
  const windows: FilmSoundWindow[] = [];
  let offset = 0;
  for (const { duration, voiceSeconds } of shots) {
    const length = voiceSeconds === null ? 0 : getFilmVoiceLength(voiceSeconds, duration);
    const start = offset + FILM_VOICE_LEAD_SECONDS;
    if (length) windows.push({ start, end: start + length });
    offset += duration;
  }
  return windows;
}

export function getFilmDuckWindows(
  duckMusic: boolean,
  voices: FilmSoundWindow[],
  cues: readonly { startSeconds: number; endSeconds: number }[],
): FilmSoundWindow[] {
  if (!duckMusic) return [];
  if (voices.length > 0) return voices;
  return cues.map((cue) => ({ start: cue.startSeconds, end: cue.endSeconds }));
}

export function getNodeFlowMusicDuckLevel(musicVolume: number): number {
  return Math.max(0, Math.min(1, musicVolume)) * MUSIC_DUCK_RATIO;
}

export function getFilmMusicLevels(
  windows: readonly FilmSoundWindow[],
  volume: number,
  totalSeconds: number,
): FilmMusicLevel[] {
  const low = getNodeFlowMusicDuckLevel(volume);
  const levels: FilmMusicLevel[] = [{ time: 0, gain: volume }];
  let last = 0;
  const push = (time: number, gain: number) => {
    last = Math.min(totalSeconds, Math.max(last, time));
    levels.push({ time: last, gain });
  };
  for (const window of windows) {
    if (last >= totalSeconds) break;
    const start = Math.max(last, Math.min(window.start, totalSeconds));
    push(start - DUCK_LEAD_SECONDS, volume);
    push(start + DUCK_ATTACK_SECONDS, low);
    const end = Math.max(window.end, start + MIN_DUCK_SECONDS);
    push(end, low);
    push(end + DUCK_RELEASE_SECONDS, volume);
  }
  push(totalSeconds, volume);
  return levels;
}

export function filmMusicLevelAt(levels: readonly FilmMusicLevel[], time: number): number {
  let from = levels[0];
  if (!from) return 0;
  for (const to of levels) {
    if (to.time > time) {
      const span = to.time - from.time;
      return span > 0
        ? from.gain + ((to.gain - from.gain) * Math.max(0, time - from.time)) / span
        : from.gain;
    }
    from = to;
  }
  return from.gain;
}

export function planFilmMusicLevels(
  plan: NodeFlowTimelinePlan,
  voiceSeconds: FilmVoiceSeconds = (shot) => shot.voiceoverSeconds,
): FilmMusicLevel[] {
  const voices = getFilmVoiceWindows(
    plan.shots.map((shot) => ({
      duration: shot.duration,
      voiceSeconds: shot.voiceoverUrl ? (voiceSeconds(shot) ?? shot.duration) : null,
    })),
  );
  const windows = getFilmDuckWindows(
    plan.audio.duckMusic,
    voices,
    getNodeFlowTimelineSubtitleCues(plan),
  );
  return getFilmMusicLevels(windows, plan.audio.musicVolume, plan.totalSeconds);
}
