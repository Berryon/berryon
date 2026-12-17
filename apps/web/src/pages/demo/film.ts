import type { NodeFlowFilmQuality } from "@/lib/node-flow-film-quality";
import {
  NODE_FLOW_MUSIC_DEFAULTS,
  type NodeFlowMusicTrack,
  type NodeFlowTimelinePlan,
} from "@/lib/node-flow-timeline";
import { demoCopy } from "./copy";

type Point = { x: number; y: number };
type Caption = { id: string; position: Point; text: string };
export type Shot = {
  id: string;
  title: string;
  position: Point;
  source: string | null;
  clip: File | 1 | 2;
  duration: number;
  start: number;
  end: number;
  voice?: File;
  prompt: string;
};
export type Film = {
  captions: Caption[];
  shots: Shot[];
  music: NodeFlowMusicTrack;
  quality: NodeFlowFilmQuality;
};

export function starter(zh: boolean): Film {
  const copy = demoCopy(zh);
  return {
    captions: [
      {
        id: "a",
        position: { x: 0, y: 38 },
        text: copy.firstCaption,
      },
      { id: "b", position: { x: 0, y: 301 }, text: copy.secondCaption },
    ],
    shots: [
      {
        id: "one",
        title: copy.wideShot,
        source: "a",
        position: { x: 402, y: 0 },
        clip: 1,
        duration: 3,
        start: 0,
        end: 3,
        prompt: copy.widePrompt,
      },
      {
        id: "two",
        title: copy.closeShot,
        source: "b",
        position: { x: 402, y: 263 },
        clip: 2,
        duration: 3,
        start: 0,
        end: 3,
        prompt: copy.closePrompt,
      },
    ],
    music: "night-air",
    quality: "720p",
  };
}

export function connect(film: Film, source: string | null, target: string): Film {
  if (source !== null && !film.captions.some((c) => c.id === source)) return film;
  return { ...film, shots: film.shots.map((s) => (s.id === target ? { ...s, source } : s)) };
}

export function move(film: Film, id: string, delta: number) {
  const shots = [...film.shots];
  const index = shots.findIndex((s) => s.id === id);
  const next = index + delta;
  if (index < 0 || next < 0 || next >= shots.length) return film;
  [shots[index], shots[next]] = [shots[next], shots[index]];
  return { ...film, shots };
}

export function captionFor(film: Film, shot: Shot) {
  return film.captions.find((c) => c.id === shot.source)?.text ?? "";
}

export function clipUrl(clip: 1 | 2) {
  return `/playground/orbit-${clip}.mp4`;
}

export function filmPlan(film: Film, url: (file: File) => string): NodeFlowTimelinePlan {
  const shots = film.shots.map((shot) => ({
    nodeId: shot.id,
    title: shot.title,
    mediaUrl: typeof shot.clip === "number" ? clipUrl(shot.clip) : url(shot.clip),
    sourceDuration: shot.duration,
    trimStart: shot.start,
    trimEnd: shot.end,
    duration: shot.end - shot.start,
    status: "succeeded" as const,
    narration: captionFor(film, shot),
    voiceoverUrl: shot.voice ? url(shot.voice) : null,
    voiceoverName: shot.voice?.name ?? null,
    shotSize: null,
    dialogue: "",
  }));
  return {
    shots,
    transition: "cut",
    totalSeconds: shots.reduce((n, s) => n + s.duration, 0),
    audio: { ...NODE_FLOW_MUSIC_DEFAULTS, musicTrack: film.music },
    exportQuality: film.quality,
  };
}
