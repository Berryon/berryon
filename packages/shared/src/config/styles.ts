/**
 * Asset style presets for extract-assets image generation.
 * Each style defines a prompt suffix injected into Claude's extraction prompt
 * and optionally a preferred image generation model.
 */

import type { AIModel } from "../schemas/ai-image";

export interface AssetStylePreset {
  id: string;
  name: string;
  /** Prompt instruction appended to Claude's asset extraction prompt */
  promptSuffix: string;
  /** Preferred image generation model (frontend uses this for generation) */
  defaultModel: AIModel;
}

export const ASSET_STYLES: AssetStylePreset[] = [
  {
    id: "cinematic",
    name: "写实电影",
    promptSuffix:
      "Use a cinematic realistic photography style. Emphasize dramatic lighting, shallow depth of field, film grain, and natural color grading like a Hollywood movie still.",
    defaultModel: "nano-banana-2",
  },
  {
    id: "anime",
    name: "动漫",
    promptSuffix:
      "Use a Japanese anime illustration style. Clean line art, vibrant colors, expressive character designs, and stylized backgrounds typical of high-quality anime productions.",
    defaultModel: "nano-banana-2",
  },
  {
    id: "3d-render",
    name: "3D 渲染",
    promptSuffix:
      "Use a high-quality 3D render style. Clean geometry, soft global illumination, subtle subsurface scattering, and studio-quality materials like Pixar or Blender Cycles output.",
    defaultModel: "nano-banana-2",
  },
  {
    id: "illustration",
    name: "插画",
    promptSuffix:
      "Use a digital illustration style. Painterly brushstrokes, rich textures, warm color palettes, and artistic composition like high-end concept art or children's book illustrations.",
    defaultModel: "nano-banana-2",
  },
  {
    id: "ink-wash",
    name: "中国风水墨",
    promptSuffix:
      "Use a traditional Chinese ink wash painting style. Flowing brushstrokes, monochrome with subtle color accents, negative space, and an ethereal atmospheric quality.",
    defaultModel: "nano-banana-2",
  },
  {
    id: "retro-film",
    name: "复古胶片",
    promptSuffix:
      "Use a vintage analog film photography style. Faded colors, warm highlights, cool shadows, visible film grain, light leaks, and a nostalgic 1970s-80s aesthetic.",
    defaultModel: "nano-banana-2",
  },
];

export const DEFAULT_ASSET_STYLE = ASSET_STYLES[0];

export function getAssetStyle(id: string): AssetStylePreset | undefined {
  return ASSET_STYLES.find((s) => s.id === id);
}
