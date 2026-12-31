/**
 * Model icon configuration. User-facing UI should key off model families; the
 * optional provider fallback is only for internal models without an override.
 */

import Alibaba from "@lobehub/icons/es/Alibaba";
import Flux from "@lobehub/icons/es/Flux";
import Google from "@lobehub/icons/es/Google";
import Grok from "@lobehub/icons/es/Grok";
import Ideogram from "@lobehub/icons/es/Ideogram";
import Kling from "@lobehub/icons/es/Kling";
import Meta from "@lobehub/icons/es/Meta";
import Midjourney from "@lobehub/icons/es/Midjourney";
import Minimax from "@lobehub/icons/es/Minimax";
import NanoBanana from "@lobehub/icons/es/NanoBanana";
import OpenAI from "@lobehub/icons/es/OpenAI";
import PixVerse from "@lobehub/icons/es/PixVerse";
import Volcengine from "@lobehub/icons/es/Volcengine";
import {
  type AIModel,
  type BuiltInVideoModel,
  getCatalogVideoModel,
  isCatalogVideoModelId,
} from "@repo/shared";
import { type ComponentType, createElement } from "react";

interface IconSet {
  Mono: ComponentType<{ size?: number | string; className?: string }>;
  Color: ComponentType<{ size?: number | string; className?: string }>;
}

const DEFAULT_MODEL_ICON: IconSet = { Mono: Google, Color: Google.Color };

/** Berryon monogram. Sand.ai is not in the icon set, and this is not their logo. */
function MagiMark({ className, size = 24 }: { className?: string; size?: number | string }) {
  return createElement(
    "svg",
    { "aria-hidden": true, className, height: size, viewBox: "0 0 24 24", width: size },
    createElement("rect", {
      fill: "currentColor",
      height: 18,
      rx: 4,
      width: 18,
      x: 3,
      y: 3,
    }),
    createElement(
      "text",
      {
        fill: "var(--background, #fff)",
        fontFamily: "ui-sans-serif, system-ui, sans-serif",
        fontSize: 8,
        fontWeight: 700,
        textAnchor: "middle",
        x: 12,
        y: 15.5,
      },
      "M2",
    ),
  );
}

// Model-specific overrides (when a model's icon differs from its provider)
const MODEL_ICONS: Record<string, IconSet> = {
  "muse-image-2": { Mono: Meta, Color: Meta.Color },
  "flux-3.1-image": { Mono: Flux, Color: Flux },
  "flux-3.1-image-fast": { Mono: Flux, Color: Flux },
  "nano-banana-3": { Mono: NanoBanana, Color: NanoBanana.Color },
  "nano-banana-2.1": { Mono: NanoBanana, Color: NanoBanana.Color },
  "nano-banana-2": { Mono: NanoBanana, Color: NanoBanana.Color },
  "nano-banana-pro": { Mono: NanoBanana, Color: NanoBanana.Color },
  "seedream-4.5": { Mono: Volcengine, Color: Volcengine.Color },
  "seedream-5-lite": { Mono: Volcengine, Color: Volcengine.Color },
  "seedream-5-pro": { Mono: Volcengine, Color: Volcengine.Color },
  "seedream-5.5": { Mono: Volcengine, Color: Volcengine.Color },
  "flux-2-pro": { Mono: Flux, Color: Flux },
  "flux-3-image": { Mono: Flux, Color: Flux },
  "flux-3-image-klein": { Mono: Flux, Color: Flux },
  "ideogram-4.5": { Mono: Ideogram, Color: Ideogram },
  "gpt-image-1.5": { Mono: OpenAI, Color: OpenAI },
  "gpt-image-2.5-flare": { Mono: OpenAI, Color: OpenAI },
  "gpt-image-2.5-sunburst": { Mono: OpenAI, Color: OpenAI },
  "gpt-image-2.6-flare": { Mono: OpenAI, Color: OpenAI },
  "gpt-image-2.6-sunburst": { Mono: OpenAI, Color: OpenAI },
  "gpt-image-2": { Mono: OpenAI, Color: OpenAI },
  "midjourney-v8.2": { Mono: Midjourney, Color: Midjourney },
  "midjourney-v8.1": { Mono: Midjourney, Color: Midjourney },
  "midjourney-v7": { Mono: Midjourney, Color: Midjourney },
  "veo-3.1-fast-generate-preview": { Mono: Google, Color: Google.Color },
  "veo-3.1-generate-preview": { Mono: Google, Color: Google.Color },
  "happy-horse": { Mono: Alibaba, Color: Alibaba.Color },
  "muse-video-2": { Mono: Meta, Color: Meta.Color },
  "muse-video-2-fast": { Mono: Meta, Color: Meta.Color },
  happywan: { Mono: Alibaba, Color: Alibaba.Color },
  "happywan-prime": { Mono: Alibaba, Color: Alibaba.Color },
  "minimax-h3": { Mono: Minimax, Color: Minimax.Color },
  "grok-imagine-video-1.5": { Mono: Grok, Color: Grok },
  "magi-2": { Mono: MagiMark, Color: MagiMark },
  "kling-v4.5-preview": { Mono: Kling, Color: Kling.Color },
  "kling-v3-pro": { Mono: Kling, Color: Kling.Color },
  "kling-v4-long-image": { Mono: Kling, Color: Kling.Color },
  "kling-v4-image": { Mono: Kling, Color: Kling.Color },
  "seedance-v1.5-pro": { Mono: Volcengine, Color: Volcengine.Color },
  "seedance-2.6": { Mono: Volcengine, Color: Volcengine.Color },
  "pixverse-v7": { Mono: PixVerse, Color: PixVerse.Color },
  "seedance-2.6-flash": { Mono: Volcengine, Color: Volcengine.Color },
  "seedance-2.5": { Mono: Volcengine, Color: Volcengine.Color },
  "seedance-2-5-flash": { Mono: Volcengine, Color: Volcengine.Color },
  "seedance-2.0": { Mono: Volcengine, Color: Volcengine.Color },
  "seedance-2.0-fast": { Mono: Volcengine, Color: Volcengine.Color },
} satisfies Record<AIModel | BuiltInVideoModel, IconSet>;

const CATALOG_ICON_PREFIXES: readonly [RegExp, IconSet][] = [
  [/^(seedance|seedream|doubao)/i, { Mono: Volcengine, Color: Volcengine.Color }],
  [/^veo/i, { Mono: Google, Color: Google.Color }],
  [/^kling/i, { Mono: Kling, Color: Kling.Color }],
  [/^(happywan|happy-horse|happywan-prime|qwen|wan)/i, { Mono: Alibaba, Color: Alibaba.Color }],
  [/^minimax/i, { Mono: Minimax, Color: Minimax.Color }],
  [/^grok/i, { Mono: Grok, Color: Grok }],
  [/^magi/i, { Mono: MagiMark, Color: MagiMark }],
  [/^muse/i, { Mono: Meta, Color: Meta.Color }],
  [/^(sora|gpt)/i, { Mono: OpenAI, Color: OpenAI }],
  [/^midjourney/i, { Mono: Midjourney, Color: Midjourney }],
  [/^flux/i, { Mono: Flux, Color: Flux }],
  [/^ideogram/i, { Mono: Ideogram, Color: Ideogram }],
];

function getCatalogModelIcon(modelId: string): IconSet | undefined {
  if (!isCatalogVideoModelId(modelId)) return undefined;
  let upstream: string | undefined;
  try {
    upstream = getCatalogVideoModel(modelId)?.upstreamModel;
  } catch {
    upstream = undefined;
  }
  const hint = upstream ?? modelId.replace(/^catalog-/, "");
  return CATALOG_ICON_PREFIXES.find(([pattern]) => pattern.test(hint))?.[1] ?? DEFAULT_MODEL_ICON;
}

/**
 * Get the icon component for a model.
 * Checks model-specific overrides first, then catalog upstream aliases, then the safe fallback.
 */
export function getModelIcon(modelId: string, _provider?: string): IconSet {
  return MODEL_ICONS[modelId] ?? getCatalogModelIcon(modelId) ?? DEFAULT_MODEL_ICON;
}
