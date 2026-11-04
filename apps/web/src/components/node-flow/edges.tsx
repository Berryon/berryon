import {
  BaseEdge,
  EdgeLabelRenderer,
  type EdgeProps,
  type EdgeTypes,
  getBezierPath,
  useStore,
  useViewport,
} from "@xyflow/react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useNodeFlowUI } from "./context";
import { FlowIcon } from "./reference-icons";

function NodeFlowEdge(props: EdgeProps) {
  const { t } = useTranslation("nodeFlow");
  const ui = useNodeFlowUI();
  const { zoom } = useViewport();
  const [hovered, setHovered] = useState(false);
  const relatedSelected = useStore(
    (state) =>
      !!state.nodeLookup.get(props.source)?.selected ||
      !!state.nodeLookup.get(props.target)?.selected,
  );
  const [path, x, y] = getBezierPath(props);
  let strokeWidth = 2;
  if (zoom >= 0.5) strokeWidth = 2.5;
  if (zoom >= 1) strokeWidth = 3;
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: Hover reveals the keyboard-focusable edge delete control.
    <g
      className="nf-edge"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      <BaseEdge
        id={props.id}
        path={path}
        interactionWidth={20}
        style={{
          strokeWidth,
          stroke:
            relatedSelected || props.selected ? "rgba(255,255,255,.565)" : "rgba(255,255,255,.376)",
          strokeOpacity: relatedSelected || props.selected ? 1 : 0.6,
        }}
      />
      {!props.data?.command && (
        <EdgeLabelRenderer>
          <button
            type="button"
            tabIndex={hovered || props.selected ? 0 : -1}
            className="nf-edge-cut nodrag nopan"
            aria-label={t("removeConnection")}
            style={{
              transform: `translate(-50%,-50%) translate(${x}px,${y}px) scale(${1 / zoom})`,
            }}
            data-visible={hovered || props.selected || undefined}
            disabled={ui.disabled}
            onMouseEnter={() => setHovered(true)}
            onMouseLeave={() => setHovered(false)}
            onClick={() => ui.onDeleteEdge(props.id)}
          >
            <FlowIcon name="edge-scissors" />
          </button>
        </EdgeLabelRenderer>
      )}
    </g>
  );
}
export const NODE_FLOW_EDGE_TYPES = { flow: NodeFlowEdge } satisfies EdgeTypes;
