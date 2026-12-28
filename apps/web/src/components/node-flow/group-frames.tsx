import { DotsThreeIcon, PlayIcon } from "@phosphor-icons/react";
import type { NodeFlowGroup } from "@repo/shared";
import { useReactFlow, useStore, useViewport } from "@xyflow/react";
import {
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { InlineRenameInput } from "@/components/ui/inline-rename-input";
import { getNodeFlowDownloadTargets } from "@/lib/node-flow-download";
import { previewNodeFlowGroupResizeBounds } from "@/lib/node-flow-group-resize";
import { getNodeFlowGroupFrames, type NodeFlowGroupFrame } from "@/lib/node-flow-groups";
import { getNodeFlowSaveTargets } from "@/lib/node-flow-save-targets";
import { cn } from "@/lib/utils";
import { useNodeFlowUI } from "./context";
import { NodeFlowGroupRunningBadge } from "./group-running-badge";
import { useNodeFlowDownload } from "./use-node-flow-download";

const GROUP_CLICK_DRAG_TOLERANCE_PX = 3;
/** The labels of the top row sit above their nodes, inside the frame. */
const TITLE_ROOM = 24;

interface GroupDragState {
  groupId: string;
  pointerId: number;
  startClientX: number;
  startClientY: number;
  /** Viewport zoom captured at pointerdown; screen deltas convert through it once. */
  zoom: number;
  startPositions: Map<string, { x: number; y: number }>;
  dx: number;
  dy: number;
  /** Set once the pointer moved beyond the click tolerance; a click must not move the group. */
  moved: boolean;
}

interface GroupDragOffset {
  groupId: string;
  dx: number;
  dy: number;
}

interface GroupTitleEdit {
  groupId: string;
}

interface GroupResizeState {
  groupId: string;
  pointerId: number;
  startClientX: number;
  startClientY: number;
  zoom: number;
  startWidth: number;
  startHeight: number;
  scaleX: number;
  scaleY: number;
}

interface GroupResizePreview {
  groupId: string;
  scaleX: number;
  scaleY: number;
}

const GROUP_RESIZE_MIN_SCALE = 0.25;
const GROUP_RESIZE_MAX_SCALE = 4;
const GROUP_RESIZE_EPSILON = 0.001;

function clampGroupResizeScale(value: number) {
  return Math.min(GROUP_RESIZE_MAX_SCALE, Math.max(GROUP_RESIZE_MIN_SCALE, value));
}

/**
 * Group frames (OR03/OR05) are drawn in flow coordinates. Only the header handles pointer input.
 * Drag previews via graph.setNodes and commits once via ui.onMoveGroupMembers on release.
 * Title and ungroup use UI callbacks. Member selection only sets local React Flow flags.
 */
export function NodeFlowGroupFrames() {
  const { t } = useTranslation("nodeFlow");
  const ui = useNodeFlowUI();
  const { x, y, zoom } = useViewport();
  const flow = useReactFlow();
  const { downloading, download: downloadGroup } = useNodeFlowDownload();
  const [dragOffset, setDragOffset] = useState<GroupDragOffset | null>(null);
  const [editing, setEditing] = useState<GroupTitleEdit | null>(null);
  const [menuGroupId, setMenuGroupId] = useState<string | null>(null);
  const [resizePreview, setResizePreview] = useState<GroupResizePreview | null>(null);
  const dragRef = useRef<GroupDragState | null>(null);
  const resizeRef = useRef<GroupResizeState | null>(null);
  const frames = useMemo(
    () => getNodeFlowGroupFrames(ui.previewDocument ?? ui.document),
    [ui.document, ui.previewDocument],
  );
  // React Flow keeps selection in its own store; read it as a primitive so frames only re-render
  // when the selected set actually changes.
  const selectedNodeIdsValue = useStore((state) =>
    state.nodes
      .filter((node) => node.selected)
      .map((node) => node.id)
      .join("|"),
  );
  const selectedNodeIds = useMemo(
    () => new Set(selectedNodeIdsValue ? selectedNodeIdsValue.split("|") : []),
    [selectedNodeIdsValue],
  );
  const groupedNodeIds = useMemo(
    () => new Set((ui.document.groups ?? []).flatMap((group) => group.nodeIds)),
    [ui.document.groups],
  );
  useEffect(() => {
    if (!ui.disabled) return;
    setEditing((current) => (current ? null : current));
    setMenuGroupId((current) => (current ? null : current));
  }, [ui.disabled]);
  if (frames.length === 0) return null;

  const findGroup = (groupId: string) => ui.document.groups?.find((group) => group.id === groupId);

  const applyPreview = (drag: GroupDragState) => {
    flow.setNodes((nodes) =>
      nodes.map((node) => {
        const start = drag.startPositions.get(node.id);
        return start ? { ...node, position: { x: start.x + drag.dx, y: start.y + drag.dy } } : node;
      }),
    );
  };

  /** Cancel/failed commit path: put member nodes back at their committed document positions. */
  const restoreMembers = (groupId: string) => {
    const group = findGroup(groupId);
    if (!group) return;
    const positions = new Map(ui.document.nodes.map((node) => [node.id, node.position]));
    flow.setNodes((nodes) =>
      nodes.map((node) => {
        if (!group.nodeIds.includes(node.id)) return node;
        const position = positions.get(node.id);
        return position ? { ...node, position: { ...position } } : node;
      }),
    );
  };

  const startDrag = (frame: NodeFlowGroupFrame, event: ReactPointerEvent<HTMLDivElement>) => {
    if (ui.disabled || dragRef.current || event.button !== 0) return;
    const target = event.target;
    if (target instanceof Element && target.closest("button, input")) return;
    // The title keeps the browser's double-click gesture (rename); its own drag still previews.
    const fromTitle = target instanceof Element && Boolean(target.closest("[data-group-title]"));
    const members = new Set(frame.group.nodeIds);
    const startPositions = new Map(
      flow
        .getNodes()
        .filter((node) => members.has(node.id))
        .map((node) => [node.id, { ...node.position }] as const),
    );
    if (startPositions.size === 0) return;
    dragRef.current = {
      groupId: frame.group.id,
      pointerId: event.pointerId,
      startClientX: event.clientX,
      startClientY: event.clientY,
      zoom: zoom > 0 ? zoom : 1,
      startPositions,
      dx: 0,
      dy: 0,
      moved: false,
    };
    setDragOffset({ groupId: frame.group.id, dx: 0, dy: 0 });
    event.currentTarget.setPointerCapture(event.pointerId);
    if (!fromTitle) event.preventDefault();
    event.stopPropagation();
  };

  const moveDrag = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const screenDx = event.clientX - drag.startClientX;
    const screenDy = event.clientY - drag.startClientY;
    event.preventDefault();
    event.stopPropagation();
    // A real click jitters by a pixel or two; only exceed the screen-pixel tolerance to drag, so
    // click-to-select never commits a 1px move.
    if (!drag.moved && Math.hypot(screenDx, screenDy) <= GROUP_CLICK_DRAG_TOLERANCE_PX) return;
    drag.moved = true;
    const dx = screenDx / drag.zoom;
    const dy = screenDy / drag.zoom;
    if (dx === drag.dx && dy === drag.dy) return;
    drag.dx = dx;
    drag.dy = dy;
    setDragOffset({ groupId: drag.groupId, dx, dy });
    applyPreview(drag);
  };

  const finishDrag = (event: ReactPointerEvent<HTMLDivElement>, cancelled: boolean) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    dragRef.current = null;
    const moved = drag.moved;
    if (cancelled || !moved) {
      if (moved) restoreMembers(drag.groupId);
      // A click (no drag) on the group header selects every member through the controlled
      // selection path, matching Node Flow's frame-click behaviour; dragging still moves the group.
      if (!cancelled) {
        const frame = frames.find((item) => item.group.id === drag.groupId);
        if (frame) ui.onSelectNodes?.(frame.group.nodeIds);
      }
    } else {
      const applied = ui.onMoveGroupMembers?.(drag.groupId, drag.dx, drag.dy) ?? false;
      // The editor commit normally re-renders final positions; a rejected move must not strand
      // the preview at an uncommitted location.
      if (!applied) restoreMembers(drag.groupId);
    }
    setDragOffset((current) => (current?.groupId === drag.groupId ? null : current));
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    event.preventDefault();
    event.stopPropagation();
  };

  const lostCapture = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    dragRef.current = null;
    restoreMembers(drag.groupId);
    setDragOffset((current) => (current?.groupId === drag.groupId ? null : current));
  };

  const startResize = (frame: NodeFlowGroupFrame, event: ReactPointerEvent<HTMLButtonElement>) => {
    if (ui.disabled || !ui.onResizeGroup || resizeRef.current || event.button !== 0) return;
    // Keep keyboard parity: pointerdown normally focuses the button, but preventDefault below
    // would suppress it; focus explicitly so arrow-key resizing works after a click.
    event.currentTarget.focus();
    resizeRef.current = {
      groupId: frame.group.id,
      pointerId: event.pointerId,
      startClientX: event.clientX,
      startClientY: event.clientY,
      zoom: zoom > 0 ? zoom : 1,
      startWidth: Math.max(1, frame.bounds.width),
      startHeight: Math.max(1, frame.bounds.height),
      scaleX: 1,
      scaleY: 1,
    };
    setResizePreview({ groupId: frame.group.id, scaleX: 1, scaleY: 1 });
    event.currentTarget.setPointerCapture(event.pointerId);
    event.preventDefault();
    event.stopPropagation();
  };

  const moveResize = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const resize = resizeRef.current;
    if (!resize || resize.pointerId !== event.pointerId) return;
    event.preventDefault();
    event.stopPropagation();
    const dx = (event.clientX - resize.startClientX) / resize.zoom;
    const dy = (event.clientY - resize.startClientY) / resize.zoom;
    const scaleX = clampGroupResizeScale((resize.startWidth + dx) / resize.startWidth);
    const scaleY = clampGroupResizeScale((resize.startHeight + dy) / resize.startHeight);
    if (scaleX === resize.scaleX && scaleY === resize.scaleY) return;
    resize.scaleX = scaleX;
    resize.scaleY = scaleY;
    setResizePreview({ groupId: resize.groupId, scaleX, scaleY });
  };

  const finishResize = (event: ReactPointerEvent<HTMLButtonElement>, cancelled: boolean) => {
    const resize = resizeRef.current;
    if (!resize || resize.pointerId !== event.pointerId) return;
    resizeRef.current = null;
    setResizePreview(null);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    event.preventDefault();
    event.stopPropagation();
    if (cancelled) return;
    const changed =
      Math.abs(resize.scaleX - 1) > GROUP_RESIZE_EPSILON ||
      Math.abs(resize.scaleY - 1) > GROUP_RESIZE_EPSILON;
    // A single commit per completed gesture; no-op gestures do not create undo steps.
    if (changed) ui.onResizeGroup?.(resize.groupId, resize.scaleX, resize.scaleY);
  };

  const lostResizeCapture = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const resize = resizeRef.current;
    if (!resize || resize.pointerId !== event.pointerId) return;
    resizeRef.current = null;
    setResizePreview(null);
  };

  const resizeFrame = resizePreview
    ? frames.find((frame) => frame.group.id === resizePreview.groupId)
    : undefined;
  const resizePreviewBounds = resizePreview
    ? previewNodeFlowGroupResizeBounds(
        ui.document,
        resizePreview.groupId,
        resizePreview.scaleX,
        resizePreview.scaleY,
      )
    : null;

  const beginTitleEdit = (group: NodeFlowGroup) => {
    if (ui.disabled || !ui.onRenameGroup) return;
    setEditing({ groupId: group.id });
  };

  const selectMembers = (group: NodeFlowGroup) => {
    if (ui.disabled) return;
    // Controlled path when available (keeps the selection ring/toolbars and edge clearing in sync);
    // store-only fallback remains for non-app contexts without the callback.
    if (ui.onSelectNodes) {
      ui.onSelectNodes(group.nodeIds);
      return;
    }
    flow.setNodes((nodes) =>
      nodes.map((node) => ({ ...node, selected: group.nodeIds.includes(node.id) })),
    );
  };

  const layer = {
    transform: `translate(${x}px, ${y}px) scale(${zoom})`,
    "--canvas-inv-zoom": Math.min(4, 1 / zoom),
  } as CSSProperties;
  return (
    <div className="pointer-events-none absolute inset-0 z-[5] origin-top-left" style={layer}>
      {frames.map((frame) => {
        const { group, bounds } = frame;
        const offset = dragOffset?.groupId === group.id ? dragOffset : null;
        const menuOpen = menuGroupId === group.id;
        const editingTitle = editing?.groupId === group.id;
        const resizing = resizePreview?.groupId === group.id;
        const progress = ui.groupExecutionProgress?.[group.id];
        const raised = menuOpen || editingTitle || resizing;
        const canRename = !ui.disabled && Boolean(ui.onRenameGroup);
        // Add: selected nodes that belong to no group (this group included). Remove: current
        // members that are part of the canvas selection.
        const canAdd =
          Boolean(ui.onAddGroupMembers) &&
          [...selectedNodeIds].some((nodeId) => !groupedNodeIds.has(nodeId));
        const canRemove =
          Boolean(ui.onRemoveGroupMembers) &&
          [...selectedNodeIds].some((nodeId) => group.nodeIds.includes(nodeId));
        const canSave =
          Boolean(ui.onSaveNodes) && getNodeFlowSaveTargets(ui.document, group.nodeIds).length > 0;
        const canDownload =
          !downloading && getNodeFlowDownloadTargets(ui.document, group.nodeIds).length > 0;
        return (
          <fieldset
            key={group.id}
            aria-label={group.title}
            className={cn(
              "group/frame pointer-events-none absolute m-0 min-w-0 rounded-2xl border border-border bg-foreground/[0.03] p-0",
              raised && "z-[2]",
              offset && "border-foreground/40",
            )}
            data-group-id={group.id}
            data-dragging={offset !== null || undefined}
            data-resizing={resizing || undefined}
            style={{
              left: bounds.x,
              top: bounds.y - TITLE_ROOM,
              width: bounds.width,
              height: bounds.height + TITLE_ROOM,
              ...(offset && { transform: `translate(${offset.dx}px, ${offset.dy}px)` }),
            }}
          >
            <div
              role="toolbar"
              aria-label={group.title}
              className="group/header pointer-events-auto absolute bottom-full left-0 flex h-8 max-w-[min(100%*var(--canvas-zoom,1),360px)] origin-bottom-left cursor-grab touch-none select-none items-center gap-1 whitespace-nowrap px-0.5 text-muted-foreground text-xs data-[dragging]:cursor-grabbing"
              style={{ transform: "scale(var(--canvas-inv-zoom, 1))" }}
              data-dragging={offset !== null || undefined}
              onPointerDown={(event) => startDrag(frame, event)}
              onPointerMove={moveDrag}
              onPointerUp={(event) => finishDrag(event, false)}
              onPointerCancel={(event) => finishDrag(event, true)}
              onLostPointerCapture={lostCapture}
              onDoubleClick={(event) => {
                if (event.target instanceof Element && event.target.closest("button, input"))
                  return;
                beginTitleEdit(group);
              }}
            >
              {editingTitle ? (
                <InlineRenameInput
                  key={group.id}
                  name={group.title}
                  label={t("selection.groupTitlePlaceholder")}
                  maxLength={120}
                  className="h-6 w-40 rounded-md border border-border bg-background px-1.5 text-foreground text-xs outline-none focus-visible:ring-1 focus-visible:ring-ring"
                  onRename={(title) => ui.onRenameGroup?.(group.id, title)}
                  onDone={() => setEditing(null)}
                />
              ) : (
                // biome-ignore lint/a11y/useSemanticElements: the title stays draggable; a real button would be excluded from header drag (double-click/Enter still renames)
                <span
                  data-group-title=""
                  className="min-w-0 truncate rounded px-0.5 text-foreground/80 outline-none focus-visible:ring-1 focus-visible:ring-ring"
                  role="button"
                  tabIndex={canRename ? 0 : -1}
                  aria-disabled={!canRename || undefined}
                  title={group.title}
                  onKeyDown={(event) => {
                    if (event.key !== "Enter") return;
                    event.preventDefault();
                    event.stopPropagation();
                    beginTitleEdit(group);
                  }}
                >
                  {group.title}
                </span>
              )}
              <NodeFlowGroupRunningBadge progress={progress} />
              {/* biome-ignore lint/a11y/noStaticElementInteractions: menu events bubble here through the portal and must not drag the group. */}
              <div
                onPointerDown={(event) => event.stopPropagation()}
                onPointerUp={(event) => event.stopPropagation()}
                onDoubleClick={(event) => event.stopPropagation()}
                className={cn(
                  "flex shrink-0 items-center transition-opacity",
                  !raised &&
                    "opacity-0 focus-within:opacity-100 group-hover/header:opacity-100 [@media(pointer:coarse)]:opacity-100",
                )}
              >
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="size-7"
                  aria-label={t("groupExecution.title")}
                  title={t("groupExecution.title")}
                  disabled={ui.disabled || !ui.onOpenGroupExecution || editingTitle}
                  onClick={(event) => {
                    event.stopPropagation();
                    ui.onOpenGroupExecution?.(group.id);
                  }}
                >
                  <PlayIcon className="size-4" aria-hidden />
                </Button>
                <DropdownMenu
                  modal={false}
                  handoffScope={group.id}
                  open={menuOpen}
                  onOpenChange={(next) => setMenuGroupId(next ? group.id : null)}
                >
                  <DropdownMenuTrigger asChild>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="size-7"
                      aria-label={t("p1.tools.more")}
                      title={t("p1.tools.more")}
                      disabled={ui.disabled}
                    >
                      <DotsThreeIcon className="size-4" aria-hidden />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start" className="nodrag nopan nowheel min-w-44">
                    {canRename && (
                      <DropdownMenuItem onSelectAfterClose={() => beginTitleEdit(group)}>
                        {t("selection.groupRename")}
                      </DropdownMenuItem>
                    )}
                    <DropdownMenuItem onSelect={() => selectMembers(group)}>
                      {t("selection.groupSelectMembers")}
                    </DropdownMenuItem>
                    {canAdd && (
                      <DropdownMenuItem onSelect={() => ui.onAddGroupMembers?.(group.id)}>
                        {t("selection.groupAddMembers")}
                      </DropdownMenuItem>
                    )}
                    {canRemove && (
                      <DropdownMenuItem onSelect={() => ui.onRemoveGroupMembers?.(group.id)}>
                        {t("selection.groupRemoveMembers")}
                      </DropdownMenuItem>
                    )}
                    <DropdownMenuSeparator />
                    {canSave && (
                      <DropdownMenuItem onSelect={() => ui.onSaveNodes(group.nodeIds)}>
                        {t("selection.save")}
                      </DropdownMenuItem>
                    )}
                    {canDownload && (
                      <DropdownMenuItem onSelect={() => void downloadGroup(group.nodeIds)}>
                        {t("selection.download")}
                      </DropdownMenuItem>
                    )}
                    {ui.onSaveGroupTemplate && (
                      <DropdownMenuItem onSelect={() => ui.onSaveGroupTemplate?.(group.id)}>
                        {t("selection.groupSaveTemplate")}
                      </DropdownMenuItem>
                    )}
                    {ui.onUngroupGroup && (
                      <DropdownMenuItem onSelect={() => ui.onUngroupGroup?.(group.id)}>
                        {t("selection.ungroup")}
                      </DropdownMenuItem>
                    )}
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            </div>
            <button
              type="button"
              className="group/resize pointer-events-auto absolute right-0 bottom-0 grid size-6 origin-bottom-right cursor-nwse-resize touch-none place-items-end p-1.5 outline-none disabled:hidden"
              style={{ transform: "scale(var(--canvas-inv-zoom, 1))" }}
              aria-label={t("selection.groupResize")}
              title={t("selection.groupResize")}
              disabled={ui.disabled || !ui.onResizeGroup}
              onPointerDown={(event) => startResize(frame, event)}
              onPointerMove={moveResize}
              onPointerUp={(event) => finishResize(event, false)}
              onPointerCancel={(event) => finishResize(event, true)}
              onLostPointerCapture={lostResizeCapture}
              onKeyDown={(event) => {
                // Keyboard parity for the pointer resize handle: one 5% step per arrow press
                // (Shift accelerates to 15%), one editor commit per key step (undoable),
                // clamped by the resize helper.
                const grow = event.key === "ArrowRight" || event.key === "ArrowDown";
                const shrink = event.key === "ArrowLeft" || event.key === "ArrowUp";
                if (!grow && !shrink) return;
                if (ui.disabled || !ui.onResizeGroup) return;
                event.preventDefault();
                event.stopPropagation();
                const delta = event.shiftKey ? 0.15 : 0.05;
                const step = grow ? 1 + delta : 1 / (1 + delta);
                const horizontal = event.key === "ArrowRight" || event.key === "ArrowLeft";
                ui.onResizeGroup(group.id, horizontal ? step : 1, horizontal ? 1 : step);
              }}
            >
              <span className="block size-2 rounded-br-sm border-foreground/35 border-r-2 border-b-2 transition-colors group-hover/resize:border-foreground group-focus-visible/resize:border-foreground" />
            </button>
          </fieldset>
        );
      })}
      {resizePreview && resizeFrame && resizePreviewBounds && (
        <div
          className="pointer-events-none absolute z-[3] rounded-2xl border border-foreground/50 border-dashed"
          aria-hidden
          style={{
            left: resizePreviewBounds.x,
            top: resizePreviewBounds.y - TITLE_ROOM,
            width: resizePreviewBounds.width,
            height: resizePreviewBounds.height + TITLE_ROOM,
          }}
        />
      )}
    </div>
  );
}
