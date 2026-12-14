import {
  FloppyDiskIcon,
  PencilSimpleIcon,
  PlayIcon,
  SelectionIcon,
  UsersThreeIcon,
  XIcon,
} from "@phosphor-icons/react";
import { NODE_FLOW_GROUP_COLORS, type NodeFlowGroup } from "@repo/shared";
import { useReactFlow, useStore, useViewport } from "@xyflow/react";
import {
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useTranslation } from "react-i18next";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { isComposingKey } from "@/lib/ime-keyboard";
import { getNodeFlowDownloadTargets } from "@/lib/node-flow-download";
import { previewNodeFlowGroupResizeBounds } from "@/lib/node-flow-group-resize";
import { getNodeFlowGroupFrames, type NodeFlowGroupFrame } from "@/lib/node-flow-groups";
import { getNodeFlowSaveTargets } from "@/lib/node-flow-save-targets";
import { useNodeFlowUI } from "./context";
import { NodeFlowGroupRunningBadge } from "./group-running-badge";
import { useNodeFlowDownload } from "./use-node-flow-download";
import "./group-frames.css";

const GROUP_CLICK_DRAG_TOLERANCE_PX = 3;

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
  title: string;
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
 * Viewport-layer group frames for document-level node groups (matrix OR03/OR05).
 *
 * Frames are read-only chrome drawn in flow coordinates on top of the flow surface. The frame body
 * never takes pointer input; only the header drags the whole group (visual preview through
 * `graph.setNodes`, committed once through `ui.onMoveGroupMembers` on pointerup). Title/color edits
 * commit through `ui.onRenameGroup` / `ui.onRecolorGroup`, ungroup through `ui.onUngroupGroup`, and
 * member selection only touches React Flow's local `selected` flags — never the document.
 */
export function NodeFlowGroupFrames() {
  const { t } = useTranslation("nodeFlow");
  const ui = useNodeFlowUI();
  const { x, y, zoom } = useViewport();
  const flow = useReactFlow();
  const { downloading, download: downloadGroup } = useNodeFlowDownload();
  const [dragOffset, setDragOffset] = useState<GroupDragOffset | null>(null);
  const [editing, setEditing] = useState<GroupTitleEdit | null>(null);
  const [paletteGroupId, setPaletteGroupId] = useState<string | null>(null);
  const [membersMenuGroupId, setMembersMenuGroupId] = useState<string | null>(null);
  const [resizePreview, setResizePreview] = useState<GroupResizePreview | null>(null);
  const dragRef = useRef<GroupDragState | null>(null);
  const resizeRef = useRef<GroupResizeState | null>(null);
  const titleInputRef = useRef<HTMLInputElement | null>(null);
  const frames = useMemo(() => getNodeFlowGroupFrames(ui.document), [ui.document]);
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
    if (!paletteGroupId) return;
    const closePalette = (event: PointerEvent) => {
      const target = event.target;
      if (target instanceof Element && target.closest(".nf-group-colors, .nf-group-color-toggle")) {
        return;
      }
      setPaletteGroupId(null);
    };
    document.addEventListener("pointerdown", closePalette, true);
    return () => document.removeEventListener("pointerdown", closePalette, true);
  }, [paletteGroupId]);
  useEffect(() => {
    if (!ui.disabled) return;
    setEditing((current) => (current ? null : current));
    setPaletteGroupId((current) => (current ? null : current));
    setMembersMenuGroupId((current) => (current ? null : current));
  }, [ui.disabled]);
  const editingGroupId = editing?.groupId ?? null;
  useEffect(() => {
    if (!editingGroupId) return;
    // Focus once per edited group. A changing ref callback or a per-render effect would re-select
    // the whole title on every keystroke and make multi-character typing replace itself.
    const element = titleInputRef.current;
    if (!element) return;
    element.focus();
    element.select();
  }, [editingGroupId]);
  if (frames.length === 0) return null;

  const findGroup = (groupId: string) => ui.document.groups?.find((group) => group.id === groupId);

  const colorLabel = (color: NodeFlowGroup["color"]) =>
    t(`selection.groupColor${color.charAt(0).toUpperCase()}${color.slice(1)}`);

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
    if (
      target instanceof Element &&
      target.closest("button, input, .nf-group-colors, .nf-group-resize-handle")
    )
      return;
    // The title keeps the browser's double-click gesture (rename); its own drag still previews.
    const fromTitle = target instanceof Element && Boolean(target.closest(".nf-group-title"));
    const members = new Set(frame.group.nodeIds);
    const startPositions = new Map(
      flow
        .getNodes()
        .filter((node) => members.has(node.id))
        .map((node) => [node.id, { ...node.position }] as const),
    );
    if (startPositions.size === 0) return;
    setPaletteGroupId(null);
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
    setPaletteGroupId(null);
    setEditing({ groupId: group.id, title: group.title });
  };

  const finishTitleEdit = (mode: "commit" | "cancel") => {
    const current = editing;
    if (!current) return;
    setEditing(null);
    if (mode === "cancel") return;
    const title = current.title.trim();
    if (title) ui.onRenameGroup?.(current.groupId, title);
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

  const ungroup = (frame: NodeFlowGroupFrame, event: ReactMouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    if (ui.disabled || !ui.onUngroupGroup) return;
    ui.onUngroupGroup(frame.group.id);
  };

  return (
    <div
      className="nf-group-layer"
      style={{ transform: `translate(${x}px, ${y}px) scale(${zoom})` }}
    >
      {frames.map((frame) => {
        const offset = dragOffset?.groupId === frame.group.id ? dragOffset : null;
        const dragging = offset !== null;
        const paletteOpen = paletteGroupId === frame.group.id;
        const membersMenuOpen = membersMenuGroupId === frame.group.id;
        const editingTitle = editing?.groupId === frame.group.id;
        // Add: selected nodes that belong to no group (this group included). Remove: current
        // members that are part of the canvas selection.
        const addMemberCount = [...selectedNodeIds].filter(
          (nodeId) => !groupedNodeIds.has(nodeId),
        ).length;
        const removeMemberCount = [...selectedNodeIds].filter((nodeId) =>
          frame.group.nodeIds.includes(nodeId),
        ).length;
        const resizing = resizePreview?.groupId === frame.group.id;
        return (
          <fieldset
            key={frame.group.id}
            aria-label={frame.group.title}
            className="nf-group-frame"
            data-color={frame.group.color}
            data-group-id={frame.group.id}
            data-dragging={dragging || undefined}
            data-resizing={resizing || undefined}
            data-active={paletteOpen || membersMenuOpen || editingTitle || resizing || undefined}
            style={{
              left: frame.bounds.x,
              top: frame.bounds.y,
              width: frame.bounds.width,
              height: frame.bounds.height,
              ...(offset ? { transform: `translate(${offset.dx}px, ${offset.dy}px)` } : undefined),
            }}
          >
            <div
              role="toolbar"
              aria-label={frame.group.title}
              className="nf-group-header"
              data-dragging={dragging || undefined}
              onPointerDown={(event) => startDrag(frame, event)}
              onPointerMove={moveDrag}
              onPointerUp={(event) => finishDrag(event, false)}
              onPointerCancel={(event) => finishDrag(event, true)}
              onLostPointerCapture={lostCapture}
              onDoubleClick={(event) => {
                if (
                  event.target instanceof Element &&
                  event.target.closest("button, input, .nf-group-colors")
                ) {
                  return;
                }
                beginTitleEdit(frame.group);
              }}
            >
              {editingTitle ? (
                <input
                  className="nf-group-title-input"
                  aria-label={t("selection.groupTitlePlaceholder")}
                  value={editing.title}
                  ref={titleInputRef}
                  maxLength={120}
                  spellCheck={false}
                  onPointerDown={(event) => event.stopPropagation()}
                  onClick={(event) => event.stopPropagation()}
                  onDoubleClick={(event) => event.stopPropagation()}
                  onChange={(event) =>
                    setEditing((current) =>
                      current ? { ...current, title: event.target.value } : current,
                    )
                  }
                  onKeyDown={(event) => {
                    event.stopPropagation();
                    if (isComposingKey(event.nativeEvent)) return;
                    if (event.key === "Enter") {
                      event.preventDefault();
                      finishTitleEdit("commit");
                    } else if (event.key === "Escape") {
                      event.preventDefault();
                      finishTitleEdit("cancel");
                    }
                  }}
                  onBlur={() => finishTitleEdit("commit")}
                />
              ) : (
                // biome-ignore lint/a11y/useSemanticElements: the title stays draggable; a real button would be excluded from header drag (double-click/Enter still renames)
                <span
                  className="nf-group-title"
                  role="button"
                  tabIndex={ui.disabled || !ui.onRenameGroup ? -1 : 0}
                  aria-disabled={ui.disabled || !ui.onRenameGroup || undefined}
                  title={frame.group.title}
                  onKeyDown={(event) => {
                    if (event.key !== "Enter") return;
                    event.preventDefault();
                    event.stopPropagation();
                    beginTitleEdit(frame.group);
                  }}
                >
                  {frame.group.title}
                </span>
              )}
              <NodeFlowGroupRunningBadge progress={ui.groupExecutionProgress?.[frame.group.id]} />
              <button
                type="button"
                className="nf-group-action"
                aria-label={t("groupExecution.title")}
                title={t("groupExecution.title")}
                disabled={ui.disabled || !ui.onOpenGroupExecution || editingTitle}
                onPointerDown={(event) => event.stopPropagation()}
                onClick={(event) => {
                  event.stopPropagation();
                  ui.onOpenGroupExecution?.(frame.group.id);
                }}
              >
                <PlayIcon aria-hidden />
              </button>
              <button
                type="button"
                className="nf-group-action"
                aria-label={t("selection.groupRename")}
                title={t("selection.groupRename")}
                disabled={ui.disabled || !ui.onRenameGroup || editingTitle}
                onPointerDown={(event) => event.stopPropagation()}
                onClick={(event) => {
                  event.stopPropagation();
                  beginTitleEdit(frame.group);
                }}
              >
                <PencilSimpleIcon aria-hidden />
              </button>
              <button
                type="button"
                className="nf-group-action nf-group-color-toggle"
                data-color={frame.group.color}
                aria-label={t("selection.groupColor")}
                title={t("selection.groupColor")}
                aria-expanded={paletteOpen}
                disabled={ui.disabled || !ui.onRecolorGroup}
                onPointerDown={(event) => event.stopPropagation()}
                onClick={(event) => {
                  event.stopPropagation();
                  setPaletteGroupId(paletteOpen ? null : frame.group.id);
                }}
              />
              {paletteOpen && (
                <div className="nf-group-colors" onPointerDown={(event) => event.stopPropagation()}>
                  {NODE_FLOW_GROUP_COLORS.map((color) => (
                    <button
                      key={color}
                      type="button"
                      className="nf-group-color-dot"
                      data-color={color}
                      aria-label={colorLabel(color)}
                      aria-pressed={frame.group.color === color}
                      disabled={ui.disabled || !ui.onRecolorGroup}
                      onPointerDown={(event) => event.stopPropagation()}
                      onClick={(event) => {
                        event.stopPropagation();
                        ui.onRecolorGroup?.(frame.group.id, color);
                        setPaletteGroupId(null);
                      }}
                    />
                  ))}
                </div>
              )}
              <button
                type="button"
                className="nf-group-action"
                aria-label={t("selection.groupSelectMembers")}
                title={t("selection.groupSelectMembers")}
                disabled={ui.disabled}
                onPointerDown={(event) => event.stopPropagation()}
                onClick={(event) => {
                  event.stopPropagation();
                  selectMembers(frame.group);
                }}
              >
                <SelectionIcon aria-hidden />
              </button>
              <DropdownMenu
                open={membersMenuOpen}
                onOpenChange={(next) => setMembersMenuGroupId(next ? frame.group.id : null)}
              >
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    className="nf-group-action"
                    aria-label={t("selection.groupMembers")}
                    title={t("selection.groupMembers")}
                    disabled={ui.disabled || (!ui.onAddGroupMembers && !ui.onRemoveGroupMembers)}
                    onPointerDown={(event) => event.stopPropagation()}
                  >
                    <UsersThreeIcon aria-hidden />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent
                  align="start"
                  sideOffset={6}
                  className="nf-group-members-menu nodrag nopan nowheel"
                >
                  <DropdownMenuItem
                    disabled={ui.disabled || !ui.onAddGroupMembers || addMemberCount === 0}
                    onSelect={() => {
                      setMembersMenuGroupId(null);
                      ui.onAddGroupMembers?.(frame.group.id);
                    }}
                  >
                    {t("selection.groupAddMembers")}
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    disabled={ui.disabled || !ui.onRemoveGroupMembers || removeMemberCount === 0}
                    onSelect={() => {
                      setMembersMenuGroupId(null);
                      ui.onRemoveGroupMembers?.(frame.group.id);
                    }}
                  >
                    {t("selection.groupRemoveMembers")}
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    disabled={
                      ui.disabled ||
                      !ui.onSaveNodes ||
                      frame.group.nodeIds.length === 0 ||
                      getNodeFlowSaveTargets(ui.document, frame.group.nodeIds).length === 0
                    }
                    onSelect={() => {
                      setMembersMenuGroupId(null);
                      ui.onSaveNodes?.(frame.group.nodeIds);
                    }}
                  >
                    {t("selection.save")}
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    disabled={
                      ui.disabled ||
                      downloading ||
                      getNodeFlowDownloadTargets(ui.document, frame.group.nodeIds).length === 0
                    }
                    onSelect={() => {
                      setMembersMenuGroupId(null);
                      void downloadGroup(frame.group.nodeIds);
                    }}
                  >
                    {t("selection.download")}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
              <button
                type="button"
                className="nf-group-action"
                aria-label={t("selection.groupSaveTemplate")}
                title={t("selection.groupSaveTemplate")}
                disabled={ui.disabled || !ui.onSaveGroupTemplate}
                onPointerDown={(event) => event.stopPropagation()}
                onClick={(event) => {
                  event.stopPropagation();
                  ui.onSaveGroupTemplate?.(frame.group.id);
                }}
              >
                <FloppyDiskIcon aria-hidden />
              </button>
              <button
                type="button"
                className="nf-group-ungroup"
                aria-label={t("selection.ungroup")}
                title={t("selection.ungroup")}
                disabled={ui.disabled || !ui.onUngroupGroup}
                onPointerDown={(event) => event.stopPropagation()}
                onClick={(event) => ungroup(frame, event)}
              >
                <XIcon aria-hidden />
              </button>
            </div>
            <button
              type="button"
              className="nf-group-resize-handle"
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
                ui.onResizeGroup(frame.group.id, horizontal ? step : 1, horizontal ? 1 : step);
              }}
            />
          </fieldset>
        );
      })}
      {resizePreview && resizeFrame && resizePreviewBounds && (
        <div
          className="nf-group-resize-preview"
          data-color={resizeFrame.group.color}
          aria-hidden
          style={{
            left: resizePreviewBounds.x,
            top: resizePreviewBounds.y,
            width: resizePreviewBounds.width,
            height: resizePreviewBounds.height,
          }}
        />
      )}
    </div>
  );
}
