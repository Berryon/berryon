import {
  ArrowClockwiseIcon,
  ArrowCounterClockwiseIcon,
  BoundingBoxIcon,
  ChatCircleIcon,
  ClipboardIcon,
  CopyIcon,
  CopySimpleIcon,
  DownloadSimpleIcon,
  FolderIcon,
  FolderPlusIcon,
  PlusIcon,
  SelectionSlashIcon,
  SquaresFourIcon,
  TrashIcon,
  UploadSimpleIcon,
} from "@phosphor-icons/react";
import type { NodeFlowNodePin } from "@repo/shared";
import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { useTranslation } from "react-i18next";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { isComposingKey } from "@/lib/ime-keyboard";
import {
  isNodeFlowContextMenuRowAvailable,
  type NodeFlowContextMenuAvailabilityState,
} from "@/lib/node-flow-context-menu-availability";
import {
  isNodeFlowNativePasteKey,
  isNodeFlowShortcutTarget,
  nodeFlowMenuShortcut,
} from "@/lib/node-flow-keys";
import { useOptionalNodeFlowUI } from "./context";
export type NodeFlowContextAction =
  | "comment"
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
  | "tidy"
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
  projectId?: string;
  open?: boolean;
  point: { x: number; y: number };
  nodeId?: string;
  nodeType?: "image" | "video" | "audio" | "text";
  canDelete?: boolean;
  canPaste: boolean;
  canUndo: boolean;
  canRedo: boolean;
  canTidy?: boolean;
  hasMedia?: boolean;
  canSave?: boolean;
  canComment?: boolean;
  canCopyMedia?: boolean;
  /** The node context menu can group the current selection (selection length >= 2). */
  canGroup?: boolean;
  /** Group id owning the context node; enables "ungroup" in the node menu. */
  groupedNodeId?: string | null;
  nodePin?: NodeFlowNodePin | null;
  onAction: (action: NodeFlowContextAction) => void;
  onClose: () => void;
}

const commandIcons = {
  comment: ChatCircleIcon,
  copy: CopyIcon,
  duplicate: CopySimpleIcon,
  paste: ClipboardIcon,
  group: BoundingBoxIcon,
  ungroup: SelectionSlashIcon,
  delete: TrashIcon,
  download: DownloadSimpleIcon,
  save: FolderPlusIcon,
  assets: FolderIcon,
  add: PlusIcon,
  tidy: SquaresFourIcon,
  upload: UploadSimpleIcon,
  undo: ArrowCounterClockwiseIcon,
  redo: ArrowClockwiseIcon,
};
type Command = keyof typeof commandIcons;
export function NodeFlowContextMenu(props: NodeFlowContextMenuProps) {
  const { open = true, point, nodeId, onAction, onClose } = props;
  const { t } = useTranslation("nodeFlow");
  const [trigger, setTrigger] = useState<HTMLButtonElement | null>(null);
  const menu = useRef<HTMLDivElement>(null);
  const ui = useOptionalNodeFlowUI();
  const state: NodeFlowContextMenuAvailabilityState = props;
  const available = (action: Command) =>
    isNodeFlowContextMenuRowAvailable(action, state) &&
    (action !== "delete" || props.canDelete !== false);
  const chosen = (...commands: Command[]) => commands.filter(available);
  const primary = nodeId
    ? chosen("comment", "copy", "duplicate", "paste", "group", "ungroup")
    : chosen("add", "upload", "assets");
  const secondary = nodeId ? chosen("save", "download") : chosen("tidy", "paste", "undo", "redo");
  const mod =
    typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform) ? "⌘" : "Ctrl+";
  const shortcuts: Partial<Record<Command, string>> = {
    copy: `${mod}C`,
    paste: `${mod}V`,
    duplicate: `${mod}D`,
    undo: `${mod}Z`,
    redo: `${mod}Shift+Z`,
    delete: "⌫",
  };
  useEffect(() => {
    if (!open) return;
    const handler = (event: KeyboardEvent) => {
      if (
        event.defaultPrevented ||
        isComposingKey(event) ||
        !isNodeFlowShortcutTarget(event.target, menu.current)
      )
        return;
      if (isNodeFlowNativePasteKey(event)) {
        if (!event.repeat) {
          if (
            document.activeElement instanceof HTMLElement &&
            menu.current?.contains(document.activeElement)
          )
            document.activeElement.blur();
          flushSync(onClose);
        }
        return;
      }
      const command = nodeFlowMenuShortcut(event);
      if (!command) return;
      event.preventDefault();
      event.stopPropagation();
      if (event.repeat || !menu.current?.querySelector(`[data-context-action="${command}"]`))
        return;
      onAction(command);
      onClose();
    };
    window.addEventListener("keydown", handler, true);
    return () => window.removeEventListener("keydown", handler, true);
  }, [open, onAction, onClose]);
  const row = (action: Command) => {
    const Icon = commandIcons[action];
    const handoff = ["save", "assets", "add", "comment"].includes(action);
    return (
      <DropdownMenuItem
        key={action}
        data-context-action={action}
        className={
          action === "delete"
            ? "text-[13px] text-destructive focus:text-destructive"
            : "text-[13px]"
        }
        onSelect={handoff ? undefined : () => onAction(action)}
        onSelectAfterClose={handoff ? () => onAction(action) : undefined}
      >
        <Icon />
        {t(`context.${action}`)}
        {shortcuts[action] && <DropdownMenuShortcut>{shortcuts[action]}</DropdownMenuShortcut>}
      </DropdownMenuItem>
    );
  };
  return (
    <DropdownMenu
      handoffScope={props.projectId ?? ui?.projectId}
      open={open}
      modal={false}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
    >
      <DropdownMenuTrigger
        ref={setTrigger}
        tabIndex={-1}
        aria-label={t("selectionActions")}
        className="pointer-events-none fixed size-0 opacity-0"
        style={{ left: point.x, top: point.y }}
      />
      <DropdownMenuContent
        ref={menu}
        align="start"
        sideOffset={0}
        collisionBoundary={trigger?.closest(".node-flow-canvas")}
        collisionPadding={10}
        style={{ zIndex: 300 }}
        className="nodrag nopan nowheel max-h-[var(--radix-dropdown-menu-content-available-height)] w-56 overflow-y-auto motion-reduce:animate-none!"
        onCloseAutoFocus={(event) => event.preventDefault()}
        onEscapeKeyDown={(e) => {
          if (e.repeat) e.preventDefault();
        }}
      >
        {primary.map(row)}
        {secondary.length > 0 && <DropdownMenuSeparator />}
        {secondary.map(row)}
        {available("delete") && (
          <>
            <DropdownMenuSeparator />
            {row("delete")}
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
