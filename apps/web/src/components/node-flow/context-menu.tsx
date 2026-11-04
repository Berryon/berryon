import * as Menu from "@radix-ui/react-dropdown-menu";
import { NODE_FLOW_PIN_COLORS, type NodeFlowNodePin, type NodeFlowPinColor } from "@repo/shared";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { nextNodeFlowContextMenuIndex } from "@/lib/node-flow-context-menu";
import {
  isNodeFlowContextMenuRowAvailable,
  type NodeFlowContextMenuAvailabilityState,
} from "@/lib/node-flow-context-menu-availability";
import "./workbench.css";
import "./context-menu.css";
import "./pin-badge.css";

export type NodeFlowContextAction =
  | "copy"
  | "paste"
  | "duplicate"
  | "group"
  | "ungroup"
  | "delete"
  | "save"
  | "copyMedia"
  | "download"
  | "applyHistory"
  | "feedback"
  | "upload"
  | "assets"
  | "add"
  | "tools"
  | "undo"
  | "redo"
  | "pin-yellow"
  | "pin-blue"
  | "pin-green"
  | "pin-pink"
  | "pin-purple"
  | "pin-orange"
  | "pin-clear";
export interface NodeFlowContextMenuProps {
  open?: boolean;
  point: { x: number; y: number };
  nodeId?: string;
  nodeType?: "image" | "video" | "audio" | "text";
  canPaste: boolean;
  canUndo: boolean;
  canRedo: boolean;
  hasMedia?: boolean;
  canSave?: boolean;
  canCopyMedia?: boolean;
  /** The node context menu can group the current selection (selection length >= 2). */
  canGroup?: boolean;
  /** Group id owning the context node; enables "ungroup" in the node menu. */
  groupedNodeId?: string | null;
  /** Persisted pin of the context node; the matching color row renders the active check. */
  nodePin?: NodeFlowNodePin | null;
  onAction: (action: NodeFlowContextAction) => void;
  onClose: () => void;
}

export function NodeFlowContextMenu({
  open = true,
  point,
  nodeId,
  nodeType,
  canPaste,
  canUndo,
  canRedo,
  hasMedia = false,
  canSave = false,
  canCopyMedia = false,
  canGroup = false,
  groupedNodeId = null,
  nodePin = null,
  onAction,
  onClose,
}: NodeFlowContextMenuProps) {
  const { t } = useTranslation("nodeFlow");
  const [highlighted, setHighlighted] = useState<Record<"node" | "pane", NodeFlowContextAction>>({
    node: "save",
    pane: "upload",
  });
  const canvasFocus = useRef<Element | null>(null);
  const restoreOpeningFocus = useRef(false);
  const [viewport, setViewport] = useState({ width: 0, height: 0 });
  useLayoutEffect(() => {
    const updateViewport = () =>
      setViewport({ width: window.innerWidth, height: window.innerHeight });
    updateViewport();
    window.addEventListener("resize", updateViewport);
    return () => window.removeEventListener("resize", updateViewport);
  }, []);
  useLayoutEffect(() => {
    restoreOpeningFocus.current = open;
    if (open) canvasFocus.current = document.activeElement;
  }, [open]);
  const scope = nodeId ? "node" : "pane";
  const flipX = point.x + 240 > viewport.width;
  // The node menu gained the pin group and group/ungroup rows; keep it on screen by estimating
  // its full height (two 44px rows added to the previous 660/500 estimates).
  const flipY = point.y + (nodeId ? (hasMedia ? 748 : 588) : 300) > viewport.height;
  const highlight = (action: NodeFlowContextAction) =>
    setHighlighted((current) =>
      current[scope] === action ? current : { ...current, [scope]: action },
    );
  const pinRow = (action: NodeFlowContextAction, label: string, color?: NodeFlowPinColor) => {
    // The clear row has no color; only a real color can be the persisted pin. Keeping the row
    // state purely visual means the row still dispatches its frozen `pin-*` action when clicked.
    const active = color !== undefined && color === nodePin?.color;
    return (
      <Menu.Item
        key={action}
        className="nf-menu-context-row nf-menu-pin-row"
        data-context-action={action}
        data-context-highlighted={highlighted[scope] === action || undefined}
        data-pin-color={color}
        data-pin-active={active ? "true" : undefined}
        aria-current={active ? "true" : undefined}
        onPointerMove={(event) => {
          event.preventDefault();
          highlight(action);
        }}
        onPointerLeave={(event) => event.preventDefault()}
        onFocus={() => highlight(action)}
        onSelect={() => {
          onAction(action);
          onClose();
        }}
      >
        {color && <span className={`nf-pin-swatch nf-pin-${color}`} aria-hidden="true" />}
        {label}
        {active && (
          <span className="nf-menu-pin-check" aria-hidden="true">
            ✓
          </span>
        )}
      </Menu.Item>
    );
  };
  const pinColorLabel = (color: NodeFlowPinColor) =>
    t(`pin.color${color[0].toUpperCase()}${color.slice(1)}`);
  useEffect(() => {
    if (!open) return;
    // Focus is restored to the canvas, so Radix's own menu keyboard handling never sees these
    // keys; the capture listener drives the same highlight state the pointer handlers use.
    const handler = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return;
      const key = event.key;
      if (key !== "ArrowDown" && key !== "ArrowUp" && key !== "Enter" && key !== "Escape") return;
      const items = Array.from(
        document.querySelectorAll<HTMLElement>(
          '.nf-menu-context [role="menuitem"][data-context-action]',
        ),
      );
      const actions = items.map(
        (item) => item.dataset.contextAction as NodeFlowContextAction | undefined,
      );
      const currentIndex = actions.indexOf(highlighted[scope]);
      const index = currentIndex === -1 ? null : currentIndex;
      if (key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        onClose();
        return;
      }
      if (key === "Enter") {
        if (index === null) return;
        const item = items[index];
        if (!item || item.getAttribute("aria-disabled") === "true") return;
        const action = actions[index];
        if (!action) return;
        event.preventDefault();
        event.stopPropagation();
        onAction(action);
        onClose();
        return;
      }
      const next = nextNodeFlowContextMenuIndex(
        {
          count: items.length,
          current: index,
          available: items.map((item) => item.getAttribute("aria-disabled") !== "true"),
        },
        key === "ArrowDown" ? 1 : -1,
      );
      if (next === null) return;
      const action = actions[next];
      if (!action) return;
      event.preventDefault();
      event.stopPropagation();
      setHighlighted((current) => ({ ...current, [scope]: action }));
    };
    window.addEventListener("keydown", handler, true);
    return () => window.removeEventListener("keydown", handler, true);
  }, [highlighted, onAction, onClose, open, scope]);
  const availabilityState: NodeFlowContextMenuAvailabilityState = {
    nodeId,
    nodeType,
    hasMedia,
    canSave,
    canCopyMedia,
    canPaste,
    canGroup,
    groupedNodeId,
    canUndo,
    canRedo,
  };
  const row = (
    action: NodeFlowContextAction,
    shortcut?: string,
    available = isNodeFlowContextMenuRowAvailable(action, availabilityState),
  ) => (
    <Menu.Item
      key={action}
      className="nf-menu-context-row"
      aria-disabled={!available}
      data-context-action={action}
      data-context-highlighted={highlighted[scope] === action || undefined}
      data-unavailable={(!available && ["paste", "undo", "redo"].includes(action)) || undefined}
      onPointerMove={(event) => {
        // Reference context menus retain canvas focus and remember the hovered command.
        event.preventDefault();
        highlight(action);
      }}
      onPointerLeave={(event) => event.preventDefault()}
      onFocus={() => highlight(action)}
      onSelect={(event) => {
        if (!available) return event.preventDefault();
        onAction(action);
        onClose();
      }}
    >
      {t(`context.${action}`)}
      {shortcut && <span className="nf-menu-shortcut">{shortcut}</span>}
    </Menu.Item>
  );
  return (
    <Menu.Root
      open={open}
      modal={false}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <Menu.Trigger
        className="nf-menu-point"
        tabIndex={-1}
        style={{ left: point.x, top: point.y }}
        aria-label={t("selectionActions")}
      />
      <Menu.Content
        className="nf-menu nf-menu-context nodrag nowheel"
        data-flip-x={flipX || undefined}
        data-flip-y={flipY || undefined}
        align={flipX ? "end" : "start"}
        side={flipY ? "top" : "bottom"}
        avoidCollisions={false}
        sideOffset={0}
        onFocusCapture={(event) => {
          if (!restoreOpeningFocus.current || event.target !== event.currentTarget) return;
          restoreOpeningFocus.current = false;
          const content = event.currentTarget;
          const target = canvasFocus.current;
          // Restore after Radix finishes its capture bookkeeping, including Tab's start point.
          queueMicrotask(() => {
            if (!content.isConnected || content.dataset.state !== "open") return;
            if (target === document.body) {
              const body = document.body;
              const previous = body.getAttribute("tabindex");
              body.setAttribute("tabindex", "-1");
              body.focus({ preventScroll: true });
              if (previous === null) body.removeAttribute("tabindex");
              else body.setAttribute("tabindex", previous);
            } else if (target instanceof HTMLElement || target instanceof SVGElement) {
              target.focus({ preventScroll: true });
            }
            if (document.activeElement === content) content.blur();
          });
        }}
        onFocusOutside={(event) => event.preventDefault()}
        onCloseAutoFocus={(event) => event.preventDefault()}
      >
        <div className="nf-menu-context-content">
          {nodeId ? (
            <>
              {row("save")}
              {hasMedia && (
                <>
                  <Menu.Separator className="nf-menu-separator" />
                  <Menu.Group className="nf-menu-context-group">
                    {row("applyHistory")}
                    {row("download")}
                  </Menu.Group>
                  <Menu.Separator className="nf-menu-separator" />
                </>
              )}
              <Menu.Group className="nf-menu-context-group">
                {row("copy", "⌘C")}
                {row("paste", "⌘V")}
                {row("duplicate")}
                {row("group")}
                {row("ungroup")}
              </Menu.Group>
              <Menu.Separator className="nf-menu-separator" />
              <Menu.Label className="nf-menu-pin-label">{t("pin.label")}</Menu.Label>
              <div className="nf-menu-pin-grid">
                {NODE_FLOW_PIN_COLORS.map((color) =>
                  pinRow(`pin-${color}`, pinColorLabel(color), color),
                )}
              </div>
              {pinRow("pin-clear", t("pin.clear"))}
              <Menu.Separator className="nf-menu-separator" />
              {row("delete", "⌫,del")}
              {(nodeType === "image" || canCopyMedia) && (
                <>
                  <Menu.Separator className="nf-menu-separator" />
                  {row("copyMedia")}
                </>
              )}
              <Menu.Separator className="nf-menu-separator" />
              {row("feedback")}
            </>
          ) : (
            <>
              <Menu.Group className="nf-menu-context-group">
                {row("upload")}
                {row("assets")}
              </Menu.Group>
              <Menu.Separator className="nf-menu-separator" />
              <Menu.Group className="nf-menu-context-group">
                {row("add")}
                {row("tools")}
              </Menu.Group>
              <Menu.Separator className="nf-menu-separator" />
              <Menu.Group className="nf-menu-context-group">
                {row("undo", "⌘Z")}
                {row("redo", "⇧⌘Z")}
              </Menu.Group>
              <Menu.Separator className="nf-menu-separator" />
              {row("paste", "⌘V")}
            </>
          )}
        </div>
      </Menu.Content>
    </Menu.Root>
  );
}
