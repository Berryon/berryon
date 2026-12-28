import type { NodeFlowDocument, NodeFlowPinColor } from "@repo/shared";
import { useRef } from "react";
import { useTranslation } from "react-i18next";
import { groupNodeFlowPins, nextPinnedNodeId } from "@/lib/node-flow-pins";
import "./pin-badge.css";

const PIN_COLOR_LABEL_KEYS = {
  yellow: "pin.colorYellow",
  blue: "pin.colorBlue",
  green: "pin.colorGreen",
  pink: "pin.colorPink",
  purple: "pin.colorPurple",
  orange: "pin.colorOrange",
} as const satisfies Record<NodeFlowPinColor, string>;

export interface NodeFlowPinsProps {
  document: NodeFlowDocument;
  editor: { setNodePin: (nodeId: string, color: NodeFlowPinColor | null) => boolean };
  onLocate: (nodeId: string) => void;
}

/**
 * Compact overview bar for pinned nodes (OR13): one chip per used pin color with a color dot and
 * the pinned node count. Clicking a chip cycles through that color's pinned nodes via `onLocate`.
 * Renders nothing when no node is pinned.
 */
export function NodeFlowPins({ document, onLocate }: NodeFlowPinsProps) {
  const { t } = useTranslation("nodeFlow");
  // Last located node per color lives only in the overview bar, so cycles survive re-renders.
  const lastLocated = useRef<Partial<Record<NodeFlowPinColor, string>>>({});
  const groups = groupNodeFlowPins(document.nodes);
  if (groups.length === 0) return null;
  const locateNext = (color: NodeFlowPinColor) => {
    const next = nextPinnedNodeId(document.nodes, color, lastLocated.current[color] ?? null);
    if (!next) return;
    lastLocated.current[color] = next;
    onLocate(next);
  };
  return (
    <div
      className="absolute bottom-20 left-3 z-20 flex gap-1 rounded-full border border-border/80 bg-popover/75 p-1 backdrop-blur-md nodrag nopan nowheel"
      role="toolbar"
      aria-label={t("pin.label")}
    >
      {groups.map((group) => {
        const label = `${t(PIN_COLOR_LABEL_KEYS[group.color])} · ${t("pin.locate")} · ${t(
          "pin.pinnedCount",
          { count: group.count },
        )}`;
        return (
          <button
            key={group.color}
            type="button"
            className="flex h-7 items-center gap-1 rounded-full px-2 text-xs hover:bg-accent"
            aria-label={label}
            title={label}
            onClick={() => locateNext(group.color)}
          >
            <span
              className={`nf-pin-${group.color} size-2 rounded-full bg-(--nf-pin-color)`}
              data-color={group.color}
              aria-hidden
            />
            <span>{group.count}</span>
          </button>
        );
      })}
    </div>
  );
}
