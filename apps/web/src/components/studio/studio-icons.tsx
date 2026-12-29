import Alibaba from "@lobehub/icons/es/Alibaba";
import Flux from "@lobehub/icons/es/Flux";
import Google from "@lobehub/icons/es/Google";
import Grok from "@lobehub/icons/es/Grok";
import HappyHorse from "@lobehub/icons/es/HappyHorse";
import Ideogram from "@lobehub/icons/es/Ideogram";
import Kling from "@lobehub/icons/es/Kling";
import Meta from "@lobehub/icons/es/Meta";
import Midjourney from "@lobehub/icons/es/Midjourney";
import Minimax from "@lobehub/icons/es/Minimax";
import NanoBanana from "@lobehub/icons/es/NanoBanana";
import OpenAI from "@lobehub/icons/es/OpenAI";
import Volcengine from "@lobehub/icons/es/Volcengine";
import { Sparkle } from "@phosphor-icons/react";
import type { ComponentType } from "react";
import { cn } from "@/lib/utils";

type FamilyIconComponent = ComponentType<{ size?: number | string; className?: string }>;

function MagiMono({ size = 14, className }: { size?: number | string; className?: string }) {
  return (
    <svg
      aria-hidden="true"
      className={className}
      fill="none"
      height={size}
      viewBox="0 0 24 24"
      width={size}
    >
      <rect height={18} rx={4.5} stroke="currentColor" strokeWidth={1.8} width={18} x={3} y={3} />
      <path
        d="M7.5 16V8.5L12 13L16.5 8.5V16"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={1.8}
      />
    </svg>
  );
}

const MODEL_FAMILY_ICON_MATCHERS: readonly [RegExp, FamilyIconComponent][] = [
  [/^nano-banana/i, NanoBanana],
  [/^(seedream|seedance|doubao)/i, Volcengine],
  [/^flux/i, Flux],
  [/^ideogram/i, Ideogram],
  [/^(gpt|sora)/i, OpenAI],
  [/^midjourney/i, Midjourney],
  [/^veo/i, Google],
  [/^happy-horse/i, HappyHorse],
  [/^muse/i, Meta],
  [/^(happywan|qwen|wan)/i, Alibaba],
  [/^minimax/i, Minimax],
  [/^grok/i, Grok],
  [/^magi/i, MagiMono],
  [/^kling/i, Kling],
];

export function resolveStudioModelFamilyIcon(modelId: string): FamilyIconComponent | null {
  const normalized = modelId.replace(/^catalog-/i, "");
  return MODEL_FAMILY_ICON_MATCHERS.find(([pattern]) => pattern.test(normalized))?.[1] ?? null;
}

export function StudioModelFamilyIcon({
  modelId,
  size = 14,
  className,
}: {
  modelId: string;
  size?: number;
  className?: string;
}) {
  const Icon = resolveStudioModelFamilyIcon(modelId);
  if (!Icon) {
    return (
      <Sparkle aria-hidden={true} size={size} weight="bold" className={cn("shrink-0", className)} />
    );
  }
  return <Icon size={size} className={cn("shrink-0", className)} />;
}
