import { PlusIcon } from "@phosphor-icons/react";
import { Handle, Position, useStore } from "@xyflow/react";
import { type CSSProperties, useRef } from "react";
import { useTranslation } from "react-i18next";
import { resolveNodeFlowBranchSourceIds } from "@/lib/node-flow-branch";
import { cn } from "@/lib/utils";
import { useNodeFlowUI } from "./context";

const HANDLE: CSSProperties = { border: 0, background: "transparent" };

export function NodeFlowPort({
  id,
  direction,
  locked,
}: {
  id: string;
  direction: "input" | "output";
  locked: boolean;
}) {
  const { t } = useTranslation("nodeFlow");
  const ui = useNodeFlowUI();
  const pointerStart = useRef({ x: 0, y: 0 });
  const selectedIdsValue = useStore((state) =>
    state.nodes
      .filter((node) => node.selected)
      .map((node) => node.id)
      .join("|"),
  );
  const branchSources = useRef<string[] | null>(null);
  const selectedIds = selectedIdsValue ? selectedIdsValue.split("|") : [];
  const selected = selectedIds.includes(id);
  const readBranchSources = () => resolveNodeFlowBranchSourceIds(id, selectedIds);
  const input = direction === "input";
  return (
    <Handle
      type={input ? "target" : "source"}
      position={input ? Position.Left : Position.Right}
      id={direction}
      isConnectable={!locked}
      style={HANDLE}
    >
      <button
        type="button"
        tabIndex={selected ? 0 : -1}
        className={cn(
          "nodrag nopan group/port absolute top-1/2 flex h-10 w-9 cursor-crosshair items-center justify-center outline-none",
          input ? "right-1/2" : "left-1/2",
        )}
        style={{
          transform: "translateY(-50%) scale(var(--canvas-inv-zoom, 1))",
          transformOrigin: input ? "right center" : "left center",
        }}
        disabled={locked}
        aria-label={t(input ? "inputPort" : "outputPort")}
        aria-haspopup="menu"
        onPointerDown={(event) => {
          pointerStart.current = { x: event.clientX, y: event.clientY };
          branchSources.current = readBranchSources();
        }}
        onClick={(event) => {
          event.stopPropagation();
          if (
            event.detail !== 0 &&
            Math.hypot(
              event.clientX - pointerStart.current.x,
              event.clientY - pointerStart.current.y,
            ) > 4
          ) {
            branchSources.current = null;
            return;
          }
          let point = { x: event.clientX, y: event.clientY };
          if (event.detail === 0) {
            const bounds = event.currentTarget.getBoundingClientRect();
            point = { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 };
          }
          const sources =
            event.detail === 0
              ? readBranchSources()
              : (branchSources.current ?? readBranchSources());
          branchSources.current = null;
          ui.onOpenCreateMenu(point, sources, direction);
        }}
      >
        <span
          className={cn(
            "nf-port-dot grid size-6 place-items-center rounded-full border border-border bg-popover text-muted-foreground opacity-0 transition duration-150 ease-out",
            "group-hover/port:border-foreground/40 group-hover/port:text-foreground group-focus-visible/port:opacity-100 group-focus-visible/port:ring-2 group-focus-visible/port:ring-ring",
            locked && "invisible",
          )}
        >
          <PlusIcon size={13} aria-hidden />
        </span>
      </button>
    </Handle>
  );
}
