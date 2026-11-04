import type { NodeFlowTemplateTypeCounts } from "@/lib/node-flow-builtin-templates";
import { FlowIcon, type FlowIconName } from "./reference-icons";

const PREVIEW_TYPES = [
  ["image", "node-image"],
  ["video", "node-video"],
  ["text", "node-text"],
  ["audio", "node-audio"],
] as const satisfies readonly [keyof NodeFlowTemplateTypeCounts, FlowIconName][];

export interface NodeFlowTemplateTypePreviewProps {
  counts: NodeFlowTemplateTypeCounts;
  labels: Record<keyof NodeFlowTemplateTypeCounts, string>;
  ariaLabel: string;
}

/** Comma-free summary such as `图片 ×2 · 文本 ×1` for aria labels and tests. */
export function formatNodeFlowTemplateTypeSummary(
  counts: NodeFlowTemplateTypeCounts,
  labels: Record<keyof NodeFlowTemplateTypeCounts, string>,
): string {
  return PREVIEW_TYPES.filter(([type]) => counts[type] > 0)
    .map(([type]) => `${labels[type]} ×${counts[type]}`)
    .join(" · ");
}

/** Type-composition preview chips shown on public template cards. */
export function NodeFlowTemplateTypePreview({
  counts,
  labels,
  ariaLabel,
}: NodeFlowTemplateTypePreviewProps) {
  const shown = PREVIEW_TYPES.filter(([type]) => counts[type] > 0);
  if (shown.length === 0) return null;
  return (
    <span className="mt-1 flex flex-wrap items-center gap-1" role="img" aria-label={ariaLabel}>
      {shown.map(([type, icon]) => (
        <span
          key={type}
          className="inline-flex items-center gap-1 rounded-full border border-border px-2 py-0.5 text-[11px] text-muted-foreground"
          title={labels[type]}
        >
          <FlowIcon name={icon} aria-hidden className="size-3" />
          {counts[type]}
        </span>
      ))}
    </span>
  );
}
