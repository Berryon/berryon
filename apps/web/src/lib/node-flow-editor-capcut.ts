import type {
  NodeFlowEditorCut,
  NodeFlowEditorCutAudio,
  NodeFlowEditorCutCaption,
  NodeFlowEditorCutClip,
} from "./node-flow-editor-cut";

export interface NodeFlowCapcutDraftOptions {
  name?: string;
  modifiedAtSeconds?: number;
}

export interface NodeFlowCapcutDraftFiles {
  draftContentJson: string;
  draftMetaInfoJson: string;
}

const MICROS_PER_FRAME = 1_000_000 / 30;

function frameToMicros(frames: number): number {
  return Math.round(frames * MICROS_PER_FRAME);
}

function stableUuid(seed: number): string {
  const hex = seed.toString(16).padStart(12, "0");
  return `00000000-0000-4000-8000-${hex}`;
}

function videoMaterial(
  id: string,
  clip: NodeFlowEditorCutClip,
  width: number,
  height: number,
): Record<string, unknown> {
  return {
    id,
    path: `./${clip.fileName}`,
    type: "video",
    duration: frameToMicros(Math.max(clip.sourceOutFrames, clip.sourceDurationFrames)),
    width,
    height,
    material_name: clip.fileName,
  };
}

function audioMaterial(id: string, audio: NodeFlowEditorCutAudio): Record<string, unknown> {
  return {
    id,
    path: `./${audio.fileName}`,
    type: "audio",
    duration: frameToMicros(audio.sourceOutFrames),
    material_name: audio.fileName,
  };
}

function textMaterial(id: string, text: string): Record<string, unknown> {
  const content = JSON.stringify({
    text,
    styles: [
      {
        range: [0, text.length * 2],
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

function videoSegment(
  clip: NodeFlowEditorCutClip,
  materialId: string,
  renderIndex: number,
): Record<string, unknown> {
  return {
    id: stableUuid(300 + renderIndex),
    material_id: materialId,
    target_timerange: {
      start: frameToMicros(clip.timelineInFrames),
      duration: frameToMicros(clip.timelineOutFrames - clip.timelineInFrames),
    },
    source_timerange: {
      start: frameToMicros(clip.sourceInFrames),
      duration: frameToMicros(clip.sourceOutFrames - clip.sourceInFrames),
    },
    clip: {
      alpha: 1.0,
      flip: { horizontal: false, vertical: false },
      rotation: 0,
      scale: { x: 1.0, y: 1.0 },
      transform: { x: 0.0, y: 0.0 },
    },
    speed: 1.0,
    volume: 1.0,
    visible: true,
    render_index: renderIndex,
    group_id: "",
    extra_material_refs: [],
  };
}

function audioSegment(
  audio: NodeFlowEditorCutAudio,
  materialId: string,
  renderIndex: number,
): Record<string, unknown> {
  return {
    id: stableUuid(400 + renderIndex),
    material_id: materialId,
    target_timerange: {
      start: frameToMicros(audio.timelineInFrames),
      duration: frameToMicros(audio.timelineOutFrames - audio.timelineInFrames),
    },
    source_timerange: {
      start: frameToMicros(audio.sourceInFrames),
      duration: frameToMicros(audio.sourceOutFrames - audio.sourceInFrames),
    },
    clip: null,
    speed: 1.0,
    volume: audio.volume,
    visible: true,
    render_index: renderIndex,
    group_id: "",
    extra_material_refs: [],
  };
}

function textSegment(
  caption: NodeFlowEditorCutCaption,
  materialId: string,
  renderIndex: number,
): Record<string, unknown> {
  return {
    id: stableUuid(500 + renderIndex),
    material_id: materialId,
    target_timerange: {
      start: frameToMicros(caption.startFrames),
      duration: frameToMicros(caption.endFrames - caption.startFrames),
    },
    source_timerange: {
      start: 0,
      duration: frameToMicros(caption.endFrames - caption.startFrames),
    },
    clip: null,
    speed: 1.0,
    visible: true,
    render_index: renderIndex,
    group_id: "",
    extra_material_refs: [],
  };
}

export function buildNodeFlowCapcutDraft(
  cut: NodeFlowEditorCut,
  options: NodeFlowCapcutDraftOptions = {},
): NodeFlowCapcutDraftFiles {
  const name = options.name?.trim() || "Film";
  const modifiedAtSeconds = options.modifiedAtSeconds ?? 0;

  const videoMaterials: Record<string, unknown>[] = [];
  const audioMaterials: Record<string, unknown>[] = [];
  const textMaterials: Record<string, unknown>[] = [];
  const videoMaterialIds = new Map<string, string>();
  const audioMaterialIds = new Map<string, string>();
  const videoSegments: Record<string, unknown>[] = [];
  const audioSegments: Record<string, unknown>[] = [];
  const textSegments: Record<string, unknown>[] = [];

  cut.clips.forEach((clip, index) => {
    let materialId = videoMaterialIds.get(clip.fileName);
    if (!materialId) {
      materialId = stableUuid(100 + videoMaterials.length);
      const material = videoMaterial(materialId, clip, cut.width, cut.height);
      videoMaterialIds.set(clip.fileName, materialId);
      videoMaterials.push(material);
    }
    videoSegments.push(videoSegment(clip, materialId, index));
  });

  cut.audio.forEach((audio, index) => {
    let materialId = audioMaterialIds.get(audio.fileName);
    if (!materialId) {
      materialId = stableUuid(200 + audioMaterials.length);
      const material = audioMaterial(materialId, audio);
      audioMaterialIds.set(audio.fileName, materialId);
      audioMaterials.push(material);
    }
    audioSegments.push(audioSegment(audio, materialId, index));
  });

  cut.captions.forEach((caption, index) => {
    const materialId = stableUuid(600 + index);
    textMaterials.push(textMaterial(materialId, caption.text));
    textSegments.push(textSegment(caption, materialId, index));
  });

  const tracks: Record<string, unknown>[] = [];
  if (videoSegments.length > 0) {
    tracks.push({ id: stableUuid(700), type: "video", name: "", segments: videoSegments });
  }
  if (textSegments.length > 0) {
    tracks.push({ id: stableUuid(701), type: "text", name: "", segments: textSegments });
  }
  if (audioSegments.length > 0) {
    tracks.push({ id: stableUuid(702), type: "audio", name: "", segments: audioSegments });
  }

  const draftContent = {
    id: stableUuid(800),
    name,
    duration: frameToMicros(cut.totalFrames),
    fps: cut.frameRate,
    canvas_config: { width: cut.width, height: cut.height, ratio: "16:9" },
    platform: { app_source: "cc", app_version: "9.0.0", os: "mac" },
    last_modified_platform: { app_source: "cc", app_version: "9.0.0", os: "mac" },
    tracks,
    materials: {
      videos: videoMaterials,
      audios: audioMaterials,
      texts: textMaterials,
      stickers: [],
      video_effects: [],
      material_animations: [],
      transitions: [],
      masks: [],
      common_masks: [],
      canvases: [],
      speeds: [],
      audio_fades: [],
      placeholder_infos: [],
      vocal_separations: [],
    },
    free_render_index_mode_on: false,
  };

  const draftMetaInfo = {
    draft_fold_path: "",
    draft_id: stableUuid(801),
    draft_name: name,
    draft_root_path: "",
    draft_removable_storage_device: "",
    tm_draft_create: modifiedAtSeconds,
    tm_draft_modified: modifiedAtSeconds,
    tm_duration: frameToMicros(cut.totalFrames),
  };

  return {
    draftContentJson: JSON.stringify(draftContent, null, 2),
    draftMetaInfoJson: JSON.stringify(draftMetaInfo, null, 2),
  };
}
