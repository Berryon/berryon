import type {
  NodeFlowDocument,
  NodeFlowGroupColor,
  NodeFlowImageDraft,
  NodeFlowMedia,
  NodeFlowNode,
  NodeFlowPinColor,
} from "@repo/shared";
import {
  type Edge,
  type EdgeChange,
  type NodeChange,
  useEdgesState,
  useNodesState,
  useReactFlow,
  type XYPosition,
} from "@xyflow/react";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { env } from "@/env";
import { isComposingKey } from "@/lib/ime-keyboard";
import {
  canConnectNodeFlow,
  createNodeFlowNode,
  editIdleNodeFlow,
  getNodeFlowNodeSize,
  isNodeFlowNodeLocked,
} from "@/lib/node-flow";
import { computeNodeFlowLayout } from "@/lib/node-flow-auto-layout";
import {
  copyNodeFlowSelection,
  moveNodeFlowNodes,
  removeNodeFlowSelectionPruned,
  resizeNodeFlowNodes,
} from "@/lib/node-flow-editor-actions";
import {
  createNodeFlowGroup,
  moveNodeFlowGroupMembers,
  removeNodeFlowGroup,
  updateNodeFlowGroup,
} from "@/lib/node-flow-groups";
import { createNodeFlowHistory } from "@/lib/node-flow-history";
import {
  applyNodeFlowImageDraftEdit,
  mergeNodeFlowImageDraftPatch,
  withNodeFlowImageNegativePrompt,
} from "@/lib/node-flow-image-edit";
import {
  createNodeFlowImagePreferences,
  type NodeFlowImagePreferencePatch,
} from "@/lib/node-flow-image-preferences";
import {
  getNodeFlowImageDraftSettings,
  isNodeFlowImageGenerationValid,
} from "@/lib/node-flow-image-settings";
import { isNodeFlowShortcutTarget } from "@/lib/node-flow-keys";
import type { NodeFlowAutoLayoutMode } from "@/lib/node-flow-layout-types";
import {
  findFreeNodeFlowPosition,
  placeBesideNodeFlowNode,
  settleNodeFlowLayout,
} from "@/lib/node-flow-placement";
import { addNodeFlowPlaylistClips } from "@/lib/node-flow-playlist";
import { tidyNodeFlowDocument } from "@/lib/node-flow-tidy";
import { syncNodeFlowVideoEdges } from "@/lib/node-flow-video-settings";
import { SELF_HOST_IMAGE_MODEL, selfHostVideoDraft } from "@/lib/video-starters";
import {
  createNodeFlowPasteSequence,
  getNodeFlowDuplicatePosition,
  parseNodeFlowClipboard,
  serializeNodeFlowClipboard,
  snapNodeFlowPoint,
} from "./node-flow-clipboard";
import { createNodeFlowImageNodeInserter } from "./node-flow-image-insert";
import {
  type CommandEditorNode,
  type DisplayNode,
  type EditorNode,
  retainNodeFlowExits,
  syncNodeFlowNodeDimensions,
} from "./node-flow-node-presence";
import { createNodeFlowResultActions } from "./node-flow-result-actions";
import { createNodeFlowPreviewEdges, syncNodeFlowEdgeSelection } from "./node-flow-selection";
import type { useNodeFlow } from "./use-node-flow";

type FlowController = ReturnType<typeof useNodeFlow>;
export type CreateMenu = {
  point: XYPosition;
  worldAnchor?: XYPosition;
  fromPort?: boolean;
  sourceIds: string[];
  nodeId?: string;
  kind?: "add" | "node" | "pane";
  variant?: "canvas" | "output" | "input";
  direction?: "input" | "output";
};

export function useNodeFlowEditor(
  flow: FlowController,
  paused = false,
  drawnNodes: NodeFlowDocument["nodes"] = flow.document.nodes,
) {
  const { t } = useTranslation("nodeFlow");
  const graph = useReactFlow();
  const [nodes, setNodes, onNodesChange] = useNodesState<EditorNode>(
    drawnNodes.map((node) => ({
      id: node.id,
      type: node.type,
      position: node.position,
      ...getNodeFlowNodeSize(node),
      data: { displayNode: node },
    })),
  );
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>(
    flow.document.edges.map((edge) => ({ ...edge, sourceHandle: "output", targetHandle: "input" })),
  );
  const [menu, setMenuState] = useState<CreateMenu | null>(null);
  const [command, setCommand] = useState<CommandEditorNode | null>(null);
  const [snapToGrid, setSnapToGrid] = useState(true);
  const [clipboardText, setClipboardText] = useState<string | null>(null);
  const [pasteSequence] = useState(createNodeFlowPasteSequence);
  const [history] = useState(createNodeFlowHistory);
  const historyEpoch = useRef(flow.historyEpoch);
  if (historyEpoch.current !== flow.historyEpoch) {
    history.reset();
    historyEpoch.current = flow.historyEpoch;
  }
  const [imagePreferences] = useState(() => {
    const defaultModel = env.VITE_SELF_HOST_MODE ? SELF_HOST_IMAGE_MODEL : undefined;
    try {
      return createNodeFlowImagePreferences(window.localStorage, defaultModel);
    } catch {
      return createNodeFlowImagePreferences(undefined, defaultModel);
    }
  });
  const [, refreshImagePreferences] = useState(0);
  const pendingSelection = useRef<Set<string> | null>(null);
  const pointer = useRef<XYPosition | null>(null);
  const current = useRef(flow.document);
  current.current = flow.document;
  history.sync(flow.document);
  const { onLayoutSettled } = flow;
  useLayoutEffect(() => {
    if (!onLayoutSettled) return;
    onLayoutSettled.current = history.absorbLayout;
    return () => {
      onLayoutSettled.current = null;
    };
  }, [history, onLayoutSettled]);

  const setMenu = useCallback(
    (next: CreateMenu | null) => {
      if (
        next?.kind === "add" &&
        (next.variant === "canvas" || next.variant === "input" || next.variant === "output")
      ) {
        const worldAnchor =
          next.worldAnchor ??
          snapNodeFlowPoint(
            graph.screenToFlowPosition(next.point, { snapToGrid: false }),
            snapToGrid,
          );
        setCommand({
          id: `command-${crypto.randomUUID()}`,
          type: "command",
          position: worldAnchor,
          width: 1,
          height: 1,
          data: {},
          draggable: false,
          selectable: false,
          connectable: false,
          focusable: false,
          deletable: false,
          zIndex: 1000,
          style: { pointerEvents: "none" },
        });
        setMenuState({ ...next, worldAnchor });
        if (next.variant === "input" || next.variant === "output")
          setNodes((previous) =>
            previous.map((node) =>
              next.sourceIds.includes(node.id) ? { ...node, selected: false } : node,
            ),
          );
      } else {
        setCommand(null);
        setMenuState(next);
      }
    },
    [graph, setNodes, snapToGrid],
  );
  const displayedNodes = useMemo<DisplayNode[]>(
    () => (command ? [...nodes, command] : nodes),
    [command, nodes],
  );
  const displayedEdges = useMemo(() => {
    if (!command || !menu || menu.sourceIds.length === 0) return edges;
    return [...edges, ...createNodeFlowPreviewEdges(command.id, menu)];
  }, [command, edges, menu]);
  useLayoutEffect(() => {
    const selected = pendingSelection.current;
    pendingSelection.current = null;
    if (selected) setEdges((previous) => syncNodeFlowEdgeSelection(previous, previous, true));
    setNodes((previous) => {
      const prior = new Map(previous.map((node) => [node.id, node]));
      const next = drawnNodes.map(
        (node): EditorNode => ({
          ...prior.get(node.id),
          id: node.id,
          type: node.type,
          position: prior.get(node.id)?.dragging
            ? prior.get(node.id)!.position
            : { ...node.position },
          ...syncNodeFlowNodeDimensions(node, prior.get(node.id)),
          data: { displayNode: node },
          className: undefined,
          draggable: undefined,
          selectable: undefined,
          connectable: undefined,
          selected: selected ? selected.has(node.id) : (prior.get(node.id)?.selected ?? false),
        }),
      );
      return retainNodeFlowExits(
        previous,
        next,
        Date.now(),
        window.matchMedia("(prefers-reduced-motion: reduce)").matches,
      );
    });
  }, [drawnNodes, setEdges, setNodes]);
  useEffect(() => {
    const deadlines = nodes.flatMap((node) => (node.data.exitAt ? [node.data.exitAt] : []));
    if (!deadlines.length) return;
    const timer = window.setTimeout(
      () => {
        const now = Date.now();
        setNodes((previous) =>
          previous.filter((node) => !node.data.exitAt || node.data.exitAt > now),
        );
      },
      Math.max(0, Math.min(...deadlines) - Date.now()),
    );
    return () => window.clearTimeout(timer);
  }, [nodes, setNodes]);
  useEffect(() => {
    setEdges((previous) => syncNodeFlowEdgeSelection(previous, flow.document.edges, false));
  }, [flow.document.edges, setEdges]);
  useEffect(() => {
    let cachedBounds: DOMRect | null = null;
    let observedElement: Element | null = null;
    const refreshBounds = () => {
      const currentEl = observedElement?.isConnected ? observedElement : null;
      const el = currentEl ?? window.document.querySelector(".react-flow");
      if (el !== observedElement) {
        if (observedElement) observer?.unobserve(observedElement);
        observedElement = el;
        if (el) observer?.observe(el);
      }
      cachedBounds = el ? el.getBoundingClientRect() : null;
    };
    const observer =
      typeof ResizeObserver !== "undefined" ? new ResizeObserver(refreshBounds) : null;
    refreshBounds();
    const move = (event: MouseEvent) => {
      const point = { x: event.clientX, y: event.clientY };
      pasteSequence.move(point);
      if (!cachedBounds || !observedElement?.isConnected) refreshBounds();
      const bounds = cachedBounds;
      pointer.current =
        bounds &&
        point.x >= bounds.left &&
        point.x <= bounds.right &&
        point.y >= bounds.top &&
        point.y <= bounds.bottom
          ? point
          : null;
    };
    window.addEventListener("mousemove", move, { passive: true });
    window.addEventListener("resize", refreshBounds, { passive: true });
    window.addEventListener("scroll", refreshBounds, { passive: true, capture: true });
    return () => {
      observer?.disconnect();
      window.removeEventListener("mousemove", move);
      window.removeEventListener("resize", refreshBounds);
      window.removeEventListener("scroll", refreshBounds, true);
    };
  }, [pasteSequence]);

  const commit = useCallback(
    (update: (document: NodeFlowDocument) => NodeFlowDocument, group?: string): boolean => {
      let accepted = false;
      try {
        if (flow.conflict) return false;
        flow.edit((document) => {
          const next = editIdleNodeFlow(document, (current) =>
            settleNodeFlowLayout(current, syncNodeFlowVideoEdges(current, update(current))),
          );
          if (next === document) return document;
          history.record(document, next, group);
          accepted = true;
          return next;
        });
      } catch (error) {
        toast.error(t(error instanceof Error ? error.message : "flowLimitReached"));
      } finally {
        if (!accepted) pendingSelection.current = null;
      }
      return accepted;
    },
    [flow.edit, flow.conflict, history, t],
  );

  const viewportCenter = useCallback(
    (target: NodeFlowNode["type"] | { width: number; height: number } = "image") => {
      const bounds = window.document.querySelector(".react-flow")?.getBoundingClientRect();
      const center = graph.screenToFlowPosition({
        x: (bounds?.left ?? 0) + (bounds?.width ?? window.innerWidth) / 2,
        y: (bounds?.top ?? 0) + (bounds?.height ?? window.innerHeight) / 2,
      });
      const size =
        typeof target === "string"
          ? getNodeFlowNodeSize(createNodeFlowNode(target, center))
          : target;
      return { x: center.x - size.width / 2, y: center.y - size.height / 2 };
    },
    [graph],
  );

  const getNewNodeSize = useCallback(
    (type: NodeFlowNode["type"]) =>
      getNodeFlowNodeSize(
        createNodeFlowNode(
          type,
          { x: 0, y: 0 },
          type === "image" ? imagePreferences.forNewNode() : undefined,
        ),
      ),
    [imagePreferences],
  );

  const addNode = useCallback(
    (
      type: NodeFlowNode["type"],
      position?: XYPosition,
      sourceIds: string[] = [],
      media?: NodeFlowMedia,
      title?: string,
      direction: "input" | "output" = "output",
      selection: "new" | "preserve" = "new",
    ) => {
      let created: NodeFlowNode | undefined;
      const accepted = commit((document) => {
        const sources = document.nodes.filter((node) => sourceIds.includes(node.id));
        if (sources.length !== new Set(sourceIds).size) throw new Error("missingReference");
        let node = createNodeFlowNode(type, position ?? { x: 0, y: 0 }, {
          title: title ?? t(`media.${type}`),
          media,
          ...(type === "image" ? imagePreferences.forNewNode() : {}),
          ...(type === "video" &&
            env.VITE_SELF_HOST_MODE &&
            !media && {
              video: selfHostVideoDraft(
                direction === "output" && sources.some((source) => source.type === "image"),
              ),
            }),
        });
        if (!position) {
          const size = getNodeFlowNodeSize(node);
          const center = viewportCenter(size);
          node = {
            ...node,
            position: findFreeNodeFlowPosition(document.nodes, { ...center, ...size }),
          };
        }
        created = node;
        let next = { ...document, nodes: [...document.nodes, node] };
        for (const source of sources) {
          const connection =
            direction === "input"
              ? { source: node.id, target: source.id }
              : { source: source.id, target: node.id };
          if (!canConnectNodeFlow(next, connection)) throw new Error("flowLimitReached");
          next = {
            ...next,
            edges: [...next.edges, { id: crypto.randomUUID(), ...connection }],
          };
        }
        if (node.type === "playlist" && direction === "output") {
          const videoSourceIds = sources
            .filter((source) => source.type === "video")
            .map((source) => source.id);
          if (videoSourceIds.length > 0) {
            next = addNodeFlowPlaylistClips(next, node.id, videoSourceIds);
          }
        }
        if (node.type === "video" && direction === "input") {
          for (const target of sources) {
            if (target.type === "playlist") {
              next = addNodeFlowPlaylistClips(next, target.id, [node.id]);
            }
          }
        }
        if (selection === "new") pendingSelection.current = new Set([node.id]);
        return next;
      });
      setMenu(null);
      return accepted ? created : undefined;
    },
    [commit, imagePreferences, setMenu, t, viewportCenter],
  );

  const branch = useCallback(
    (sourceId: string, type: NodeFlowNode["type"]) => {
      const source = current.current.nodes.find((node) => node.id === sourceId);
      if (!source) return;
      addNode(type, placeBesideNodeFlowNode(current.current.nodes, source, getNewNodeSize(type)), [
        sourceId,
      ]);
    },
    [addNode, getNewNodeSize],
  );

  const resultActions = useMemo(
    () => createNodeFlowResultActions(commit, (type) => t(`media.${type}`)),
    [commit, t],
  );

  const remove = useCallback(
    (nodeIds: string[], edgeIds: string[] = []) => {
      // Deleting members shrinks or drops their groups in the same commit (single undo step).
      const accepted = commit((document) =>
        removeNodeFlowSelectionPruned(document, nodeIds, edgeIds),
      );
      if (!accepted && (nodeIds.length || edgeIds.length)) toast.error(t("historyBarrier"));
      return accepted;
    },
    [commit, t],
  );

  const handleNodesChange = useCallback(
    (displayChanges: NodeChange<DisplayNode>[]) => {
      const changes = displayChanges.filter((change): change is NodeChange<EditorNode> => {
        if (change.type === "add" || change.type === "replace")
          return change.item.type !== "command";
        return current.current.nodes.some((node) => node.id === change.id);
      });
      onNodesChange(changes.filter((change) => change.type !== "remove"));
      const removed = changes.flatMap((change) => (change.type === "remove" ? [change.id] : []));
      if (removed.length) remove(removed);
      const moved = changes.flatMap((change) =>
        change.type === "position" && change.position && change.dragging === false
          ? [{ id: change.id, position: change.position }]
          : [],
      );
      if (moved.length) commit((document) => moveNodeFlowNodes(document, moved));
    },
    [commit, onNodesChange, remove],
  );

  const handleEdgesChange = useCallback(
    (displayChanges: EdgeChange<Edge>[]) => {
      const changes = displayChanges.filter((change) => {
        if (change.type === "add" || change.type === "replace") return !change.item.data?.command;
        return current.current.edges.some((edge) => edge.id === change.id);
      });
      onEdgesChange(changes.filter((change) => change.type !== "remove"));
      const removed = changes.flatMap((change) => (change.type === "remove" ? [change.id] : []));
      if (removed.length) remove([], removed);
    },
    [onEdgesChange, remove],
  );

  const updateImageDraft = useCallback(
    (id: string, patch: NodeFlowImagePreferencePatch) => {
      const node = current.current.nodes.find((item) => item.id === id);
      if (node?.type !== "image" || flow.conflict || isNodeFlowNodeLocked(current.current, id))
        return;
      const settings = getNodeFlowImageDraftSettings(node);
      const next = applyNodeFlowImageDraftEdit(node, {
        ...(patch.image && { image: mergeNodeFlowImageDraftPatch(settings, patch.image) }),
        ...(patch.count !== undefined && { count: patch.count }),
      });
      const accepted =
        next === node ||
        commit((document) => ({
          ...document,
          nodes: document.nodes.map((item) => (item.id === id ? next : item)),
        }));
      if (accepted) {
        imagePreferences.rememberEdit(settings.model, patch);
        refreshImagePreferences((revision) => revision + 1);
      }
    },
    [commit, flow.conflict, imagePreferences],
  );

  const selectImageModel = useCallback(
    (id: string, model: NodeFlowImageDraft["model"]) => {
      const node = current.current.nodes.find((item) => item.id === id);
      if (node?.type !== "image" || flow.conflict || isNodeFlowNodeLocked(current.current, id))
        return;
      const settings = withNodeFlowImageNegativePrompt(
        imagePreferences.forModel(model, node.draft.count),
        node.draft.image?.negativePrompt,
      );
      if (!settings) return;
      if (!isNodeFlowImageGenerationValid({ draft: { ...node.draft, ...settings } })) return;
      const next = applyNodeFlowImageDraftEdit(node, settings);
      const accepted =
        next === node ||
        commit((document) => ({
          ...document,
          nodes: document.nodes.map((item) => (item.id === id ? next : item)),
        }));
      if (accepted) {
        imagePreferences.rememberModel(model);
        refreshImagePreferences((revision) => revision + 1);
      }
    },
    [commit, flow.conflict, imagePreferences],
  );

  const updateNode = useCallback(
    (
      id: string,
      update: Partial<Pick<NodeFlowNode, "title" | "draft" | "media" | "text" | "size">>,
      generatedAudio = false,
    ) => {
      return commit(
        (document) => ({
          ...document,
          nodes: document.nodes.map((node) => {
            if (node.id !== id) return node;
            const merged = {
              ...node,
              ...update,
              ...(update.media !== undefined ? { origin: null, resultPreview: undefined } : {}),
            };
            if (update.media !== undefined && update.size === undefined) {
              delete merged.userResized;
            }
            return merged;
          }),
        }),
        generatedAudio ? `audio-result:${id}` : `edit-${id}`,
      );
    },
    [commit],
  );

  const resizeNode = useCallback(
    (id: string, size: NonNullable<NodeFlowNode["size"]>, position?: XYPosition) =>
      commit((document) => resizeNodeFlowNodes(document, [{ id, size, position }])),
    [commit],
  );

  const setNodePin = useCallback(
    (nodeId: string, color: NodeFlowPinColor | null) => {
      const node = current.current.nodes.find((item) => item.id === nodeId);
      if (!node) return false;
      // Re-pinning the same color and clearing an already unpinned node are explicit no-ops:
      // no history entry and no save request, so a repeated menu click cannot add undo steps.
      if ((node.pin?.color ?? null) === color) return false;
      // A single commit keeps the pin change as one undo step and routes it through the existing
      // canvas save; only `pin` changes, so position/media/edges/runs/other fields are untouched.
      return commit((document) => ({
        ...document,
        nodes: document.nodes.map((item) =>
          item.id === nodeId ? { ...item, pin: color ? { color } : null } : item,
        ),
      }));
    },
    [commit],
  );

  const layoutNodes = useCallback(
    (nodeIds: string[], mode: NodeFlowAutoLayoutMode, gap: number) => {
      const document = current.current;
      const requested = new Set(nodeIds);
      // Locked nodes (active runs) never move; only unlocked existing nodes take part in layout.
      const movable = document.nodes.filter(
        (node) => requested.has(node.id) && !isNodeFlowNodeLocked(document, node.id),
      );
      // Fewer than two movable nodes is an explicit no-op: no history, document, or save change.
      if (movable.length < 2) return false;
      const positions = new Map(
        computeNodeFlowLayout(
          movable.map((node) => {
            const { width, height } = getNodeFlowNodeSize(node);
            return { id: node.id, x: node.position.x, y: node.position.y, width, height };
          }),
          mode,
          gap,
        ).map((result) => [result.id, { x: result.x, y: result.y }] as const),
      );
      const moved = movable.some((node) => {
        const position = positions.get(node.id);
        return (
          position !== undefined &&
          (position.x !== node.position.x || position.y !== node.position.y)
        );
      });
      // An unchanged layout is a successful no-op: no history, no save, no false failure toast.
      if (!moved) return true;
      // One commit keeps the layout as a single undo step; only movable node positions change.
      return commit((value) => ({
        ...value,
        nodes: value.nodes.map((node) => {
          const position = positions.get(node.id);
          if (!position || (position.x === node.position.x && position.y === node.position.y))
            return node;
          return { ...node, position: { ...position } };
        }),
      }));
    },
    [commit],
  );

  const tidyUp = useCallback(() => commit((document) => tidyNodeFlowDocument(document)), [commit]);

  const groupSelection = useCallback(
    (ids: string[]) =>
      commit(
        (document) =>
          createNodeFlowGroup(document, ids, {
            title: `${t("selection.group")} ${(document.groups?.length ?? 0) + 1}`,
          })?.document ?? document,
      ),
    [commit, t],
  );

  const ungroupGroup = useCallback(
    (groupId: string) => commit((document) => removeNodeFlowGroup(document, groupId) ?? document),
    [commit],
  );

  const moveGroupMembers = useCallback(
    (groupId: string, dx: number, dy: number) =>
      commit((document) => moveNodeFlowGroupMembers(document, groupId, dx, dy) ?? document),
    [commit],
  );

  const selectedIds = nodes.filter((node) => node.selected).map((node) => node.id);
  const selectedEdges = edges.filter((edge) => edge.selected).map((edge) => edge.id);
  const copy = useCallback(
    async (ids = selectedIds) => {
      const text = serializeNodeFlowClipboard(current.current, ids);
      if (!text) return false;
      pasteSequence.reset();
      setClipboardText(text);
      try {
        await navigator.clipboard.writeText(text);
      } catch {
        // Local copying remains available when the browser denies clipboard permission.
      }
      return true;
    },
    [pasteSequence, selectedIds],
  );
  const pasteCenter = useCallback(() => {
    const bounds = window.document.querySelector(".react-flow")?.getBoundingClientRect();
    return {
      x: (bounds?.left ?? 0) + (bounds?.width ?? window.innerWidth) / 2,
      y: (bounds?.top ?? 0) + (bounds?.height ?? window.innerHeight) / 2,
    };
  }, []);
  const pasteText = useCallback(
    (text: string) => {
      const selection = parseNodeFlowClipboard(text);
      if (!selection) return false;
      const restoreSequence = pasteSequence.checkpoint();
      const point = pointer.current ?? pasteCenter();
      const position = pasteSequence.next(
        point,
        graph.screenToFlowPosition,
        () => graph.screenToFlowPosition(point),
        snapToGrid,
        graph.getZoom(),
      );
      const accepted = commit((document) => {
        const result = copyNodeFlowSelection(
          document,
          selection.document,
          selection.ids,
          position,
          selection.externalEdges,
        );
        pendingSelection.current = new Set(result.nodeIds);
        return result.document;
      });
      if (!accepted) restoreSequence();
      return accepted;
    },
    [commit, graph, pasteCenter, pasteSequence, snapToGrid],
  );
  const duplicate = useCallback(
    (target: string | readonly string[]) => {
      const requested = typeof target === "string" ? [target] : target;
      const source = current.current;
      const uniqueIds = Array.from(new Set(requested));
      const ids = uniqueIds.filter((id) => source.nodes.some((item) => item.id === id));
      if (ids.length === 0) return false;
      if (ids.length === 1) {
        const nodeId = ids[0];
        const node = source.nodes.find((item) => item.id === nodeId);
        if (!node) return false;
        const selected = nodes.some((item) => item.id === nodeId && item.selected);
        return commit((document) => {
          const result = copyNodeFlowSelection(
            document,
            source,
            [nodeId],
            getNodeFlowDuplicatePosition(node, document.nodes),
          );
          pendingSelection.current = new Set(selected ? result.nodeIds : []);
          return result.document;
        });
      }
      const text = serializeNodeFlowClipboard(source, ids);
      if (!text) return false;
      void copy(ids);
      return pasteText(text);
    },
    [commit, copy, nodes, pasteText],
  );
  // Cmd/Ctrl+V pastes from the native `paste` event's clipboardData below, which needs no
  // permission. Only the explicit context-menu Paste reads the async clipboard API (and may
  // prompt); a denied or unavailable read falls back to this editor's last successful copy.
  const paste = useCallback(async () => {
    if (flow.conflict) return false;
    let text: string;
    try {
      text = await navigator.clipboard.readText();
    } catch {
      // Only explain the denial when the fallback had nothing to paste: after a successful
      // fallback, "press Cmd/Ctrl+V" would invite a duplicate paste.
      const pasted = !!clipboardText && pasteText(clipboardText);
      if (!pasted) toast.info(t("clipboardReadDenied"));
      return pasted;
    }
    return text ? pasteText(text) : false;
  }, [clipboardText, flow.conflict, pasteText, t]);

  const undo = useCallback(() => {
    if (!flow.conflict) flow.edit((document) => history.undo(document));
  }, [flow.edit, flow.conflict, history]);
  const redo = useCallback(() => {
    if (!flow.conflict) flow.edit((document) => history.redo(document));
  }, [flow.edit, flow.conflict, history]);

  useEffect(() => {
    if (paused) return;
    // The context menu restores canvas focus but still owns its commands until dismissed.
    const blocked = (event: Event) =>
      event.defaultPrevented || flow.conflict || !!menu || !isNodeFlowShortcutTarget(event.target);
    const keydown = (event: KeyboardEvent) => {
      if (blocked(event) || isComposingKey(event)) return;
      const modifier = event.metaKey || event.ctrlKey;
      const key = event.key.toLowerCase();
      if (modifier && key === "z") {
        event.preventDefault();
        if (event.shiftKey) redo();
        else undo();
      } else if (modifier && key === "d" && selectedIds.length) {
        event.preventDefault();
        const text = serializeNodeFlowClipboard(current.current, selectedIds);
        if (text) {
          void copy(selectedIds);
          pasteText(text);
        }
      } else if (modifier && (key === "+" || key === "=" || key === "-")) {
        event.preventDefault();
        void graph.zoomTo(
          Math.min(2, Math.max(0.15, graph.getZoom() + (key === "-" ? -0.1 : 0.1))),
        );
      } else if (
        (key === "delete" || key === "backspace") &&
        (selectedIds.length || selectedEdges.length)
      ) {
        event.preventDefault();
        if (!event.repeat) remove(selectedIds, selectedEdges);
      } else if (key === "escape") {
        setNodes((previous) => previous.map((node) => ({ ...node, selected: false })));
        setEdges((previous) => previous.map((edge) => ({ ...edge, selected: false })));
      }
    };
    const copyEvent = (event: ClipboardEvent) => {
      if (blocked(event) || !selectedIds.length) return;
      const text = serializeNodeFlowClipboard(current.current, selectedIds);
      if (!text || !event.clipboardData) return;
      event.preventDefault();
      pasteSequence.reset();
      setClipboardText(text);
      event.clipboardData.setData("text/plain", text);
    };
    const pasteEvent = (event: ClipboardEvent) => {
      if (blocked(event)) return;
      const text = event.clipboardData?.getData("text/plain");
      if (!text || !parseNodeFlowClipboard(text)) return;
      event.preventDefault();
      pasteText(text);
    };
    window.addEventListener("keydown", keydown);
    window.addEventListener("copy", copyEvent);
    window.addEventListener("paste", pasteEvent);
    return () => {
      window.removeEventListener("keydown", keydown);
      window.removeEventListener("copy", copyEvent);
      window.removeEventListener("paste", pasteEvent);
    };
  }, [
    paused,
    copy,
    flow.conflict,
    graph,
    menu,
    pasteSequence,
    pasteText,
    redo,
    remove,
    selectedIds,
    selectedEdges,
    setEdges,
    setNodes,
    undo,
  ]);

  return {
    nodes: displayedNodes,
    edges: displayedEdges,
    onNodesChange: handleNodesChange,
    onEdgesChange: handleEdgesChange,
    selectedIds,
    selectedEdges,
    commit,
    addNode,
    recordImageEdit(nodeId: string, before: NodeFlowDocument, after: NodeFlowDocument) {
      history.record(before, after);
      pendingSelection.current = new Set([nodeId]);
    },
    addImageNodes: createNodeFlowImageNodeInserter(commit, pendingSelection),
    getNewNodeSize,
    branch,
    ...resultActions,
    updateNode,
    setAudioPending: history.setAudioPending,
    updateImageDraft,
    selectImageModel,
    getImageModelDraft: imagePreferences.forModel,
    getNewNodeDraft: (type: "image" | "video") => {
      if (type === "image") return imagePreferences.forNewNode();
      return env.VITE_SELF_HOST_MODE ? { video: selfHostVideoDraft(false) } : {};
    },
    resizeNode,
    layoutNodes,
    tidyUp,
    placeBeside(nodeId: string, size: { width: number; height: number }) {
      const source = current.current.nodes.find((node) => node.id === nodeId);
      return source && placeBesideNodeFlowNode(current.current.nodes, source, size);
    },
    setNodePin,
    groupSelection,
    ungroupGroup,
    moveGroupMembers,
    renameGroup: (groupId: string, title: string) =>
      commit((document) => updateNodeFlowGroup(document, groupId, { title }) ?? document),
    recolorGroup: (groupId: string, color: NodeFlowGroupColor) =>
      commit((document) => updateNodeFlowGroup(document, groupId, { color }) ?? document),
    remove,
    duplicate,
    copy,
    paste,
    canPaste: !!clipboardText,
    menu,
    setMenu,
    snapToGrid,
    setSnapToGrid,
    viewportCenter,
    undo,
    redo,
    canUndo: history.canUndo(),
    canRedo: history.canRedo(),
    undoGroup: history.currentGroup(),
    undoSteps: history.undoSteps,
    graph,
  };
}

export type NodeFlowEditor = ReturnType<typeof useNodeFlowEditor>;
