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
import { useNodeFlowUI } from "./context";
import { FlowIcon } from "./flow-icons";

const NodeFlowEdge = memo(function NodeFlowEdge(props: EdgeProps) {
  const { t } = useTranslation("nodeFlow");
  const ui = useNodeFlowUI();
  const strokeWidth = useStore((state) => {
    const zoom = state.transform[2];
    if (zoom >= 1) return 3;
    if (zoom >= 0.5) return 2.5;
    return 2;
  });
  const [edgeHovered, setEdgeHovered] = useState(false);
  const [buttonHovered, setButtonHovered] = useState(false);
  const hovered = edgeHovered || buttonHovered;
  const relatedSelected = useStore(
    (state) =>
      !!state.nodeLookup.get(props.source)?.selected ||
      !!state.nodeLookup.get(props.target)?.selected,
  );
  const [path, x, y] = getBezierPath(props);
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: Hover reveals the keyboard-focusable edge delete control.
    <g
      className="nf-edge"
      onMouseEnter={() => setEdgeHovered(true)}
      onMouseLeave={() => setEdgeHovered(false)}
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
        <EdgeCutButton
          edgeId={props.id}
          x={x}
          y={y}
          visible={hovered || Boolean(props.selected)}
          disabled={ui.disabled}
          label={t("removeConnection")}
          onEnter={() => setButtonHovered(true)}
          onLeave={() => setButtonHovered(false)}
          onDelete={ui.onDeleteEdge}
        />
      )}
    </g>
  );
});

const EdgeCutButton = memo(function EdgeCutButton({
  edgeId,
  x,
  y,
  visible,
  disabled,
  label,
  onEnter,
  onLeave,
  onDelete,
}: {
  edgeId: string;
  x: number;
  y: number;
  visible: boolean;
  disabled: boolean;
  label: string;
  onEnter: () => void;
  onLeave: () => void;
  onDelete: (id: string) => void;
}) {
  const zoom = useStore((state) => (visible ? state.transform[2] : 1));
  return (
    <EdgeLabelRenderer>
      <button
        type="button"
        tabIndex={visible ? 0 : -1}
        className="nf-edge-cut nodrag nopan"
        aria-label={label}
        style={{
          transform: `translate(-50%,-50%) translate(${x}px,${y}px) scale(${1 / zoom})`,
        }}
        data-visible={visible || undefined}
        disabled={disabled}
        onMouseEnter={onEnter}
        onMouseLeave={onLeave}
        onClick={() => onDelete(edgeId)}
      >
        <FlowIcon name="edge-scissors" />
      </button>
    </EdgeLabelRenderer>
  );
});

export const NODE_FLOW_EDGE_TYPES = { flow: NodeFlowEdge } satisfies EdgeTypes;
