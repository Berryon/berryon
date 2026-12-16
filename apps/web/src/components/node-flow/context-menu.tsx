import * as Menu from "@radix-ui/react-dropdown-menu";
import { NODE_FLOW_PIN_COLORS, type NodeFlowNodePin, type NodeFlowPinColor } from "@repo/shared";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { useTranslation } from "react-i18next";
import { isComposingKey } from "@/lib/ime-keyboard";
import { nextNodeFlowContextMenuIndex } from "@/lib/node-flow-context-menu";
import {
  isNodeFlowContextMenuRowAvailable,
  type NodeFlowContextMenuAvailabilityState,
} from "@/lib/node-flow-context-menu-availability";
import {
  isNodeFlowNativePasteKey,
  isNodeFlowShortcutTarget,
  nodeFlowMenuShortcut,
} from "@/lib/node-flow-keys";
import { useFlowMenuPosition } from "./create-menu-position";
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
  | "upload"
  | "assets"
  | "add"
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
  canDelete?: boolean;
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
  canDelete = true,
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
  const [content, setContent] = useState<HTMLDivElement | null>(null);
  const position = useFlowMenuPosition(point, open ? content : null);
  useLayoutEffect(() => {
    restoreOpeningFocus.current = open;
    if (open) canvasFocus.current = document.activeElement;
  }, [open]);
  const scope = nodeId ? "node" : "pane";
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
    if (!open || !content) return;
    // Focus is restored to the canvas, so Radix's own menu keyboard handling never sees these
    // keys; the capture listener drives the same highlight state the pointer handlers use.
    const handler = (event: KeyboardEvent) => {
      if (
        event.defaultPrevented ||
        isComposingKey(event) ||
        !isNodeFlowShortcutTarget(event.target, content)
      )
        return;
      if (isNodeFlowNativePasteKey(event)) {
        // Leave the key to the browser: its native `paste` event needs no clipboard permission.
        // The canvas ignores paste events while a menu is open, so close it synchronously,
        // before the browser dispatches `paste` for this keystroke.
        if (!event.repeat) flushSync(onClose);
        return;
      }
      const key = event.key;
      const shortcut = nodeFlowMenuShortcut(event);
      if (!shortcut && !["ArrowDown", "ArrowUp", "Enter", "Escape"].includes(key)) return;
      const items = Array.from(
        content.querySelectorAll<HTMLElement>('[role="menuitem"][data-context-action]'),
      );
      const actions = items.map(
        (item) => item.dataset.contextAction as NodeFlowContextAction | undefined,
      );
      const currentIndex = actions.indexOf(shortcut ?? highlighted[scope]);
      const index = currentIndex === -1 ? null : currentIndex;
      if (key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        onClose();
        return;
      }
      if (shortcut || key === "Enter") {
        if (index === null) return;
        event.preventDefault();
        event.stopPropagation();
        if (event.repeat) return;
        const item = items[index];
        if (!item || item.getAttribute("aria-disabled") === "true") return;
        const action = actions[index];
        if (!action) return;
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
      items[next]?.scrollIntoView({ block: "nearest" });
      setHighlighted((current) => ({ ...current, [scope]: action }));
    };
    window.addEventListener("keydown", handler, true);
    return () => window.removeEventListener("keydown", handler, true);
  }, [content, highlighted, onAction, onClose, open, scope]);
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
      data-unavailable={
        (!available && ["delete", "paste", "undo", "redo"].includes(action)) || undefined
      }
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
        key={position ? `${position.x}:${position.y}` : undefined}
        className="nf-menu-point"
        tabIndex={-1}
        style={{ left: position?.x ?? point.x, top: position?.y ?? point.y }}
        aria-label={t("selectionActions")}
      />
      <Menu.Content
        className="nf-menu nf-menu-context nodrag nowheel"
        ref={setContent}
        style={{
          visibility: position ? "visible" : "hidden",
          transformOrigin: position?.transformOrigin,
        }}
        align="start"
        side="bottom"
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
                  <Menu.Group className="nf-menu-context-group">{row("download")}</Menu.Group>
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
              {row("delete", "⌫,del", canDelete)}
              {(nodeType === "image" || canCopyMedia) && (
                <>
                  <Menu.Separator className="nf-menu-separator" />
                  {row("copyMedia")}
                </>
              )}
            </>
          ) : (
            <>
              <Menu.Group className="nf-menu-context-group">
                {row("upload")}
                {row("assets")}
              </Menu.Group>
              <Menu.Separator className="nf-menu-separator" />
              <Menu.Group className="nf-menu-context-group">{row("add")}</Menu.Group>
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
