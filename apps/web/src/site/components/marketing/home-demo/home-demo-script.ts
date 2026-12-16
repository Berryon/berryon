import type { AgentMessageSegment } from "@repo/shared";
import type { ChatMessage } from "@/stores/agent-store-types";
import type { HomeDemoCopy, HomeDemoLayerKey } from "../../../data/locales/home-demo";
import { marketingAssetUrl } from "../../../lib/marketing-assets";

/**
 * The homepage demo is one script, and everything on screen is a pure function of the elapsed
 * time `t` (ms): chat messages, the composer, model preferences, canvas shapes, the cursor and
 * the camera. Live playback feeds `t` from the page clock; the film capture feeds it a virtual
 * clock, so both outputs come from this file.
 */

export { DEMO_DURATION, DEMO_STILLS, T } from "./home-demo-timing";

import { T } from "./home-demo-timing";

const media = (name: string) => marketingAssetUrl(`/home-demo/pulp/${name}`);
export const DEMO_MEDIA = {
  product: media("packshot.webp"),
  compare: [media("kv-gpt-image.webp"), media("kv-seedream.webp"), media("kv-nano-banana.webp")],
  poster: { en: media("poster-en.webp"), zh: media("poster-zh.webp") },
  story: media("story.webp"),
  lifestyle: [media("life-rooftop.webp"), media("life-court.webp")],
  scene: media("scene.webp"),
  layer: (index: number) => media(`layer-${index}.webp`),
  video: media("film.mp4"),
} as const;

/** The key visual the visitor picks: the GPT Image 2.6 version. */
export const PICKED = 0;

/** Page-space layout of the board the demo builds. */
export const LAYOUT = {
  product: { x: 0, y: 50, w: 300, h: 300 },
  kv: { y: 0, w: 300, h: 400, gap: 48 },
  row2: 480,
  kitGap: 32,
  /** The kit, left to right: poster, story, two lifestyle shots, scene. */
  kit: [
    { w: 300, h: 400 },
    { w: 225, h: 400 },
    { w: 300, h: 400 },
    { w: 300, h: 400 },
    { w: 711, h: 400 },
  ],
  video: { x: 0, y: 1100, w: 711, h: 400 },
} as const;

export const kvX = (index: number) =>
  LAYOUT.product.w + LAYOUT.kv.gap + index * (LAYOUT.kv.w + LAYOUT.kv.gap);
export const kitX = (index: number) =>
  LAYOUT.kit.slice(0, index).reduce((x, item) => x + item.w + LAYOUT.kitGap, 0);
export const SCENE = { x: kitX(4), y: LAYOUT.row2, ...LAYOUT.kit[4] };

/** Models shown side by side, in the order the compare tiles appear. */
export const DEMO_MODELS = [
  { id: "gpt-image-2.6-flare", name: "GPT Image 2.6 Flare" },
  { id: "seedream-5.5", name: "SeedDream 5.5" },
  { id: "nano-banana-2", name: "Nano Banana 2" },
] as const;
export const DEMO_KIT_MODEL = DEMO_MODELS[0];
export const DEMO_VIDEO_MODEL = { id: "seedance-2.5", name: "Seedance 2.5" } as const;

/** Layers from the real layerize run on the scene: z-order, and box in thousandths. */
export const DEMO_LAYERS: readonly {
  key: HomeDemoLayerKey;
  box: readonly [number, number, number, number];
}[] = [
  { key: "deck", box: [0, 0, 1000, 1000] },
  { key: "ice", box: [109, 755, 171, 851] },
  { key: "ice2", box: [320, 824, 385, 930] },
  { key: "sunglasses", box: [721, 507, 1000, 714] },
  { key: "orange", box: [605, 616, 737, 825] },
  { key: "glass", box: [165, 80, 330, 817] },
  { key: "can", box: [415, 124, 578, 828] },
  { key: "orange2", box: [669, 674, 828, 907] },
];
/** The layer the cursor drags out of the scene. */
export const DRAGGED_LAYER = "can" satisfies HomeDemoLayerKey;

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
    keyVisual: { label: copy.keyVisualLabel, url: DEMO_MEDIA.compare[PICKED] },
    scene: { label: copy.sceneLabel, url: DEMO_MEDIA.scene },
  } satisfies Record<string, Reference>;
}

/** The kit in canvas order, with the aspect ratio each task reports. */
export function kitMedia(copy: HomeDemoCopy) {
  return [
    { url: DEMO_MEDIA.poster[copy.poster], aspectRatio: "3:4", size: [900, 1200] },
    { url: DEMO_MEDIA.story, aspectRatio: "9:16", size: [675, 1200] },
    { url: DEMO_MEDIA.lifestyle[0], aspectRatio: "3:4", size: [900, 1200] },
    { url: DEMO_MEDIA.lifestyle[1], aspectRatio: "3:4", size: [900, 1200] },
    { url: DEMO_MEDIA.scene, aspectRatio: "16:9", size: [1920, 1080] },
  ] as const;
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
            aspectRatio: "3:4",
            url: DEMO_MEDIA.compare[index],
          }),
        );
      });
    }
    if (t >= T.replyChoose) {
      segments.push({
        type: "text",
        content: typed(copy.replyChoose, t, T.replyChoose, T.replyChoose + 900),
      });
    }
    out.push(assistantMessage("a1", segments));
  }
  if (t >= T.sendKit) out.push(userMessage("u2", [refs.keyVisual], copy.briefKit));
  if (t >= T.replyKitStart) {
    const segments: AgentMessageSegment[] = [];
    kitMedia(copy).forEach((item, index) => {
      segments.push(
        taskSegment(`${201 + index}`, t, T.kitStart, T.kitDone[index], {
          name: copy.kitNames[index],
          aspectRatio: item.aspectRatio,
          url: item.url,
        }),
      );
    });
    const last = T.kitDone[T.kitDone.length - 1];
    if (t >= last) {
      segments.push({ type: "text", content: typed(copy.replyKit, t, last, last + 900) });
    }
    out.push(assistantMessage("a2", segments));
  }
  if (t >= T.sendLayers) out.push(userMessage("u3", [refs.scene], copy.briefLayers));
  if (t >= T.decomposeDone) {
    out.push(
      assistantMessage("a3", [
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
    out.push(assistantMessage("a4", segments));
  }
  return out;
}

/** True while the Agent is "working", which drives the real thinking/stop affordances. */
export function isWorkingAt(t: number) {
  return (
    (t >= T.sendCompare && t < T.compareDone[2]) ||
    (t >= T.sendKit && t < T.kitDone[T.kitDone.length - 1]) ||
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
// Model preferences popover. Auto stays on, so every model is ticked: the beat only shows how
// many there are, scrolling the image list and then the video list.

export function modelPreferencesAt(t: number) {
  const video = t >= T.videoTab;
  return {
    open: t >= T.modelsOpen && t < T.modelsClose,
    auto: true,
    mediaMode: video ? ("video" as const) : ("image" as const),
    enabled: DEMO_MODELS.map((model) => model.id),
    /** 0 → top of the active list, 1 → its bottom. */
    scroll: video
      ? easeInOut(progress(t, T.videoScroll, T.videoScrollEnd))
      : easeInOut(progress(t, T.imageScroll, T.imageScrollEnd)),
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
  imageList: '[data-home-demo-popover] [role="tabpanel"][data-state="active"]',
  videoTab: "[data-home-demo-popover] [role=tab]:last-child",
  videoPlay: "[data-home-demo-video-play]",
} as const;

export const SHAPE = {
  product: "shape:home-demo-product",
  compare: (index: number) => `shape:home-demo-compare-${index}`,
  kit: (index: number) => `shape:home-demo-kit-${index}`,
  decomposing: "shape:home-demo-decomposing",
  layerGroup: "shape:home-demo-layers",
  layer: (key: string) => `shape:home-demo-layer-${key}`,
  video: "shape:home-demo-video",
} as const;
export const SCENE_SHAPE = SHAPE.kit(4);

const [, canTop] = DEMO_LAYERS.find((layer) => layer.key === DRAGGED_LAYER)?.box ?? [
  0, 0, 1000, 1000,
];
/** Where the cursor holds the dragged layer, as a fraction of the layer's box. */
const GRIP = { fx: 0.5, fy: 0.55 } as const;

export const CURSOR_KEYS: CursorKey[] = [
  // The file arrives from off-screen, the way a file dragged from the desktop would.
  { at: 0, target: { kind: "stage", x: 1520, y: 980 } },
  { at: T.dragStart, target: { kind: "stage", x: 1520, y: 980 } },
  {
    at: T.drop,
    target: {
      kind: "page",
      x: LAYOUT.product.x + LAYOUT.product.w / 2,
      y: LAYOUT.product.y + LAYOUT.product.h / 2,
    },
    move: 1400,
    dragging: "product",
  },
  { at: T.modelsOpen, target: { kind: "dom", selector: SEL.modelTrigger }, move: 800, click: true },
  { at: T.imageScroll, target: { kind: "dom", selector: SEL.imageList, dx: 60 }, move: 400 },
  { at: T.videoTab, target: { kind: "dom", selector: SEL.videoTab }, move: 450, click: true },
  { at: T.videoScroll, target: { kind: "dom", selector: SEL.imageList, dx: 60 }, move: 300 },
  { at: T.typeCompare, target: { kind: "dom", selector: SEL.composer }, move: 600, click: true },
  { at: T.sendCompare, target: { kind: "dom", selector: SEL.send }, move: 500, click: true },
  { at: T.pick, target: { kind: "shape", id: SHAPE.compare(PICKED) }, move: 1000, click: true },
  { at: T.typeKit, target: { kind: "dom", selector: SEL.composer }, move: 800, click: true },
  { at: T.sendKit, target: { kind: "dom", selector: SEL.send }, move: 500, click: true },
  { at: T.typeLayers, target: { kind: "dom", selector: SEL.composer }, move: 700, click: true },
  { at: T.sendLayers, target: { kind: "dom", selector: SEL.send }, move: 500, click: true },
  {
    at: T.dragLayer,
    target: { kind: "shape", id: SHAPE.layer(DRAGGED_LAYER), ...GRIP },
    move: 700,
  },
  {
    at: T.dragLayerDone,
    target: { kind: "shape", id: SHAPE.layer(DRAGGED_LAYER), ...GRIP },
    move: T.dragLayerDone - T.dragLayer,
  },
  { at: T.typeVideo, target: { kind: "dom", selector: SEL.composer }, move: 700, click: true },
  { at: T.sendVideo, target: { kind: "dom", selector: SEL.send }, move: 500, click: true },
  { at: T.play, target: { kind: "dom", selector: SEL.videoPlay }, move: 700, click: true },
  { at: T.selectAll, target: { kind: "stage", x: 1240, y: 700 }, move: 1500 },
];

/**
 * Where the dragged layer has moved, in page units: straight down and out of the scene, so it
 * lands clear of the other layers and inside the frame.
 */
export function layerDragAt(t: number) {
  const k = easeInOut(progress(t, T.dragLayer, T.dragLayerDone));
  return { dx: -0.08 * SCENE.w * k, dy: ((1000 - canTop) / 1000) * SCENE.h * k + 48 * k };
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

const ROW1_RIGHT = kvX(2) + LAYOUT.kv.w;
const ROW2_RIGHT = SCENE.x + SCENE.w;
const ROW2_BOTTOM = LAYOUT.row2 + LAYOUT.kit[0].h;

export const CAMERA_KEYS: CameraKey[] = [
  { at: 0, move: 0, rect: { x: -300, y: -260, w: 1100, h: 900 } },
  { at: T.compareStart + 400, move: 1500, rect: { x: -60, y: -60, w: ROW1_RIGHT + 120, h: 520 } },
  {
    at: T.kitStart + 300,
    move: 1600,
    rect: { x: -60, y: -60, w: ROW2_RIGHT + 120, h: ROW2_BOTTOM + 120 },
  },
  {
    // The scene and, to its right, its layers, with room below for the dragged layer.
    at: T.decomposeStart + 400,
    move: 1500,
    rect: { x: SCENE.x - 60, y: SCENE.y - 80, w: SCENE.w * 2 + 140, h: SCENE.h + 520 },
  },
  {
    at: T.videoStart + 300,
    move: 1500,
    rect: {
      x: LAYOUT.video.x - 60,
      y: LAYOUT.video.y - 80,
      w: LAYOUT.video.w + 120,
      h: LAYOUT.video.h + 160,
    },
  },
  {
    at: T.zoomOut + 1600,
    move: 1600,
    rect: {
      x: -80,
      y: -80,
      w: SCENE.x + SCENE.w * 2 + 200,
      h: LAYOUT.video.y + LAYOUT.video.h + 160,
    },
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
