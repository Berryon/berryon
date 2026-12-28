import {
  NODE_FLOW_EDITOR_FRAME_RATE,
  type NodeFlowEditorCut,
  type NodeFlowEditorCutAudio,
  type NodeFlowEditorCutClip,
} from "./node-flow-editor-cut";

export interface NodeFlowCapcutDraftOptions {
  name?: string;
  now?: number;
  createId?: () => string;
}

export interface NodeFlowCapcutDraftFiles {
  draftContentJson: string;
  draftMetaInfoJson: string;
}

const MICROS_PER_FRAME = 1_000_000 / NODE_FLOW_EDITOR_FRAME_RATE;

function frameToMicros(frames: number): number {
  return Math.round(frames * MICROS_PER_FRAME);
}

function timerange(inFrames: number, outFrames: number): { start: number; duration: number } {
  return {
    start: frameToMicros(inFrames),
    duration: frameToMicros(outFrames) - frameToMicros(inFrames),
  };
}

const DRAFT_FOLDER = "##_draftpath_placeholder_0E685133-18CE-45ED-8CB8-2904A212EC80_##";
const EMPTY_MATERIALS = [
  "audio_effects",
  "audio_fades",
  "beats",
  "canvases",
  "chromas",
  "color_curves",
  "effects",
  "images",
  "loudnesses",
  "masks",
  "material_animations",
  "placeholders",
  "sound_channel_mappings",
  "stickers",
  "text_templates",
  "transitions",
  "video_effects",
  "vocal_separations",
];
const PLATFORM = { app_id: 3704, app_source: "lv", app_version: "5.9.0", os: "windows" };

function videoMaterial(id: string, clip: NodeFlowEditorCutClip): Record<string, unknown> {
  return {
    id,
    material_id: id,
    local_material_id: "",
    path: `${DRAFT_FOLDER}/${clip.fileName}`,
    type: "video",
    category_name: "local",
    duration: frameToMicros(clip.sourceDurationFrames),
    width: clip.width,
    height: clip.height,
    has_audio: clip.audioChannels > 0,
    material_name: clip.fileName,
    crop: {
      upper_left_x: 0,
      upper_left_y: 0,
      upper_right_x: 1,
      upper_right_y: 0,
      lower_left_x: 0,
      lower_left_y: 1,
      lower_right_x: 1,
      lower_right_y: 1,
    },
    crop_ratio: "free",
    crop_scale: 1,
  };
}

function audioMaterial(id: string, audio: NodeFlowEditorCutAudio): Record<string, unknown> {
  return {
    id,
    music_id: id,
    local_material_id: id,
    path: `${DRAFT_FOLDER}/${audio.fileName}`,
    type: "extract_music",
    category_name: "local",
    duration: frameToMicros(audio.sourceDurationFrames),
    name: audio.fileName,
    wave_points: [],
  };
}

function textMaterial(id: string, text: string): Record<string, unknown> {
  const content = JSON.stringify({
    text,
    styles: [
      {
        range: [0, text.length],
        fill: { content: { solid: { color: [1.0, 1.0, 1.0] } } },
        font: { id: "", path: "" },
        size: 8,
        bold: false,
        italic: false,
      },
    ],
    layer_weight: 1,
    effect: [],
  });
  return {
    id,
    type: "text",
    content,
    font_name: "",
    font_size: 8.0,
    text_color: "#FFFFFFFF",
    border_color: "#000000FF",
    border_width: 0.0,
    has_shadow: false,
    shadow_color: "#000000FF",
    shadow_distance: 8.0,
    background_color: "#00000000",
    text_alignment: 1,
    vertical: false,
  };
}

function segment(
  id: string,
  materialId: string,
  target: { start: number; duration: number },
  source: { start: number; duration: number } | null,
  options: { volume: number; speedId: string; visual: boolean; y?: number },
): Record<string, unknown> {
  return {
    id,
    material_id: materialId,
    target_timerange: target,
    source_timerange: source,
    clip: options.visual
      ? {
          alpha: 1,
          flip: { horizontal: false, vertical: false },
          rotation: 0,
          scale: { x: 1, y: 1 },
          transform: { x: 0, y: options.y ?? 0 },
        }
      : null,
    ...(options.visual && { uniform_scale: { on: true, value: 1 } }),
    speed: 1,
    volume: options.volume,
    visible: true,
    reverse: false,
    common_keyframes: [],
    keyframe_refs: [],
    extra_material_refs: [options.speedId],
  };
}

export function buildNodeFlowCapcutDraft(
  cut: NodeFlowEditorCut,
  options: NodeFlowCapcutDraftOptions = {},
): NodeFlowCapcutDraftFiles {
  const name = options.name?.trim() || "Film";
  const createId = options.createId ?? (() => crypto.randomUUID().toUpperCase());
  const nowMicros = (options.now ?? Date.now()) * 1000;
  const speeds: Record<string, unknown>[] = [];
  const createSpeed = () => {
    const id = createId();
    speeds.push({ id, type: "speed", mode: 0, speed: 1, curve_speed: null });
    return id;
  };
  const materials = {
    videos: new Map<string, Record<string, unknown>>(),
    audios: new Map<string, Record<string, unknown>>(),
  };
  const materialId = (
    kind: keyof typeof materials,
    fileName: string,
    build: (id: string) => Record<string, unknown>,
  ) => {
    let material = materials[kind].get(fileName);
    if (!material) {
      material = build(createId());
      materials[kind].set(fileName, material);
    }
    return material.id as string;
  };

  const videoSegments = cut.clips.map((clip) =>
    segment(
      createId(),
      materialId("videos", clip.fileName, (id) => videoMaterial(id, clip)),
      timerange(clip.timelineInFrames, clip.timelineOutFrames),
      timerange(clip.sourceInFrames, clip.sourceOutFrames),
      { volume: cut.shotAudioVolume, speedId: createSpeed(), visual: true },
    ),
  );
  const audioSegments = (kind: NodeFlowEditorCutAudio["kind"]) =>
    cut.audio
      .filter((audio) => audio.kind === kind)
      .map((audio) =>
        segment(
          createId(),
          materialId("audios", audio.fileName, (id) => audioMaterial(id, audio)),
          timerange(audio.timelineInFrames, audio.timelineOutFrames),
          timerange(audio.sourceInFrames, audio.sourceOutFrames),
          { volume: audio.volume, speedId: createSpeed(), visual: false },
        ),
      );
  const texts: Record<string, unknown>[] = [];
  const textSegments = cut.captions.map((caption) => {
    const id = createId();
    texts.push(textMaterial(id, caption.text));
    return segment(createId(), id, timerange(caption.startFrames, caption.endFrames), null, {
      volume: 1,
      speedId: createSpeed(),
      visual: true,
      y: -0.8,
    });
  });
  const tracks = (
    [
      ["video", videoSegments],
      ["audio", audioSegments("music")],
      ["audio", audioSegments("voiceover")],
      ["text", textSegments],
    ] as const
  )
    .filter(([, segments]) => segments.length > 0)
    .map(([type, segments], index) => ({
      id: createId(),
      type,
      name: "",
      attribute: 0,
      flag: 0,
      segments: segments.map((item) => ({ ...item, render_index: index, track_render_index: 0 })),
    }));

  const draftId = createId();
  const duration = frameToMicros(cut.totalFrames);
  const draftContent = {
    id: draftId,
    name,
    version: 360_000,
    new_version: "110.0.0",
    duration,
    fps: cut.frameRate,
    canvas_config: { width: cut.width, height: cut.height, ratio: cut.aspectRatio },
    platform: PLATFORM,
    last_modified_platform: PLATFORM,
    tracks,
    materials: {
      videos: [...materials.videos.values()],
      audios: [...materials.audios.values()],
      texts,
      speeds,
      ...Object.fromEntries(EMPTY_MATERIALS.map((key) => [key, []])),
    },
    keyframes: {
      adjusts: [],
      audios: [],
      effects: [],
      filters: [],
      handwrites: [],
      stickers: [],
      texts: [],
      videos: [],
    },
    relationships: [],
    render_index_track_mode_on: false,
    free_render_index_mode_on: false,
    source: "default",
  };
  const draftMetaInfo = {
    draft_id: draftId,
    draft_name: name,
    draft_fold_path: "",
    draft_root_path: "",
    draft_removable_storage_device: "",
    draft_materials: [{ type: 0, value: [] }],
    tm_draft_create: nowMicros,
    tm_draft_modified: nowMicros,
    tm_duration: duration,
  };
  return {
    draftContentJson: JSON.stringify(draftContent, null, 2),
    draftMetaInfoJson: JSON.stringify(draftMetaInfo, null, 2),
  };
}
