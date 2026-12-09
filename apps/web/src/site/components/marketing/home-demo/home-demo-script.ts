import type { AgentMessageSegment } from "@repo/shared";
import type { ChatMessage } from "@/stores/agent-store-types";
import type { HomeDemoCopy } from "../../../data/locales/home-demo";
import { homeStudioStoryMedia } from "../../../data/locales/home-studio-story";
import { marketingAssetUrl } from "../../../lib/marketing-assets";

/**
 * The homepage demo is one script, and everything on screen is a pure function of the elapsed
 * time `t` (ms): chat messages, the composer, model preferences, canvas shapes, the cursor and
 * the camera. Live playback feeds `t` from the page clock; the film capture feeds it a virtual
 * clock, so both outputs come from this file.
 */

export { DEMO_DURATION, DEMO_STILLS, T } from "./home-demo-timing";

import { T } from "./home-demo-timing";

const media = (path: string) => marketingAssetUrl(path);
export const DEMO_MEDIA = {
  product: media(homeStudioStoryMedia.prototype),
  compare: [
    media(homeStudioStoryMedia.compareBright),
    media(homeStudioStoryMedia.compareDark),
    media(homeStudioStoryMedia.compareConcrete),
  ],
  looks: [
    media(homeStudioStoryMedia.lookProfile),
    media(homeStudioStoryMedia.lookNeck),
    media(homeStudioStoryMedia.lookFront),
  ],
  scene: media(homeStudioStoryMedia.layerScene),
  layers: {
    desk: media(homeStudioStoryMedia.layerDeskBg),
    player: media(homeStudioStoryMedia.layerPlayer),
    mono: media(homeStudioStoryMedia.layerMono),
    notebook: media(homeStudioStoryMedia.layerNotebook),
    espresso: media(homeStudioStoryMedia.layerEspresso),
  },
  video: media(homeStudioStoryMedia.launchTvc),
} as const;

/** Page-space layout of the board the demo builds. */
export const LAYOUT = {
  tile: 300,
  gap: 48,
  row2: 380,
  look: { w: 225, h: 300 },
  scene: { w: 480, h: 268 },
  video: { x: 0, y: 760, w: 520, h: 292 },
} as const;

/** Models the visitor watches being picked, in the order the compare tiles appear. */
export const DEMO_MODELS = [
  { id: "gpt-image-2", name: "GPT-Image-2" },
  { id: "nano-banana-2", name: "Nano Banana 2" },
  { id: "flux-2-pro", name: "Flux 2 Pro" },
] as const;
export const DEMO_VIDEO_MODEL = { id: "seedance-2.0", name: "Seedance 2.0" } as const;
export const DEMO_LAYER_MODEL = "Qwen Image Layered";

const NOW = Date.parse("2026-12-08T10:42:00.000Z");

export const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
export const easeInOut = (x: number) => (x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2);
export const easeOut = (x: number) => 1 - (1 - x) ** 3;
export const progress = (t: number, start: number, end: number) =>
  clamp01((t - start) / (end - start));

/** Typewriter: the prefix of `full` visible at `t`. Counts code points so CJK never splits. */
export function typed(full: string, t: number, start: number, end: number) {
  const chars = Array.from(full);
  return chars.slice(0, Math.ceil(chars.length * progress(t, start, end))).join("");
}

// ---------------------------------------------------------------------------------------------
// Chat

interface Reference {
  label: string;
  url: string;
}

function userMessage(id: string, refs: Reference[], text: string): ChatMessage {
  const segments: AgentMessageSegment[] = [];
  if (refs.length > 0) {
    segments.push({
      type: "references",
      items: refs.map((ref, index) => ({
        id: `${id}-ref-${index}`,
        source: "attached",
        mediaType: "image",
        url: ref.url,
        label: ref.label,
      })),
    });
  }
  segments.push({ type: "text", content: text });
  return { id, role: "user", mode: "agent", segments, timestamp: NOW };
}

function assistantMessage(id: string, segments: AgentMessageSegment[]): ChatMessage {
  return { id, role: "assistant", mode: "agent", segments, timestamp: NOW };
}

type TaskState = "queued" | "running" | "succeeded";
function taskStatus(t: number, start: number, done: number): TaskState {
  if (t >= done) return "succeeded";
  return t >= start + 400 ? "running" : "queued";
}

function taskSegment(
  id: string,
  t: number,
  start: number,
  done: number,
  options: { name: string; aspectRatio: string; url: string; mediaType?: "image" | "video" },
): AgentMessageSegment {
  const status = taskStatus(t, start, done);
  const mediaType = options.mediaType ?? "image";
  return {
    type: "generation_task",
    taskId: `00000000-0000-4000-8000-${id.padStart(12, "0")}`,
    mediaType,
    status,
    name: options.name,
    aspectRatio: options.aspectRatio,
    ...(status === "succeeded"
      ? {
          results: [
            {
              mediaId: `10000000-0000-4000-8000-${id.padStart(12, "0")}`,
              url: options.url,
              mediaType,
            },
          ],
        }
      : {}),
  };
}

export function demoReferences(copy: HomeDemoCopy) {
  return {
    product: { label: copy.productLabel, url: DEMO_MEDIA.product },
    keyVisual: { label: copy.keyVisualLabel, url: DEMO_MEDIA.compare[1] },
    scene: { label: copy.sceneLabel, url: DEMO_MEDIA.scene },
  } satisfies Record<string, Reference>;
}

export function messagesAt(copy: HomeDemoCopy, t: number): ChatMessage[] {
  const refs = demoReferences(copy);
  const out: ChatMessage[] = [];
  if (t >= T.sendCompare) out.push(userMessage("u1", [refs.product], copy.briefCompare));
  if (t >= T.replyCompare) {
    const segments: AgentMessageSegment[] = [
      { type: "text", content: typed(copy.replyCompare, t, T.replyCompare, T.compareStart + 600) },
    ];
    if (t >= T.compareStart) {
      DEMO_MODELS.forEach((model, index) => {
        segments.push(
          taskSegment(`${101 + index}`, t, T.compareStart, T.compareDone[index], {
            name: model.name,
            aspectRatio: "1:1",
            url: DEMO_MEDIA.compare[index],
          }),
        );
      });
    }
    out.push(assistantMessage("a1", segments));
  }
  if (t >= T.replyPick) {
    out.push(
      assistantMessage("a2", [
        { type: "text", content: typed(copy.replyPick, t, T.replyPick, T.replyPick + 900) },
      ]),
    );
  }
  if (t >= T.sendKit) out.push(userMessage("u2", [refs.keyVisual], copy.briefKit));
  if (t >= T.replyKitStart) {
    const segments: AgentMessageSegment[] = [];
    copy.lookNames.forEach((name, index) => {
      segments.push(
        taskSegment(`${201 + index}`, t, T.kitStart, T.kitDone[index], {
          name,
          aspectRatio: "3:4",
          url: DEMO_MEDIA.looks[index],
        }),
      );
    });
    segments.push(
      taskSegment("204", t, T.kitStart, T.kitDone[3], {
        name: copy.sceneName,
        aspectRatio: "16:9",
        url: DEMO_MEDIA.scene,
      }),
    );
    if (t >= T.kitDone[3]) {
      segments.push({
        type: "text",
        content: typed(copy.replyKit, t, T.kitDone[3], T.kitDone[3] + 900),
      });
    }
    out.push(assistantMessage("a3", segments));
  }
  if (t >= T.sendLayers) out.push(userMessage("u3", [refs.scene], copy.briefLayers));
  if (t >= T.decomposeDone) {
    out.push(
      assistantMessage("a4", [
        {
          type: "text",
          content: typed(copy.replyLayers, t, T.decomposeDone, T.decomposeDone + 900),
        },
      ]),
    );
  }
  if (t >= T.sendVideo) out.push(userMessage("u4", [refs.keyVisual], copy.briefVideo));
  if (t >= T.videoStart) {
    const segments: AgentMessageSegment[] = [
      taskSegment("401", t, T.videoStart, T.videoDone, {
        name: copy.videoName,
        aspectRatio: "16:9",
        url: DEMO_MEDIA.video,
        mediaType: "video",
      }),
    ];
    if (t >= T.videoDone) {
      segments.push({
        type: "text",
        content: typed(copy.replyVideo, t, T.videoDone, T.videoDone + 700),
      });
    }
    out.push(assistantMessage("a5", segments));
  }
  return out;
}

/** True while the Agent is "working", which drives the real thinking/stop affordances. */
export function isWorkingAt(t: number) {
  return (
    (t >= T.sendCompare && t < T.compareDone[2]) ||
    (t >= T.sendKit && t < T.kitDone[3]) ||
    (t >= T.sendLayers && t < T.decomposeDone) ||
    (t >= T.sendVideo && t < T.videoDone)
  );
}

// ---------------------------------------------------------------------------------------------
// Composer

export interface ComposerState {
  refs: Reference[];
  text: string;
}

export function composerAt(copy: HomeDemoCopy, t: number): ComposerState {
  const refs = demoReferences(copy);
  const beat = (ref: Reference, text: string, start: number, send: number) =>
    t >= start && t < send ? { refs: [ref], text: typed(text, t, start + 300, send - 300) } : null;
  return (
    beat(refs.product, copy.briefCompare, T.typeCompare, T.sendCompare) ??
    beat(refs.keyVisual, copy.briefKit, T.typeKit, T.sendKit) ??
    beat(refs.scene, copy.briefLayers, T.typeLayers, T.sendLayers) ??
    beat(refs.keyVisual, copy.briefVideo, T.typeVideo, T.sendVideo) ?? { refs: [], text: "" }
  );
}

// ---------------------------------------------------------------------------------------------
// Model preferences popover

export function modelPreferencesAt(t: number) {
  const picks = [T.pickGpt, T.pickNano, T.pickFlux];
  return {
    open: t >= T.modelsOpen && t < T.modelsClose,
    auto: t < T.autoOff,
    enabled: DEMO_MODELS.filter((_, index) => t >= picks[index]).map((model) => model.id),
    /** 0 → top of the list, 1 → Nano Banana in view, 2 → Flux in view. */
    scroll:
      easeInOut(progress(t, T.scrollToNano, T.scrollToNano + 350)) +
      easeInOut(progress(t, T.scrollToFlux, T.scrollToFlux + 400)),
  };
}

// ---------------------------------------------------------------------------------------------
// Cursor. Targets resolve at render time: DOM selectors inside the stage, or canvas shapes.

export type CursorTarget =
  | { kind: "dom"; selector: string; dx?: number; dy?: number }
  | { kind: "shape"; id: string; fx?: number; fy?: number }
  | { kind: "stage"; x: number; y: number }
  /** A canvas point, for places a shape will occupy but does not yet. */
  | { kind: "page"; x: number; y: number };

export interface CursorKey {
  /** When the cursor arrives. It leaves the previous key `move` ms earlier. */
  at: number;
  target: CursorTarget;
  move?: number;
  click?: boolean;
  /** Show a dragged file thumbnail under the cursor while travelling to this key. */
  dragging?: "product";
}

export const SEL = {
  composer: "[data-agent-composer-shell] .ProseMirror",
  send: "[data-home-demo-models] .ml-auto > button:last-child",
  modelTrigger: "[data-home-demo-models] .ml-auto button[aria-haspopup=dialog]",
  autoSwitch: "[data-home-demo-popover] [role=switch]",
  modelRow: (name: string) => `[data-home-demo-popover] [role=checkbox][aria-label="${name}"]`,
  videoPlay: "[data-home-demo-video-play]",
} as const;

export const SHAPE = {
  product: "shape:home-demo-product",
  compare: (index: number) => `shape:home-demo-compare-${index}`,
  look: (index: number) => `shape:home-demo-look-${index}`,
  scene: "shape:home-demo-scene",
  decomposing: "shape:home-demo-decomposing",
  layerGroup: "shape:home-demo-layers",
  layer: (key: string) => `shape:home-demo-layer-${key}`,
  video: "shape:home-demo-video",
} as const;

export const CURSOR_KEYS: CursorKey[] = [
  // The file arrives from off-screen, the way a file dragged from the desktop would.
  { at: 0, target: { kind: "stage", x: 1520, y: 980 } },
  { at: T.dragStart, target: { kind: "stage", x: 1520, y: 980 } },
  {
    at: T.drop,
    target: { kind: "page", x: LAYOUT.tile / 2, y: LAYOUT.tile / 2 },
    move: 1400,
    dragging: "product",
  },
  { at: T.modelsOpen, target: { kind: "dom", selector: SEL.modelTrigger }, move: 900, click: true },
  { at: T.autoOff, target: { kind: "dom", selector: SEL.autoSwitch }, move: 500, click: true },
  {
    at: T.pickGpt,
    target: { kind: "dom", selector: SEL.modelRow(DEMO_MODELS[0].name), dx: 120 },
    move: 400,
    click: true,
  },
  {
    at: T.pickNano,
    target: { kind: "dom", selector: SEL.modelRow(DEMO_MODELS[1].name), dx: 120 },
    move: 300,
    click: true,
  },
  {
    at: T.pickFlux,
    target: { kind: "dom", selector: SEL.modelRow(DEMO_MODELS[2].name), dx: 120 },
    move: 400,
    click: true,
  },
  { at: T.typeCompare, target: { kind: "dom", selector: SEL.composer }, move: 400, click: true },
  { at: T.sendCompare, target: { kind: "dom", selector: SEL.send }, move: 500, click: true },
  { at: T.pick, target: { kind: "shape", id: SHAPE.compare(1) }, move: 1100, click: true },
  { at: T.typeKit, target: { kind: "dom", selector: SEL.composer }, move: 900, click: true },
  { at: T.sendKit, target: { kind: "dom", selector: SEL.send }, move: 500, click: true },
  { at: T.typeLayers, target: { kind: "dom", selector: SEL.composer }, move: 700, click: true },
  { at: T.sendLayers, target: { kind: "dom", selector: SEL.send }, move: 500, click: true },
  {
    at: T.dragLayer,
    target: { kind: "shape", id: SHAPE.layer("espresso"), fx: 0.83, fy: 0.8 },
    move: 700,
  },
  {
    at: T.dragLayerDone,
    target: { kind: "shape", id: SHAPE.layer("espresso"), fx: 0.83, fy: 0.8 },
    move: T.dragLayerDone - T.dragLayer,
  },
  { at: T.typeVideo, target: { kind: "dom", selector: SEL.composer }, move: 700, click: true },
  { at: T.sendVideo, target: { kind: "dom", selector: SEL.send }, move: 500, click: true },
  { at: T.play, target: { kind: "dom", selector: SEL.videoPlay }, move: 800, click: true },
  { at: T.selectAll, target: { kind: "stage", x: 1240, y: 700 }, move: 1500 },
];

/** Where the dragged espresso layer has moved, in page units. */
export function layerDragAt(t: number) {
  const k = easeInOut(progress(t, T.dragLayer, T.dragLayerDone));
  return { dx: 150 * k, dy: 120 * k };
}

// ---------------------------------------------------------------------------------------------
// Canvas camera: page-space rectangles framed over time.

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}
export interface CameraKey {
  at: number;
  move: number;
  rect: Rect;
}

const COLUMN = (index: number) => (index + 1) * (LAYOUT.tile + LAYOUT.gap);
const ROW1_RIGHT = COLUMN(3) - LAYOUT.gap;

export const CAMERA_KEYS: CameraKey[] = [
  { at: 0, move: 0, rect: { x: -260, y: -200, w: 1100, h: 700 } },
  { at: T.compareStart + 400, move: 1600, rect: { x: -80, y: -170, w: ROW1_RIGHT + 160, h: 640 } },
  {
    at: T.kitStart + 300,
    move: 1700,
    rect: { x: -80, y: -120, w: ROW1_RIGHT + 680, h: LAYOUT.row2 + 460 },
  },
  {
    at: T.decomposeStart + 400,
    move: 1500,
    rect: { x: 1060, y: LAYOUT.row2 - 120, w: 1260, h: 660 },
  },
  {
    at: T.videoStart + 300,
    move: 1500,
    rect: { x: -180, y: LAYOUT.video.y - 230, w: 1060, h: 620 },
  },
  {
    at: T.zoomOut + 1600,
    move: 1600,
    rect: { x: -80, y: -120, w: 2420, h: LAYOUT.video.y + LAYOUT.video.h + 240 },
  },
];

export function cameraRectAt(t: number): Rect {
  let rect = CAMERA_KEYS[0].rect;
  for (const key of CAMERA_KEYS) {
    if (t < key.at - key.move) break;
    const k = easeInOut(key.move ? progress(t, key.at - key.move, key.at) : 1);
    rect = {
      x: rect.x + (key.rect.x - rect.x) * k,
      y: rect.y + (key.rect.y - rect.y) * k,
      w: rect.w + (key.rect.w - rect.w) * k,
      h: rect.h + (key.rect.h - rect.h) * k,
    };
  }
  return rect;
}
