import type { NodeFlowTemplatePreview } from "@/lib/node-flow-template-preview";

const TYPE_FILLS = {
  image: "#8fb8ff",
  video: "#c6a2ff",
  text: "#ffd08a",
  audio: "#8fe3c0",
  playlist: "#b7e08a",
} as const;

export interface NodeFlowTemplateLayoutPreviewProps {
  preview: NodeFlowTemplatePreview;
  label: string;
}

/** Tiny SVG layout thumbnail for a public template card (positions only, no media). */
export function NodeFlowTemplateLayoutPreview({
  preview,
  label,
}: NodeFlowTemplateLayoutPreviewProps) {
  if (preview.nodes.length === 0) return null;
  return (
    <svg
      viewBox="0 0 100 64"
      role="img"
      aria-label={label}
      className="size-full"
      preserveAspectRatio="xMidYMid meet"
    >
      {preview.edges.map((edge) => (
        <line
          key={edge.id}
          x1={edge.x1}
          y1={edge.y1}
          x2={edge.x2}
          y2={edge.y2}
          stroke="rgb(255 255 255 / 35%)"
          strokeWidth={1}
        />
      ))}
      {preview.nodes.map((node) => (
        <rect
          key={node.id}
          x={node.x}
          y={node.y}
          width={node.width}
          height={node.height}
          rx={1.5}
          fill={TYPE_FILLS[node.type]}
          opacity={0.85}
        />
      ))}
    </svg>
  );
}
