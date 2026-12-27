import {
  NODE_FLOW_FILM_DEFAULT_ASPECT_RATIO,
  resolveNodeFlowFilmOutput,
} from "./node-flow-film-quality";
import {
  getNodeFlowTimelineSubtitleCues,
  NODE_FLOW_MUSIC_TRACK_URLS,
  NODE_FLOW_TIMELINE_DEFAULT_EXPORT_QUALITY,
  type NodeFlowTimelinePlan,
} from "./node-flow-timeline";

export const NODE_FLOW_EDITOR_FRAME_RATE = 30;

export type NodeFlowEditorCutSimplification =
  | "fade"
  | "ducking"
  | "music-loop"
  | "captions-default-style";

export interface NodeFlowEditorCutClip {
  nodeId: string;
  title: string;
  url: string;
  fileName: string;
  sourceInFrames: number;
  sourceOutFrames: number;
  sourceDurationFrames: number;
  timelineInFrames: number;
  timelineOutFrames: number;
  narration: string;
}

export interface NodeFlowEditorCutAudio {
  url: string;
  fileName: string;
  kind: "voiceover" | "music";
  timelineInFrames: number;
  timelineOutFrames: number;
  sourceInFrames: number;
  sourceOutFrames: number;
  volume: number;
}

export interface NodeFlowEditorCutCaption {
  text: string;
  startFrames: number;
  endFrames: number;
}

export interface NodeFlowEditorCut {
  frameRate: number;
  width: number;
  height: number;
  totalFrames: number;
  clips: NodeFlowEditorCutClip[];
  audio: NodeFlowEditorCutAudio[];
  captions: NodeFlowEditorCutCaption[];
  musicVolume: number;
  shotAudioVolume: number;
  transition: NodeFlowTimelinePlan["transition"];
  simplifications: NodeFlowEditorCutSimplification[];
}

const KNOWN_MEDIA_EXTENSIONS = new Set([
  "png",
  "jpg",
  "jpeg",
  "webp",
  "gif",
  "avif",
  "bmp",
  "svg",
  "mp4",
  "webm",
  "mov",
  "m4v",
  "ogv",
  "mkv",
  "mp3",
  "wav",
  "ogg",
  "m4a",
  "aac",
  "opus",
  "flac",
]);

const UNSAFE_FILE_NAME_CHARS = /[\p{Cc}<>:"/\\|?*]/gu;
const EDGE_SEPARATORS = /^[._\s-]+|[._\s-]+$/g;
const MAX_STEM_LENGTH = 60;

export function secondsToFrames(seconds: number): number {
  return Math.round(Math.max(0, seconds) * NODE_FLOW_EDITOR_FRAME_RATE);
}

function mediaExtension(url: string, fallback: string): string {
  const candidate = url
    .split(/[?#]/)[0]
    ?.split("/")
    .filter(Boolean)
    .pop()
    ?.match(/\.([a-z0-9]{1,8})$/i)?.[1]
    ?.toLowerCase();
  return candidate && KNOWN_MEDIA_EXTENSIONS.has(candidate) ? candidate : fallback;
}

function safeStem(value: string, fallback: string): string {
  let sanitized = value
    .normalize("NFC")
    .replace(UNSAFE_FILE_NAME_CHARS, "_")
    .replace(/\s+/g, "-")
    .replace(EDGE_SEPARATORS, "");
  const extension = sanitized.match(/\.([a-z0-9]{1,8})$/i);
  if (extension && KNOWN_MEDIA_EXTENSIONS.has(extension[1]?.toLowerCase() ?? "")) {
    sanitized = sanitized.slice(0, -extension[0].length);
  }
  const trimmed = Array.from(sanitized)
    .slice(0, MAX_STEM_LENGTH)
    .join("")
    .replace(EDGE_SEPARATORS, "");
  if (!trimmed || /^[_\s.-]+$/.test(trimmed)) return fallback;
  return trimmed;
}

function uniqueName(name: string, used: Set<string>): string {
  const key = name.toLowerCase();
  if (!used.has(key)) {
    used.add(key);
    return name;
  }
  const dot = name.lastIndexOf(".");
  const stem = dot > 0 ? name.slice(0, dot) : name;
  const extension = dot > 0 ? name.slice(dot) : "";
  let index = 2;
  let candidate = `${stem}-${index}${extension}`;
  while (used.has(candidate.toLowerCase())) {
    index += 1;
    candidate = `${stem}-${index}${extension}`;
  }
  used.add(candidate.toLowerCase());
  return candidate;
}

export function buildNodeFlowEditorCut(plan: NodeFlowTimelinePlan): NodeFlowEditorCut {
  const quality = plan.exportQuality ?? NODE_FLOW_TIMELINE_DEFAULT_EXPORT_QUALITY;
  const output = resolveNodeFlowFilmOutput(quality, NODE_FLOW_FILM_DEFAULT_ASPECT_RATIO);
  const usedNames = new Set<string>();
  const nameByUrl = new Map<string, string>();
  const assignName = (url: string, stem: string, extension: string) => {
    const existing = nameByUrl.get(url);
    if (existing) return existing;
    const fileName = uniqueName(`${stem}.${extension}`, usedNames);
    nameByUrl.set(url, fileName);
    return fileName;
  };

  const clips: NodeFlowEditorCutClip[] = [];
  const audio: NodeFlowEditorCutAudio[] = [];
  const simplifications: NodeFlowEditorCutSimplification[] = [];
  let cumulative = 0;
  plan.shots.forEach((shot, shotIndex) => {
    if (!shot.mediaUrl || shot.trimEnd <= shot.trimStart) return;
    const duration = shot.trimEnd - shot.trimStart;
    const timelineIn = secondsToFrames(cumulative);
    const timelineOut = secondsToFrames(cumulative + duration);
    const durationFrames = timelineOut - timelineIn;
    const sourceIn = secondsToFrames(shot.trimStart);
    const fileName = assignName(
      shot.mediaUrl,
      safeStem(shot.title, `shot-${shotIndex + 1}`),
      mediaExtension(shot.mediaUrl, "mp4"),
    );
    clips.push({
      nodeId: shot.nodeId,
      title: shot.title,
      url: shot.mediaUrl,
      fileName,
      sourceInFrames: sourceIn,
      sourceOutFrames: sourceIn + durationFrames,
      sourceDurationFrames: secondsToFrames(shot.sourceDuration),
      timelineInFrames: timelineIn,
      timelineOutFrames: timelineOut,
      narration: shot.narration,
    });
    if (shot.voiceoverUrl) {
      const voiceName = assignName(
        shot.voiceoverUrl,
        safeStem(shot.voiceoverName ?? "", `voiceover-${shotIndex + 1}`),
        mediaExtension(shot.voiceoverUrl, "mp3"),
      );
      audio.push({
        url: shot.voiceoverUrl,
        fileName: voiceName,
        kind: "voiceover",
        timelineInFrames: timelineIn,
        timelineOutFrames: timelineOut,
        sourceInFrames: 0,
        sourceOutFrames: durationFrames,
        volume: 1,
      });
    }
    cumulative += duration;
  });

  const totalFrames = secondsToFrames(cumulative);
  const musicUrl =
    plan.audio.musicUrl ??
    (plan.audio.musicTrack !== "none" ? NODE_FLOW_MUSIC_TRACK_URLS[plan.audio.musicTrack] : null);
  if (musicUrl && totalFrames > 0) {
    const musicStem = plan.audio.musicUrl && plan.audio.musicName ? plan.audio.musicName : "music";
    audio.push({
      url: musicUrl,
      fileName: assignName(musicUrl, safeStem(musicStem, "music"), mediaExtension(musicUrl, "mp3")),
      kind: "music",
      timelineInFrames: 0,
      timelineOutFrames: totalFrames,
      sourceInFrames: 0,
      sourceOutFrames: totalFrames,
      volume: plan.audio.musicVolume,
    });
    simplifications.push("music-loop");
    if (plan.audio.duckMusic) simplifications.push("ducking");
  }

  if (plan.transition === "fade") simplifications.push("fade");

  const captions = getNodeFlowTimelineSubtitleCues(plan)
    .filter((cue) => cue.text.trim().length > 0)
    .map((cue) => ({
      text: cue.text,
      startFrames: secondsToFrames(cue.startSeconds),
      endFrames: secondsToFrames(cue.endSeconds),
    }));
  if (captions.length > 0) simplifications.push("captions-default-style");

  return {
    frameRate: NODE_FLOW_EDITOR_FRAME_RATE,
    width: output.width,
    height: output.height,
    totalFrames,
    clips,
    audio,
    captions,
    musicVolume: plan.audio.musicVolume,
    shotAudioVolume: plan.audio.shotAudioVolume,
    transition: plan.transition,
    simplifications,
  };
}
