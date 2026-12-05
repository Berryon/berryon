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
      "Render as a natural 35mm live-action film frame. Grounded directional lighting with believable shadow falloff, restrained color grading, subtle lens depth of field, authentic skin and fabric textures, and fine organic film grain. No glossy CGI sheen.",
    defaultModel: "gpt-image-2.6-flare",
  },
  {
    id: "anime",
    name: "动漫",
    promptSuffix:
      "Render as a hand-drawn feature anime production still. Clean confident ink contours, restrained two-tone cel shading with cool atmospheric shadows, gouache-painted background planes, and believable mature character proportions.",
    defaultModel: "gpt-image-2.6-flare",
  },
  {
    id: "3d-render",
    name: "3D 渲染",
    promptSuffix:
      "Render as a tactile physical-based 3D miniature or stylized feature frame. Sculpted readable silhouettes, soft bounced global illumination, subtle matte subsurface scattering on organic surfaces, and grounded studio materials without waxy plastic gloss.",
    defaultModel: "gpt-image-2.6-flare",
  },
  {
    id: "illustration",
    name: "插画",
    promptSuffix:
      "Render as a cohesive editorial gouache and ink illustration. Confident grouped shapes, restrained harmonious color palette, visible matte brush texture, clear figure-ground hierarchy, and calm negative space.",
    defaultModel: "gpt-image-2.6-flare",
  },
  {
    id: "ink-wash",
    name: "中国风水墨",
    promptSuffix:
      "Render as a traditional East Asian ink-wash painting on textured xuan paper. Expressive wet-on-wet sumi ink diffusion, deliberate dry-brush contours, generous untouched paper negative space, and at most one muted mineral pigment accent.",
    defaultModel: "gpt-image-2.6-flare",
  },
  {
    id: "retro-film",
    name: "复古胶片",
    promptSuffix:
      "Render as a candid 1970s–1980s medium-format analog photograph. Slightly warm amber highlights, muted slate shadows, natural halation around practical light sources, authentic silver-halide grain, and understated wardrobe and set dressing.",
    defaultModel: "gpt-image-2.6-flare",
  },
];

export function getAssetStyle(id: string): AssetStylePreset | undefined {
  return ASSET_STYLES.find((s) => s.id === id);
}
