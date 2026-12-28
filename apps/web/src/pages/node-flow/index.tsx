import {
  isNodeFlowDocument,
  migrateNodeFlowDocument,
  type NodeFlowDocument,
  nodeFlowStoredDocumentSchema,
} from "@repo/shared";
import {
  Background,
  Handle,
  Position,
  ReactFlow,
  ReactFlowProvider,
  SelectionMode,
  useStore,
} from "@xyflow/react";
import { createElement, useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, Navigate, useNavigate, useParams } from "react-router";
import { toast } from "sonner";
import { useAssetDropZone, useAssetUpload } from "@/components/assets/asset-upload";
import { FlowShowcasePublishDialog } from "@/components/flow-showcase/flow-showcase-publish-dialog";
import { NODE_FLOW_NODE_TYPES, NodeFlowUIProvider } from "@/components/node-flow";
import type { SubmitMediaEdit } from "@/components/node-flow/context";
import { NODE_FLOW_EDGE_TYPES } from "@/components/node-flow/edges";
import {
  FLOW_AGENT_ENABLED,
  PLAYLIST_CREATION_ENABLED,
} from "@/components/node-flow/feature-flags";
import { NodeFlowGroupExecutionDialog } from "@/components/node-flow/group-execution-dialog";
import { NodeFlowImageEditProvider } from "@/components/node-flow/image-edit-context";
import { NodeFlowMiniMap } from "@/components/node-flow/minimap";
import { NodeFlowOverlays } from "@/components/node-flow/node-flow-overlays";
import {
  NodeFlowReferencePickBanner,
  NodeFlowReferencePickHint,
} from "@/components/node-flow/reference-picking";
import { NodeFlowSelectionToolbar } from "@/components/node-flow/selection-toolbar";
import { NodeFlowTasksPopover } from "@/components/node-flow/tasks-popover";
import { NodeFlowTemplatesPanel } from "@/components/node-flow/templates";
import { NodeFlowWorkbench } from "@/components/node-flow/workbench";
import { useSettingsModal } from "@/components/settings/settings-context";
import { Button } from "@/components/ui/button";
import { useSaveFromCanvas } from "@/hooks/use-assets";
import { useProject, useProjects } from "@/hooks/use-projects";
import { useUserMe } from "@/hooks/use-user-me";
import { useSession } from "@/lib/auth-client";
import { billingEnabled } from "@/lib/billing-display";
import { canConnectNodeFlow, getNodeFlowNodeSize, isNodeFlowNodeLocked } from "@/lib/node-flow";
import { resolveNodeFlowBranchSourceIds } from "@/lib/node-flow-branch";
import { insertNodeFlowCapturedFrame } from "@/lib/node-flow-frame-insert";
import { addNodeFlowPlaylistClips } from "@/lib/node-flow-playlist";
import { reorderNodeFlowReferences } from "@/lib/node-flow-references";
import { getNodeFlowSaveTargets } from "@/lib/node-flow-save-targets";
import { requestNodeFlowSubjectCreate } from "@/lib/node-flow-subject-create-intent";
import { getCanvasRoute, getNodeFlowRoute, ROUTES } from "@/lib/routes";
import { canUseVideoWorkspace } from "@/lib/video-workspace";
import { NodeFlowClipMetadata } from "./node-flow-clip-metadata";
import {
  createNodeFlowMenuNode,
  createNodeFlowStarterNode,
  NODE_FLOW_MIN_ZOOM,
} from "./node-flow-menu-create";
import { selectNodeFlowNodes } from "./node-flow-selection";
import {
  createNodeFlowUploadBatch,
  NODE_FLOW_UPLOAD_ACCEPT,
  nodeFlowUploadAccept,
  nodeFlowUploadType,
} from "./node-flow-upload-batch";
import { createRailAddMenuHover } from "./rail-add-menu-hover";
import { useFlowAgentRun } from "./use-flow-agent-run";
import { useFlowRunFeed, useServerGroupExecution } from "./use-flow-server-runs";
import { useNodeFlow } from "./use-node-flow";
import { useNodeFlowAgentPanel } from "./use-node-flow-agent-panel";
import { useNodeFlowAudioNode } from "./use-node-flow-audio-node";
import { useNodeFlowChrome } from "./use-node-flow-chrome";
import { useNodeFlowCanvasDisplay } from "./use-node-flow-display";
import { type CreateMenu, useNodeFlowEditor } from "./use-node-flow-editor";
import {
  type NodeFlowGroupTemplateSeed,
  useNodeFlowGroupActions,
} from "./use-node-flow-group-actions";
import { useNodeFlowGroupExecution } from "./use-node-flow-group-execution";
import { useNodeFlowPlaylist } from "./use-node-flow-playlist";
import { useNodeFlowReferencePicking } from "./use-node-flow-reference-picking";
import { useNodeFlowStackActions } from "./use-node-flow-stack-actions";
import {
  toNodeFlowStackDragPoints,
  useNodeFlowStackDragFeedback,
} from "./use-node-flow-stack-drag-feedback";
import { useNodeFlowVideoTrim } from "./use-node-flow-video-trim";
import "@xyflow/react/dist/style.css";
import "./canvas.css";

function NodeFlowCommandNode() {
  return createElement(
    "div",
    { style: { width: 1, height: 1 } },
    createElement(Handle, {
      id: "input",
      type: "target",
      position: Position.Left,
      style: { visibility: "hidden" },
      isConnectable: false,
    }),
    createElement(Handle, {
      id: "output",
      type: "source",
      position: Position.Right,
      style: { visibility: "hidden" },
      isConnectable: false,
    }),
  );
}
const nodeTypes = { ...NODE_FLOW_NODE_TYPES, command: NodeFlowCommandNode };
function NodeFlowEditor({
  projectId,
  name,
  initial,
  migrated,
}: {
  projectId: string;
  name: string;
  initial: NodeFlowDocument;
  migrated: boolean;
}) {
  const { t } = useTranslation("nodeFlow");
  const navigate = useNavigate();
  const { data: account } = useUserMe();
  const paused = !canUseVideoWorkspace(account);
  const { data: session, isPending: sessionPending } = useSession();
  const ownerId = !sessionPending && session?.user.id ? session.user.id : null;
  const feed = useFlowRunFeed(
    projectId,
    !paused && ownerId && ownerId === account?.id ? ownerId : undefined,
  );
  const flow = useNodeFlow(projectId, initial, name, { billingEnabled, paused, server: feed });
  const detached = feed.active.filter(
    (run) => !flow.document.groups?.some((group) => group.id === run.groupId),
  );
  const editor = useNodeFlowEditor(flow, paused);
  const videoTrim = useNodeFlowVideoTrim(flow.document, editor);
  const hasSavedViewport =
    initial.viewportInitialized ??
    (initial.nodes.length > 0 ||
      initial.viewport.x !== 0 ||
      initial.viewport.y !== 0 ||
      initial.viewport.zoom !== 1);
  // Subscribe ONLY to zoom (transform[2]) instead of useViewport() so panning never re-renders the root editor.
  const zoom = useStore((state) => state.transform[2]);
  const [imageDisplayZoom, setImageDisplayZoom] = useState(zoom);
  const imageZoomTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (imageZoomTimer.current !== null) clearTimeout(imageZoomTimer.current);
    },
    [],
  );

  const { data: projects } = useProjects(1, 100, undefined, { editorType: "flow" });
  const saveAsset = useSaveFromCanvas();
  const { openSettingsModal } = useSettingsModal();
  const [picker, setPicker] = useState<{ nodeId?: string } | null>(null);
  const [libraryOwner, setLibraryOwner] = useState<string | null>(null);
  const [publishOpen, setPublishOpen] = useState(false);
  const [batchHost, setBatchHost] = useState<HTMLElement | null>(null);
  const [batchOpen, setBatchOpen] = useState(false);
  const [revealExportRequest, setRevealExportRequest] = useState(0);
  const [executionGroupId, setExecutionGroupId] = useState<string | null>(null);
  const [templateSeed, setTemplateSeed] = useState<NodeFlowGroupTemplateSeed | null>(null);
  const groupActions = useNodeFlowGroupActions({
    editor,
    document: flow.document,
    openTemplateDialog: (seed) => {
      setTemplateSeed(seed);
      openRailPanel("templates");
    },
  });
  const stackActions = useNodeFlowStackActions({ editor, document: flow.document });
  const stackDragFeedback = useNodeFlowStackDragFeedback(flow.document);
  const browserExecution = useNodeFlowGroupExecution({
    flow,
    groupId: executionGroupId,
    onReconfirm: (id) => setExecutionGroupId((current) => current ?? id),
    availableMicroUsd: billingEnabled ? account?.balanceMicroUsd : undefined,
    billingEnabled,
  });
  const groupExecution = useServerGroupExecution(
    feed,
    flow,
    browserExecution,
    executionGroupId,
    billingEnabled,
  );
  const agentRun = useFlowAgentRun({
    feed,
    recordImageEdit: editor.recordImageEdit,
    flow,
    availableMicroUsd: billingEnabled ? account?.balanceMicroUsd : undefined,
    billingEnabled,
  });
  const [saveDialog, setSaveDialog] = useState<{
    id: string;
    ownerId: string;
    items: ReturnType<typeof getNodeFlowSaveTargets>;
  } | null>(null);
  const [showEdges, setShowEdges] = useState(true);
  const [showMinimap, setShowMinimap] = useState(false);
  const [openResultsNodeId, setOpenResultsNodeId] = useState<string | null>(null);
  const uploadIntent = useRef<{
    nodeId?: string;
    position: { x: number; y: number } | null;
  } | null>(null);
  const [uploadBatch] = useState(createNodeFlowUploadBatch);
  const locked = flow.conflict || paused;
  const canvasDisplay = useNodeFlowCanvasDisplay({
    document: flow.document,
    editor,
    showEdges,
  });

  const audioNode = useNodeFlowAudioNode(
    flow.document,
    editor,
    (nodeId) => upload(nodeId),
    !paused && ownerId && ownerId === account?.id ? ownerId : undefined,
    projectId,
    flow.save,
  );

  useEffect(() => {
    setSaveDialog((dialog) => (dialog?.ownerId === ownerId ? dialog : null));
    setLibraryOwner((current) => (current === ownerId ? current : null));
  }, [ownerId]);
  const openLibrary = () => {
    if (locked || picking || !ownerId) return;
    openRailPanel("assets");
  };
  const openSaveNodes = (ids: string[]) => {
    if (locked || !ownerId) return;
    const items = getNodeFlowSaveTargets(flow.document, ids);
    if (items.length) setSaveDialog({ id: crypto.randomUUID(), ownerId, items });
  };
  const captureFrame = useCallback(
    async (nodeId: string, time: number) => {
      const node = flow.document.nodes.find((item) => item.id === nodeId);
      if (node?.type !== "video" || !node.media?.url) {
        toast.error(t("media.captureFrameFailed"));
        return;
      }
      try {
        const inserted = await insertNodeFlowCapturedFrame(editor, node, time);
        if (!inserted) {
          toast.error(t("media.captureFrameFailed"));
          return;
        }
        toast.success(t("media.captureFrameAdded"));
      } catch {
        toast.error(t("media.captureFrameFailed"));
      }
    },
    [editor, flow.document, t],
  );
  uploadBatch.sync(ownerId, projectId);
  const uploadLive = useRef({ document: flow.document, editor, locked, ownerId, mounted: true });
  uploadLive.current.document = flow.document;
  uploadLive.current.editor = editor;
  uploadLive.current.locked = locked;
  uploadLive.current.ownerId = ownerId;
  useEffect(() => {
    uploadLive.current.mounted = true;
    return () => {
      uploadLive.current.mounted = false;
      uploadBatch.cancel();
    };
  }, [uploadBatch]);
  const referencePick = useNodeFlowReferencePicking(flow.document, locked, editor);
  const picking = referencePick.targetId !== null;
  const chrome = useNodeFlowChrome({
    nodes: flow.document.nodes,
    disabled: locked || picking,
    minimap: showMinimap,
    onSelectNode: (nodeId) => selectNodeFlowNodes(editor, [nodeId]),
  });
  const left = chrome.state.left;
  const libraryOpen = left === "assets" && ownerId !== null && libraryOwner === ownerId;
  /** Opens a docked rail panel (closing the add menu and any other left panel). */
  const openRailPanel = (panel: "search" | "assets" | "templates" | "history") => {
    const next = chrome.dispatch({ type: "open-left", panel });
    if (next.left !== panel) return;
    railHover.invalidate();
    editor.setMenu(null);
    if (panel === "assets") setLibraryOwner(ownerId);
  };
  const toggleRailPanel = (panel: "search" | "assets" | "templates" | "history") => {
    if (left === panel) chrome.dispatch({ type: "close-left", panel });
    else if (panel !== "assets" || ownerId) openRailPanel(panel);
  };
  const playlist = useNodeFlowPlaylist(flow.document, editor, {
    openPlaylistId: chrome.state.playlistId,
    onOpen: (playlistId) => chrome.dispatch({ type: "open-playlist", playlistId }),
    onClose: () => chrome.dispatch({ type: "close-left", panel: "playlist" }),
    onBeforeOpen: () => setOpenResultsNodeId(null),
  });
  useEffect(() => {
    if (
      openResultsNodeId &&
      (locked ||
        picking ||
        !flow.document.nodes.some((node) => node.id === openResultsNodeId) ||
        isNodeFlowNodeLocked(flow.document, openResultsNodeId))
    )
      setOpenResultsNodeId(null);
  }, [flow.document, locked, openResultsNodeId, picking]);
  const [restorableRailMenu, setRestorableRailMenu] = useState<CreateMenu | null>(null);
  const railHoverState = useRef({ menu: editor.menu, locked, setMenu: editor.setMenu });
  railHoverState.current = { menu: editor.menu, locked, setMenu: editor.setMenu };
  const dispatchChrome = chrome.dispatch;
  const [railHover] = useState(() =>
    createRailAddMenuHover({
      read: () => railHoverState.current,
      close: () => railHoverState.current.setMenu(null),
      // The add menu takes the left slot: restoring or pinning it closes any docked panel.
      restore: (menu) => {
        if (dispatchChrome({ type: "open-left", panel: "add" }).left !== "add") return;
        railHoverState.current.setMenu(menu);
      },
      onRestorableChange: setRestorableRailMenu,
    }),
  );
  useEffect(() => {
    if (locked || editor.menu) railHover.invalidate();
    else railHover.cancel();
  }, [editor.menu, locked, railHover]);
  const addMenuOpen = editor.menu?.variant === "rail";
  // The add menu closes itself (outside click, Escape, a pick); release its left slot.
  useEffect(() => {
    if (left === "add" && !addMenuOpen) dispatchChrome({ type: "close-left", panel: "add" });
  }, [addMenuOpen, dispatchChrome, left]);
  useEffect(() => railHover.cancel, [railHover]);
  const {
    handleFiles: uploadFiles,
    inputRef,
    openFilePicker,
    isUploading,
  } = useAssetUpload({
    accept: NODE_FLOW_UPLOAD_ACCEPT,
    scopeKey: ownerId && !locked ? `${ownerId}:${projectId}` : null,
    onUploaded: (asset) => {
      const live = uploadLive.current;
      const batch = uploadBatch.current();
      if (!live.mounted || !batch || batch.cancelled) return;
      if (!asset.r2Url) throw new Error(t("assets.uploadFailed"));
      const existing = live.document.nodes.find((node) => node.id === batch.target?.id);
      if (
        !uploadBatch.canApply(
          live.locked || (!!existing && isNodeFlowNodeLocked(live.document, existing.id)),
          existing,
        )
      )
        throw new Error(t("assets.uploadNotApplied"));
      const type = nodeFlowUploadType(asset.type, existing);
      const media = {
        id: asset.id,
        url: asset.r2Url,
        width: asset.width ?? undefined,
        height: asset.height ?? undefined,
        ...(asset.duration && asset.duration > 0 && { duration: asset.duration }),
      };
      if (!type) {
        throw new Error(t("canvas:errors.uploadUnsupportedType"));
      }
      if (existing) {
        if (!live.editor.updateNode(existing.id, { media, size: undefined }))
          throw new Error(t("assets.uploadNotApplied"));
        return;
      }
      const position = batch.position;
      const node = live.editor.addNode(type, position ?? undefined, [], media, asset.title);
      if (!node) throw new Error(t("assets.uploadNotApplied"));
      if (position)
        batch.position = {
          x: position.x + getNodeFlowNodeSize(node).width + 100,
          y: position.y,
        };
    },
  });
  const handleFiles = async (files: FileList) => {
    const live = uploadLive.current;
    const intent = uploadIntent.current;
    uploadIntent.current = null;
    if (!live.mounted || !live.ownerId || live.locked || isUploading || files.length === 0) return;
    const target = live.document.nodes.find((node) => node.id === intent?.nodeId);
    if (intent?.nodeId && !target) {
      toast.error(t("missingNode"));
      return;
    }
    const batch = uploadBatch.start({
      ownerId: live.ownerId,
      projectId,
      target: target ?? null,
      position: intent?.position ?? null,
    });
    if (!batch) return;
    try {
      await uploadFiles(files, nodeFlowUploadAccept(batch.target));
    } finally {
      uploadBatch.finish(batch);
    }
  };
  const drop = useAssetDropZone({ handleFiles, disabled: locked || isUploading });
  const upload = (nodeId?: string) => {
    if (locked || isUploading || uploadBatch.current()) return;
    const target = flow.document.nodes.find((node) => node.id === nodeId);
    if (inputRef.current) {
      inputRef.current.accept = nodeFlowUploadAccept(target);
      inputRef.current.multiple = !target;
    }
    uploadIntent.current = {
      nodeId,
      position: editor.menu
        ? (editor.menu.worldAnchor ?? editor.graph.screenToFlowPosition(editor.menu.point))
        : null,
    };
    editor.setMenu(null);
    openFilePicker();
  };
  const openMenu = (
    point: { x: number; y: number },
    sourceIds: string[] = [],
    direction: "input" | "output" = "output",
    fromPort = false,
  ) => {
    if (!locked && !picking)
      editor.setMenu({
        point,
        sourceIds,
        kind: "add",
        direction,
        fromPort,
        variant: sourceIds.length ? direction : "canvas",
      });
  };
  const connectNodes = (connection: { source: string; target: string }) => {
    if (locked || picking) return false;
    return editor.commit((document) => {
      if (!canConnectNodeFlow(document, connection)) return document;
      const edges = [
        ...document.edges,
        { id: crypto.randomUUID(), source: connection.source, target: connection.target },
      ];
      let nextDocument: NodeFlowDocument = { ...document, edges };
      const targetNode = nextDocument.nodes.find((node) => node.id === connection.target);
      const sourceNode = nextDocument.nodes.find((node) => node.id === connection.source);
      if (targetNode?.type === "playlist" && sourceNode?.type === "video") {
        nextDocument = addNodeFlowPlaylistClips(nextDocument, targetNode.id, [sourceNode.id]);
      }
      return nextDocument;
    });
  };
  const fit = () => {
    void editor.graph.fitView({
      padding: 0.1,
      minZoom: NODE_FLOW_MIN_ZOOM,
      maxZoom: 2,
      duration: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 300,
    });
  };
  const selectNodesOnly = (nodeIds: readonly string[]) => selectNodeFlowNodes(editor, nodeIds);
  const agentPanel = useNodeFlowAgentPanel({
    commit: editor.commit,
    translateMediaTitle: (type) => t(`media.${type}`),
  });
  const saveState = flow.conflict
    ? null
    : flow.persistFailed
      ? "failed"
      : flow.titleSaving || flow.saving || flow.dirty
        ? "saving"
        : "saved";
  const submitEdit: SubmitMediaEdit = async (sourceId, title, request, signal) => {
    const nodeId = crypto.randomUUID();
    const outcome = await flow.run(nodeId, {
      approvedMicroUsd: request.approvedMicroUsd,
      imageEdit: {
        sourceId,
        title,
        request,
        signal,
        onInsert: (before, after) => editor.recordImageEdit(nodeId, before, after),
      },
    });
    return Boolean(outcome.runId);
  };
  // biome-ignore format: keep the image-edit provider wrapper without reindenting the editor JSX
  return (
    <NodeFlowImageEditProvider editor={editor} document={flow.document}>
    <NodeFlowUIProvider
      value={{
        projectId,
        document: flow.document,
        disabled: locked,
        busy: flow.busy,
        isNodeSubmitting: (nodeId) =>
          flow.submittingNodeIds.includes(nodeId) ||
          feed.owned.has(nodeId) ||
          audioNode.generating.has(nodeId),
        pollingError: flow.pollingError,
        imageDisplayZoom,
        onImageLoad: editor.loadImage,
        onUpdateNode: editor.updateNode,
        onUpdateImageDraft: editor.updateImageDraft,
        onSelectImageModel: editor.selectImageModel,
        getImageModelDraft: editor.getImageModelDraft,
        onBranch: editor.branch,
        onOpenCreateMenu: (point, sources, direction) => openMenu(point, sources, direction, true),
        onUploadMedia: upload,
        onResizeNode: editor.resizeNode,
        onLayoutNodes: editor.layoutNodes,
        ...groupActions,
        ...stackActions,
        stackDropFeedback: stackDragFeedback.feedback,
        onSelectStackMember: (nodeId) => selectNodesOnly([nodeId]),
        onSelectNodes: (nodeIds) => {
          editor.setMenu(null);
          setOpenResultsNodeId(null);
          selectNodesOnly(nodeIds);
        },
        groupExecutionProgress: groupExecution.runningProgress,
        onOpenGroupExecution: (groupId) => {
          groupExecution.reset(groupId);
          setExecutionGroupId(groupId);
        },
        openPlaylistId: chrome.state.playlistId,
        ...(PLAYLIST_CREATION_ENABLED
          ? playlist.contextProps
          : { onOpenPlaylist: playlist.contextProps.onOpenPlaylist }),
        ...videoTrim.contextProps,
        ...audioNode.contextProps,
        onOpenSubjectCreate: requestNodeFlowSubjectCreate,
        onChooseAsset: (nodeId) => setPicker({ nodeId }),
        onDuplicate: (nodeId) => editor.duplicate(nodeId),
        onDelete: (nodeId) => editor.remove([nodeId]),
        onDeleteEdge: (edgeId) => editor.remove([], [edgeId]),
        referencePickTarget: referencePick.targetId,
        onPickReference: referencePick.start,
        onReorderReferences: (nodeId, activeEdgeId, overEdgeId) =>
          editor.commit((document) =>
            reorderNodeFlowReferences(document, nodeId, activeEdgeId, overEdgeId),
          ),
        onUncommittedDraftChange: flow.onUncommittedDraftChange,
        onImageEdit: submitEdit,
        onVideoEdit: submitEdit,
        onRetryImageEdit: (nodeId, retryId) => {
          void flow.run(nodeId, { imageEdit: { retryId } });
        },
        onRun: (nodeId, approvedMicroUsd) => {
          void flow.run(nodeId, { approvedMicroUsd });
        },
        onCancel: (nodeId) => {
          void flow.cancel(nodeId);
        },
        onCaptureFrame: captureFrame,
        onSaveResult: (mediaId) => saveAsset.mutate({ aiImageId: mediaId }),
        onSaveNodes: openSaveNodes,
        openResultsNodeId,
        onOpenResults: (nodeId) => {
          setOpenResultsNodeId(nodeId);
          if (nodeId) selectNodesOnly([nodeId]);
        },
        onSelectResult: editor.selectResult,
        onApplyResult: editor.applyResult,
        onPreviewResult: editor.previewResult,
        onRestoreResultPreview: editor.restoreResultPreview,
        onApplyFlowOperations: agentPanel.applyFlowOperations,
      }}
    >
      <div
        ref={chrome.rootRef}
        className="node-flow-canvas"
        style={chrome.rootStyle}
        data-film-open={chrome.state.filmOpen || undefined}
        data-reference-picking={picking || undefined}
      >
        <NodeFlowClipMetadata
          document={flow.document}
          hydrateClipDuration={flow.hydrateClipDuration}
        />
        <ReactFlow
          {...drop.dropZoneProps}
          onClick={() => setOpenResultsNodeId(null)}
          onDrop={(event) => {
            if (!locked && !isUploading && !uploadBatch.current())
              uploadIntent.current = {
                position: editor.graph.screenToFlowPosition({
                  x: event.clientX,
                  y: event.clientY,
                }),
              };
            drop.dropZoneProps.onDrop(event);
          }}
          onDoubleClick={(event) => {
            if (
              event.target instanceof Element &&
              event.target.classList.contains("react-flow__pane")
            )
              openMenu({ x: event.clientX, y: event.clientY });
          }}
          nodes={canvasDisplay.displayNodes}
          edges={canvasDisplay.displayEdges}
          nodeTypes={nodeTypes}
          edgeTypes={NODE_FLOW_EDGE_TYPES}
          onNodesChange={editor.onNodesChange}
          onNodeDragStart={() => stackDragFeedback.clear()}
          onNodeDrag={(_, node, draggedNodes) => {
            stackDragFeedback.update(draggedNodes.length > 0 ? draggedNodes : [node]);
          }}
          onNodeDragStop={(_, node, draggedNodes) => {
            stackDragFeedback.clear();
            stackActions.onStackNodeDragStop(
              toNodeFlowStackDragPoints(draggedNodes.length > 0 ? draggedNodes : [node]),
            );
          }}
          onEdgesChange={editor.onEdgesChange}
          nodesDraggable={!locked && !picking}
          nodesConnectable={!locked && !picking}
          elementsSelectable={!picking}
          edgesReconnectable={false}
          connectOnClick={false}
          deleteKeyCode={null}
          multiSelectionKeyCode="Shift"
          selectionOnDrag={!picking}
          selectionMode={SelectionMode.Partial}
          panOnScroll
          panOnScrollSpeed={1.2}
          panOnDrag={[1, 2]}
          panActivationKeyCode="Space"
          zoomOnScroll={false}
          zoomOnDoubleClick={false}
          zoomActivationKeyCode={["Meta", "Control"]}
          snapToGrid={editor.snapToGrid}
          snapGrid={[15, 15]}
          connectionRadius={80}
          colorMode="dark"
          proOptions={{ hideAttribution: true }}
          isValidConnection={(connection) =>
            !locked && !picking && canConnectNodeFlow(flow.document, connection)
          }
          onConnect={connectNodes}
          onConnectEnd={(event, state) => {
            if (locked || picking || state.isValid || !state.fromNode || !state.fromHandle) return;
            const pointer = "changedTouches" in event ? event.changedTouches[0] : event;
            if (!pointer) return;
            const sourceId = state.fromNode.id;
            if (!flow.document.nodes.some((node) => node.id === sourceId)) return;
            const targetId = window.document
              .elementFromPoint(pointer.clientX, pointer.clientY)
              ?.closest(".react-flow__node")
              ?.getAttribute("data-id");
            if (targetId) {
              if (targetId !== sourceId) {
                const connection =
                  state.fromHandle.type === "source"
                    ? { source: sourceId, target: targetId }
                    : { source: targetId, target: sourceId };
                const alreadyConnected = flow.document.edges.some(
                  (edge) => edge.source === connection.source && edge.target === connection.target,
                );
                if (!alreadyConnected) {
                  if (!canConnectNodeFlow(flow.document, connection)) {
                    toast.error(t("unsupportedConnection"));
                  } else {
                    connectNodes(connection);
                  }
                }
              }
              return;
            }
            openMenu(
              { x: pointer.clientX, y: pointer.clientY },
              resolveNodeFlowBranchSourceIds(
                sourceId,
                editor.nodes.filter((node) => node.selected).map((node) => node.id),
              ),
              state.fromHandle.type === "source" ? "output" : "input",
            );
          }}
          onNodeClick={(_event, node) => {
            if (picking) referencePick.pick(node.id);
          }}
          onNodeMouseMove={(event, node) => {
            if (picking) referencePick.hover(node.id, { x: event.clientX, y: event.clientY });
          }}
          onNodeMouseLeave={referencePick.leave}
          onPaneClick={() => editor.setMenu(null)}
          onPaneContextMenu={(event) => {
            event.preventDefault();
            if (!locked)
              editor.setMenu({
                point: { x: event.clientX, y: event.clientY },
                sourceIds: [],
                kind: "pane",
              });
          }}
          onNodeContextMenu={(event, node) => {
            event.preventDefault();
            if (locked) return;
            if (picking) {
              editor.setMenu({
                point: { x: event.clientX, y: event.clientY },
                sourceIds: [],
                kind: "pane",
              });
              return;
            }
            editor.setMenu({
              point: { x: event.clientX, y: event.clientY },
              nodeId: node.id,
              sourceIds: [],
              kind: "node",
            });
          }}
          onMoveStart={() => {
            if (imageZoomTimer.current !== null) clearTimeout(imageZoomTimer.current);
            imageZoomTimer.current = null;
          }}
          onMoveEnd={(_event, viewport) => {
            if (imageZoomTimer.current !== null) clearTimeout(imageZoomTimer.current);
            imageZoomTimer.current = setTimeout(() => {
              imageZoomTimer.current = null;
              setImageDisplayZoom(viewport.zoom);
            }, 80);
            flow.updateViewport({ x: viewport.x, y: viewport.y, zoom: viewport.zoom });
          }}
          defaultViewport={{ x: 0, y: 0, zoom: 1 }}
          onInit={(instance) => {
            if (!migrated && hasSavedViewport)
              void instance.setViewport(initial.viewport, {
                duration: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 300,
              });
          }}
          fitView={migrated ? initial.nodes.length > 0 : !hasSavedViewport}
          fitViewOptions={{ padding: 0.1, minZoom: 0.7, maxZoom: migrated ? 2 : 1.3 }}
          minZoom={NODE_FLOW_MIN_ZOOM}
          maxZoom={2}
        >
          <Background gap={20} size={1} color="rgba(255,255,255,.3)" bgColor="#000" />
          {showMinimap && chrome.layout.minimapVisible && <NodeFlowMiniMap />}
          {!picking && editor.selectedIds.length > 1 && (
            <NodeFlowSelectionToolbar ids={editor.selectedIds} />
          )}
        </ReactFlow>
        {picking && <NodeFlowReferencePickBanner onExit={referencePick.exit} />}
        {picking && referencePick.hint && <NodeFlowReferencePickHint {...referencePick.hint} />}
        <NodeFlowWorkbench
          title={flow.title}
          onTitleChange={flow.updateTitle}
          titleSaving={flow.titleSaving}
          titleSaveOutcome={flow.titleSaveOutcome}
          saveState={saveState}
          onRetrySave={() => void flow.retryPersist()}
          disabled={locked}
          onBack={() => navigate(ROUTES.FLOW_SHOWCASES)}
          onNew={() => navigate(ROUTES.FLOW_NEW)}
          projectId={projectId}
          projects={projects?.projects
            .filter((project) => project.editorType === "flow")
            .map((project) => ({
              id: project.id,
              name: project.id === projectId ? flow.title : project.name,
              thumbnailUrl: project.thumbnail,
            }))}
          onSwitch={(id) => navigate(getNodeFlowRoute(id))}
          leftPanel={left}
          onTogglePanel={toggleRailPanel}
          onClosePanel={(panel) => chrome.dispatch({ type: "close-left", panel })}
          onOpenAdd={(point) => {
            // Hovering never replaces a docked panel the user opened; clicking does.
            if (left !== null && left !== "add") return;
            railHover.invalidate();
            if (locked || editor.menu?.variant === "rail") return;
            if (chrome.dispatch({ type: "open-left", panel: "add" }).left !== "add") return;
            editor.setMenu({ point, sourceIds: [], kind: "add", variant: "rail" });
          }}
          onToggleAdd={railHover.toggle}
          addMenuOpen={addMenuOpen}
          onAddNode={(type) => createNodeFlowStarterNode(editor, type)}
          onAddMenuMouseLeave={railHover.leave}
          onPublishShowcase={account?.isAdmin ? () => setPublishOpen(true) : undefined}
          onOpenTemplates={() => openRailPanel("templates")}
          tasks={(portalContainer) => (
            <NodeFlowTasksPopover
              document={flow.document}
              open={chrome.state.popover === "tasks"}
              onOpenChange={(open) =>
                chrome.dispatch(
                  open
                    ? { type: "toggle-popover", popover: "tasks" }
                    : { type: "close-popover", popover: "tasks" },
                )
              }
              portalContainer={portalContainer}
              disabled={locked}
              onLocate={chrome.locate}
              onCancel={(nodeId) => void flow.cancel(nodeId)}
              onBatchHost={setBatchHost}
              batchOpen={batchOpen}
              onBatchOpenChange={setBatchOpen}
            />
          )}
          balanceMicroUsd={billingEnabled ? account?.balanceMicroUsd : undefined}
          onOpenBilling={() => openSettingsModal("billing")}
          exportOpen={chrome.state.filmOpen && chrome.state.filmTab === "timeline"}
          onExport={() => {
            chrome.dispatch({ type: "open-film", tab: "timeline" });
            setRevealExportRequest((value) => value + 1);
          }}
          onOpenFlowAgent={
            FLOW_AGENT_ENABLED ? () => chrome.dispatch({ type: "toggle-agent" }) : undefined
          }
          flowAgentOpen={chrome.state.agentOpen}
          shortcutsOpen={chrome.state.popover === "shortcuts"}
          onShortcutsOpenChange={(open) =>
            chrome.dispatch(
              open
                ? { type: "toggle-popover", popover: "shortcuts" }
                : { type: "close-popover", popover: "shortcuts" },
            )
          }
          snapToGrid={editor.snapToGrid}
          onToggleSnap={() => editor.setSnapToGrid(!editor.snapToGrid)}
          showEdges={showEdges}
          onToggleEdges={() => setShowEdges(!showEdges)}
          showMinimap={showMinimap}
          onToggleMinimap={() => setShowMinimap(!showMinimap)}
          onFit={fit}
          onZoom={(value) => {
            void editor.graph.zoomTo(value);
          }}
          zoom={zoom}
          empty={
            flow.document.nodes.length === 0 &&
            !(editor.menu?.kind === "add" && editor.menu.variant === "canvas")
          }
        />
        {detached.length > 0 && (
          <div className="nf-save-error" role="status" style={{ top: flow.conflict ? 136 : 72 }}>
            <span>{t("groupExecution.serverRunning")}</span>
            {detached.map((run) => (
              <button
                key={run.id}
                type="button"
                disabled={run.status === "stopping"}
                onClick={() => void groupExecution.stop(run.id)}
              >
                {t("groupExecution.stop")} #{run.sequence}
              </button>
            ))}
          </div>
        )}
        {flow.conflict && (
          <div className="nf-save-error" role="alert">
            <span>{flow.saveError}</span>
            <button type="button" onClick={() => window.location.reload()}>
              {t("reload")}
            </button>
          </div>
        )}
        <NodeFlowOverlays
          projectId={projectId}
          ownerId={ownerId}
          showEdges={showEdges}
          locked={locked}
          picking={picking}
          document={flow.document}
          editor={editor}
          dropVisible={drop.isDragging}
          inputRef={inputRef}
          handleFiles={handleFiles}
          restorableRailMenu={left === null || left === "add" ? restorableRailMenu : null}
          railHover={railHover}
          chooseMenuNode={(type) => createNodeFlowMenuNode(editor, flow.document.nodes, type)}
          upload={upload}
          runNode={flow.run}
          {...playlist.overlayProps}
          onDownloadPlaylistOriginals={playlist.downloadOriginals}
          onLocatePlaylistSource={chrome.locate}
          {...videoTrim.overlayProps}
          onSaveNodes={openSaveNodes}
          onOpenLibrary={openLibrary}
          saveDialog={saveDialog}
          onCloseSaveDialog={() => setSaveDialog(null)}
          picker={picker}
          onClosePicker={() => setPicker(null)}
          libraryOpen={libraryOpen}
          chrome={chrome.state}
          dispatchChrome={chrome.dispatch}
          locate={chrome.locate}
          revealExportRequest={revealExportRequest}
          batchHost={batchHost}
          batchOpen={batchOpen}
          readDocument={flow.readDocument}
          agentRun={agentRun}
          conflict={flow.conflict}
        />
        {account?.isAdmin && (
          <FlowShowcasePublishDialog
            open={publishOpen}
            onOpenChange={setPublishOpen}
            projectId={projectId}
            document={flow.document}
            ready={!flow.dirty && !flow.saving && !flow.persistFailed && !flow.conflict}
          />
        )}
        <NodeFlowTemplatesPanel
          open={left === "templates"}
          onOpenChange={(next) => {
            if (next) openRailPanel("templates");
            else {
              chrome.dispatch({ type: "close-left", panel: "templates" });
              setTemplateSeed(null);
            }
          }}
          createIntent={templateSeed}
          document={flow.document}
          editor={editor}
        />
        <NodeFlowGroupExecutionDialog
          open={executionGroupId !== null}
          onOpenChange={(next) => {
            if (!next) setExecutionGroupId(null);
          }}
          groupId={executionGroupId}
          document={flow.document}
          availableMicroUsd={billingEnabled ? account?.balanceMicroUsd : undefined}
          billingEnabled={billingEnabled}
          ownedActiveNodeIds={groupExecution.ownedActiveNodeIds}
          execution={groupExecution.view}
          server={groupExecution.server}
          serverRun={groupExecution.serverRun}
          disabled={locked || groupExecution.disabled}
          onConfirm={() => void groupExecution.start()}
          onRetry={() => void groupExecution.retry()}
          onCancel={() => void groupExecution.cancel()}
        />
      </div>
    </NodeFlowUIProvider>
    </NodeFlowImageEditProvider>
  );
}
export function NodeFlowPage() {
  const { id = "" } = useParams<{ id: string }>();
  const { t } = useTranslation("nodeFlow");
  const { data: project, isPending, refetch } = useProject(id, { retainWhileHidden: true });
  if (isPending)
    return (
      <div role="status" className="m-auto">
        {t("loading")}
      </div>
    );
  if (!project)
    return (
      <div className="m-auto space-y-4 p-6 text-center">
        <p>{t("loadFailed")}</p>
        <Button onClick={() => void refetch()}>{t("retry")}</Button>
        <Button asChild variant="ghost">
          <Link to={ROUTES.FLOW_SHOWCASES}>{t("backToVideos")}</Link>
        </Button>
      </div>
    );
  if (!isNodeFlowDocument(project.canvasData)) return <Navigate replace to={getCanvasRoute(id)} />;
  const parsed = nodeFlowStoredDocumentSchema.safeParse(project.canvasData);
  if (!parsed.success)
    return (
      <div role="alert" className="m-auto p-6">
        {t("invalidDocument")} <Link to={ROUTES.FLOW_SHOWCASES}>{t("backToVideos")}</Link>
      </div>
    );
  return (
    <ReactFlowProvider key={id}>
      <NodeFlowEditor
        projectId={id}
        name={project.name}
        initial={migrateNodeFlowDocument(parsed.data)}
        migrated={parsed.data.version === 1}
      />
    </ReactFlowProvider>
  );
}
