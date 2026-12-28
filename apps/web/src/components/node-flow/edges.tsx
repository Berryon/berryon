import { ScissorsIcon } from "@phosphor-icons/react";
import {
  BaseEdge,
  EdgeLabelRenderer,
  type EdgeProps,
  type EdgeTypes,
  getBezierPath,
  useStore,
} from "@xyflow/react";
import { memo, useState } from "react";
import { useTranslation } from "react-i18next";
import { zoomStable } from "@/components/canvas/media-label-view";
import { cn } from "@/lib/utils";
import { useOptionalNodeFlowUI } from "./context";

const NodeFlowEdge = memo(function NodeFlowEdge(props: EdgeProps) {
  const { t } = useTranslation("nodeFlow");
  const ui = useOptionalNodeFlowUI();
  const [edgeHovered, setEdgeHovered] = useState(false);
  const [buttonHovered, setButtonHovered] = useState(false);
  const hovered = edgeHovered || buttonHovered;
  const related = useStore(
    (state) =>
      !!state.nodeLookup.get(props.source)?.selected ||
      !!state.nodeLookup.get(props.target)?.selected,
  );
  const [path, x, y] = getBezierPath(props);
  let opacity = 0.2;
  if (hovered) opacity = 0.5;
  if (related || props.selected) opacity = 0.75;
  const visible = hovered || Boolean(props.selected);
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: Hover reveals the keyboard-focusable edge delete control.
    <g onMouseEnter={() => setEdgeHovered(true)} onMouseLeave={() => setEdgeHovered(false)}>
      <BaseEdge
        id={props.id}
        path={path}
        interactionWidth={20}
        style={{
          strokeWidth: zoomStable(1.5),
          stroke: "hsl(var(--foreground))",
          strokeOpacity: opacity,
          transition: "stroke-opacity 150ms",
        }}
      />
      {ui && !props.data?.command && (
        <EdgeLabelRenderer>
          <button
            type="button"
            tabIndex={visible ? 0 : -1}
            className={cn(
              "nodrag nopan absolute grid size-7 place-items-center rounded-full border border-border bg-popover text-muted-foreground transition-opacity hover:text-foreground focus-visible:pointer-events-auto focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              visible ? "pointer-events-auto opacity-100" : "pointer-events-none opacity-0",
            )}
            style={{
              transform: `translate(-50%,-50%) translate(${x}px,${y}px) scale(var(--canvas-inv-zoom, 1))`,
            }}
            aria-label={t("removeConnection")}
            title={t("removeConnection")}
            disabled={ui.disabled}
            onMouseEnter={() => setButtonHovered(true)}
            onMouseLeave={() => setButtonHovered(false)}
            onClick={() => ui.onDeleteEdge(props.id)}
          >
            <ScissorsIcon size={14} aria-hidden />
          </button>
        </EdgeLabelRenderer>
      )}
    </g>
  );
});

export const NODE_FLOW_EDGE_TYPES = { flow: NodeFlowEdge } satisfies EdgeTypes;
