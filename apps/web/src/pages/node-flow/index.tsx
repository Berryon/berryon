import {
  isNodeFlowDocument,
  migrateNodeFlowDocument,
  type NodeFlowDocument,
  nodeFlowStoredDocumentSchema,
} from "@repo/shared";
import { Handle, Position, ReactFlow, ReactFlowProvider, SelectionMode } from "@xyflow/react";
import {
  type ComponentProps,
  createElement,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { useTranslation } from "react-i18next";
import { Link, Navigate, useNavigate, useParams } from "react-router";
import { toast } from "sonner";
import { useAssetDropZone, useAssetUpload } from "@/components/assets/asset-upload";
import { useCanvasBackgroundTheme } from "@/components/canvas/canvas-background-themes";
import { FlowShowcasePublishDialog } from "@/components/flow-showcase/flow-showcase-publish-dialog";
import { NODE_FLOW_NODE_TYPES, NodeFlowUIProvider } from "@/components/node-flow";
import { NODE_FLOW_FIT_PADDING } from "@/components/node-flow/chrome-insets";
import { isNodeFlowDockedPanel } from "@/components/node-flow/chrome-state";
import type { SubmitMediaEdit } from "@/components/node-flow/context";
import { NODE_FLOW_EDGE_TYPES } from "@/components/node-flow/edges";
import { FilmAgentHeader, NodeFlowFilmEditor } from "@/components/node-flow/film-editor";
import { hasFinishedNodeFlowVideo } from "@/components/node-flow/film-ready";
import { NodeFlowAgentDrawer } from "@/components/node-flow/flow-agent-drawer";
import {
  FlowCommentsButton,
  FlowCommentsDrawer,
  FlowCommentsLayer,
} from "@/components/node-flow/flow-comments";
import { AskAgentButton } from "@/components/node-flow/flow-comments-agent";
import { FlowShareDialog } from "@/components/node-flow/flow-share-dialog";
import { NodeFlowGroupExecutionDialog } from "@/components/node-flow/group-execution-dialog";
import { NodeFlowImageEditProvider } from "@/components/node-flow/image-edit-context";
import { NodeFlowCanvasOverlays, NodeFlowPanels } from "@/components/node-flow/node-flow-overlays";
import {
  NodeFlowReferencePickBanner,
  NodeFlowReferencePickHint,
} from "@/components/node-flow/reference-picking";
import {
  recallViewWidth,
  rememberViewWidth,
  shouldRefitSavedView,
} from "@/components/node-flow/saved-view";
import { NodeFlowSelectionToolbar } from "@/components/node-flow/selection-toolbar";
import { NodeFlowShortcutsDialog } from "@/components/node-flow/shortcuts";
import { ShotTableDialog } from "@/components/node-flow/shot-table-dialog";
import { NodeFlowTasksPopover } from "@/components/node-flow/tasks-popover";
import type { FilmEditorRequest } from "@/components/node-flow/timeline";
import { NodeFlowUploadStatus } from "@/components/node-flow/upload-status";
import { useFlowComments } from "@/components/node-flow/use-flow-comments";
import { NodeFlowWorkbench } from "@/components/node-flow/workbench";
import { NodeFlowEmptyState } from "@/components/node-flow/workbench-empty";
import { NodeFlowNotice } from "@/components/node-flow/workbench-notice";
import { NodeFlowProjectMenu } from "@/components/node-flow/workbench-project-menu";
import type { NodeFlowPointerTool } from "@/components/node-flow/workbench-toolbar";
import { Button } from "@/components/ui/button";
import { env } from "@/env";
import { useSaveFromCanvas } from "@/hooks/use-assets";
import { useBalance } from "@/hooks/use-balance";
import { useProject } from "@/hooks/use-projects";
import { useUserMe } from "@/hooks/use-user-me";
import { useSession } from "@/lib/auth-client";
import { useBillingEnabled } from "@/lib/billing-display";
import { canConnectNodeFlow, getNodeFlowNodeSize, isNodeFlowNodeLocked } from "@/lib/node-flow";
import { getNodeFlowActivity } from "@/lib/node-flow-activity";
import { resolveNodeFlowBranchSourceIds } from "@/lib/node-flow-branch";
import { insertNodeFlowCapturedFrame } from "@/lib/node-flow-frame-insert";
import { addNodeFlowPlaylistClips } from "@/lib/node-flow-playlist";
import { reorderNodeFlowReferences } from "@/lib/node-flow-references";
import { getNodeFlowSaveTargets } from "@/lib/node-flow-save-targets";
import { requestNodeFlowSubjectCreate } from "@/lib/node-flow-subject-create-intent";
import { getCanvasRoute, ROUTES } from "@/lib/routes";
import { cn } from "@/lib/utils";
import { canUseVideoWorkspace } from "@/lib/video-workspace";
import { videoWorkspaceExtension } from "@/lib/video-workspace-extension";
import { useAgentStore } from "@/stores/use-agent-store";
import { NodeFlowClipMetadata } from "./node-flow-clip-metadata";
import {
  createNodeFlowMenuNode,
  createNodeFlowStarterNode,
  NODE_FLOW_MIN_ZOOM,
} from "./node-flow-menu-create";
import { selectNodeFlowNodes } from "./node-flow-selection";
import {
  createNodeFlowUploads,
  NODE_FLOW_UPLOAD_ACCEPT,
  nodeFlowUploadAccept,
  nodeFlowUploadType,
  waitWhile,
} from "./node-flow-upload-batch";
import { useFlowAgentFilm } from "./use-flow-agent-film";
import { useFlowAgentRun } from "./use-flow-agent-run";
import { useFlowPreviewImages, useFlowRunPreview } from "./use-flow-run-preview";
import { useFlowRunFeed, useServerGroupExecution } from "./use-flow-server-runs";
import { useNodeFlow } from "./use-node-flow";
import { useNodeFlowAudioNode } from "./use-node-flow-audio-node";
import { prefersReducedMotion, useNodeFlowChrome } from "./use-node-flow-chrome";
import { useNodeFlowCanvasDisplay } from "./use-node-flow-display";
import { useNodeFlowEditor } from "./use-node-flow-editor";
import {
  type NodeFlowGroupTemplateSeed,
  useNodeFlowGroupActions,
} from "./use-node-flow-group-actions";
import { useNodeFlowGroupExecution } from "./use-node-flow-group-execution";
import { useNodeFlowPlaylist } from "./use-node-flow-playlist";
import { useNodeFlowReferencePicking } from "./use-node-flow-reference-picking";
import { useNodeFlowShellShortcuts } from "./use-node-flow-shell-shortcuts";
import { useNodeFlowStackActions } from "./use-node-flow-stack-actions";
import {
  toNodeFlowStackDragPoints,
  useNodeFlowStackDragFeedback,
} from "./use-node-flow-stack-drag-feedback";
import { useNodeFlowVideoTrim } from "./use-node-flow-video-trim";
import { useShotTable } from "./use-shot-table";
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
const NODE_FLOW_OPENING_FIT = {
  padding: NODE_FLOW_FIT_PADDING,
  minZoom: NODE_FLOW_MIN_ZOOM,
  maxZoom: 1,
};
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
  const { t } = useTranslation(["nodeFlow", "canvas"]);
  const billingEnabled = useBillingEnabled();
  const navigate = useNavigate();
  const { data: account } = useUserMe();
  const balance = useBalance(account);
  const paused = !canUseVideoWorkspace(account);
  const { data: session, isPending: sessionPending } = useSession();
  const ownerId = !sessionPending && session?.user.id ? session.user.id : null;
  const feed = useFlowRunFeed(
    projectId,
    !paused && ownerId && ownerId === account?.id ? ownerId : undefined,
  );
  const flow = useNodeFlow(projectId, initial, name, { billingEnabled, paused, server: feed });
  const preview = useFlowRunPreview(flow.document, feed);
  const editor = useNodeFlowEditor(flow, paused, preview.document.nodes);
  const loadImage = useFlowPreviewImages(preview, flow.document, editor.loadImage);
  const videoTrim = useNodeFlowVideoTrim(flow.document, editor);
  const hasSavedViewport =
    initial.viewportInitialized ??
    (initial.nodes.length > 0 ||
      initial.viewport.x !== 0 ||
      initial.viewport.y !== 0 ||
      initial.viewport.zoom !== 1);
  const [imageDisplayZoom, setImageDisplayZoom] = useState(1);
  /** The first move restores the saved view and must not be saved back as a change. */
  const openingView = useRef(false);
  const imageZoomTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (imageZoomTimer.current !== null) clearTimeout(imageZoomTimer.current);
    },
    [],
  );

  const { theme } = useCanvasBackgroundTheme();
  const agentWorking = useAgentStore((state) => state.isWorking);
  const agentStarted = useAgentStore(
    (state) => state.activeProjectId === projectId && state.chatHistory.length > 0,
  );
  const saveAsset = useSaveFromCanvas();
  const [picker, setPicker] = useState<{ nodeId?: string } | null>(null);
  const [libraryOwner, setLibraryOwner] = useState<string | null>(null);
  const [publishOpen, setPublishOpen] = useState(false);
  const [tool, setTool] = useState<NodeFlowPointerTool>(() =>
    window.matchMedia("(pointer: coarse)").matches ? "hand" : "select",
  );
  const [executionGroupId, setExecutionGroupId] = useState<string | null>(null);
  const [templateSeed, setTemplateSeed] = useState<NodeFlowGroupTemplateSeed | null>(null);
  const groupActions = useNodeFlowGroupActions({
    editor,
    document: flow.document,
    openTemplateDialog: (seed) => {
      setTemplateSeed(seed);
      openAssets();
    },
  });
  const stackActions = useNodeFlowStackActions({ editor, document: flow.document });
  const stackDragFeedback = useNodeFlowStackDragFeedback(flow.document);
  const browserExecution = useNodeFlowGroupExecution({
    flow,
    groupId: executionGroupId,
    onReconfirm: (id) => setExecutionGroupId((current) => current ?? id),
    availableMicroUsd: billingEnabled ? balance : undefined,
    billingEnabled,
  });
  const groupExecution = useServerGroupExecution(
    feed,
    flow,
    browserExecution,
    executionGroupId,
    billingEnabled,
  );
  const filmLock = useRef(false);
  const agentRun = useFlowAgentRun({
    feed,
    filmLock,
    recordImageEdit: editor.recordImageEdit,
    flow,
    availableMicroUsd: billingEnabled ? balance : undefined,
    billingEnabled,
  });
  const agentFilm = useFlowAgentFilm({
    flow,
    editor,
    feed,
    run: agentRun,
    lock: filmLock,
    availableMicroUsd: billingEnabled ? balance : undefined,
    billingEnabled,
  });
  const [portalContainer, setPortalContainer] = useState<HTMLElement | null>(null);
  const toggleAgentSide = useAgentStore((state) => state.toggleAgentPanelSide);
  const [saveDialog, setSaveDialog] = useState<{
    id: string;
    ownerId: string;
    items: ReturnType<typeof getNodeFlowSaveTargets>;
  } | null>(null);
  const [showEdges, setShowEdges] = useState(true);
  const [openResultsNodeId, setOpenResultsNodeId] = useState<string | null>(null);
  const uploadIntent = useRef<{
    nodeId?: string;
    position: { x: number; y: number } | null;
  } | null>(null);
  const [uploads] = useState(createNodeFlowUploads);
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
    openAssets();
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
  uploads.sync(locked ? null : ownerId, projectId);
  const uploadLive = useRef({ document: flow.document, editor, locked, ownerId, mounted: true });
  uploadLive.current.document = flow.document;
  uploadLive.current.editor = editor;
  uploadLive.current.locked = locked;
  uploadLive.current.ownerId = ownerId;
  useEffect(() => {
    uploadLive.current.mounted = true;
    return () => {
      uploadLive.current.mounted = false;
      uploads.cancel();
    };
  }, [uploads]);
  const referencePick = useNodeFlowReferencePicking(flow.document, locked, editor);
  const picking = referencePick.targetId !== null;
  const chrome = useNodeFlowChrome({
    nodes: preview.document.nodes,
    disabled: locked || picking,
    onSelectNode: (nodeId) => selectNodeFlowNodes(editor, [nodeId]),
  });
  const left = chrome.state.left;
  const { filmOpen } = chrome.state;
  const [filmShotId, setFilmShotId] = useState<string>();
  const [filmRequest, setFilmRequest] = useState<FilmEditorRequest>();
  const clearFilmRequest = useCallback(() => setFilmRequest(undefined), []);
  const closeFilm = () => chrome.dispatch({ type: "close-film" });
  const libraryOpen = left === "assets" && ownerId !== null && libraryOwner === ownerId;
  const openAssets = () => {
    if (chrome.dispatch({ type: "open-left", panel: "assets" }).left !== "assets") return;
    editor.setMenu(null);
    setLibraryOwner(ownerId);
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
  const {
    handleFiles: uploadFiles,
    inputRef,
    openFilePicker,
    uploadProgress,
    cancelUpload,
  } = useAssetUpload({
    accept: NODE_FLOW_UPLOAD_ACCEPT,
    queue: true,
    onSettled: uploads.settle,
    shrinkImages: true,
    scopeKey: ownerId && !locked ? `${ownerId}:${projectId}` : null,
    onUploaded: async (asset, { file }) => {
      const live = uploadLive.current;
      const batch = uploads.find(file);
      if (!live.mounted || !batch) return;
      if (!asset.r2Url) throw new Error(t("assets.uploadFailed"));
      const existing = live.document.nodes.find((node) => node.id === batch.target?.id);
      if (
        !uploads.canApply(
          file,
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
      } else {
        const position = batch.position;
        const node = live.editor.addNode(type, position ?? undefined, [], media, asset.title);
        if (!node) throw new Error(t("assets.uploadNotApplied"));
        if (position)
          batch.position = {
            x: position.x + getNodeFlowNodeSize(node).width + 100,
            y: position.y,
          };
      }
      if (!(await flow.save())) throw new Error(t("assets.uploadSaveFailed"));
    },
  });
  const startUpload = useRef(uploadFiles);
  startUpload.current = uploadFiles;
  const handleFiles = async (files: FileList) => {
    const live = uploadLive.current;
    const intent = uploadIntent.current;
    uploadIntent.current = null;
    const chosen = Array.from(files);
    const { ownerId: chooser } = live;
    if (!chooser || flow.conflict || chosen.length === 0) return;
    const sameOwner = () => live.mounted && live.ownerId === chooser;
    if (!(await waitWhile(() => sameOwner() && live.locked)) || !sameOwner()) return;
    const target = live.document.nodes.find((node) => node.id === intent?.nodeId);
    if (intent?.nodeId && !target) {
      toast.error(t("missingNode"));
      return;
    }
    const batch = uploads.start(
      {
        ownerId: chooser,
        projectId,
        target: target ?? null,
        position: intent?.position ?? null,
      },
      chosen,
    );
    if (!batch) {
      toast.info(t("assets.uploadWait"));
      return;
    }
    await startUpload.current(chosen, nodeFlowUploadAccept(batch.target));
  };
  const cancelUploads = () => {
    uploads.cancel();
    cancelUpload();
  };
  const drop = useAssetDropZone({ handleFiles, disabled: locked });
  const upload = (nodeId?: string) => {
    if (locked) return;
    if (nodeId && uploads.replacing(nodeId)) {
      toast.info(t("assets.uploadWait"));
      return;
    }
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
  const fit = (nodeIds?: string[]) => {
    void editor.graph.fitView({
      padding: NODE_FLOW_FIT_PADDING,
      minZoom: NODE_FLOW_MIN_ZOOM,
      maxZoom: 1,
      nodes: nodeIds?.map((id) => ({ id })),
      duration: prefersReducedMotion() ? 0 : 300,
    });
  };
  const tidy = () => {
    if (editor.tidyUp()) requestAnimationFrame(() => fit());
  };
  const selectNodesOnly = (nodeIds: readonly string[]) => selectNodeFlowNodes(editor, nodeIds);
  const comments = useFlowComments({
    projectId,
    nodes: flow.document.nodes,
    open: chrome.state.commentsOpen,
    onOpenChange: (open) => chrome.dispatch({ type: open ? "open-comments" : "close-comments" }),
    suspended: picking || filmOpen,
    onStart: () => {
      editor.setMenu(null);
      setOpenResultsNodeId(null);
      selectNodesOnly([]);
    },
  });
  const chooseTool = (next: NodeFlowPointerTool) => {
    comments.stop();
    setTool(next);
  };
  const shotTable = useShotTable({
    projectId,
    editor,
    readDocument: flow.readDocument,
    billed: billingEnabled,
  });
  const openGroupExecution = (groupId: string) => {
    groupExecution.reset(groupId);
    setExecutionGroupId(groupId);
  };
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
  const playFilm = hasFinishedNodeFlowVideo(flow.document)
    ? () => {
        setFilmRequest({ play: true });
        chrome.dispatch({ type: "open-film" });
      }
    : undefined;
  const save = () => void (flow.persistFailed ? flow.retryPersist() : flow.save());
  const toggleAssets = () => {
    if (left === "assets") chrome.dispatch({ type: "close-left", panel: "assets" });
    else openLibrary();
  };
  const setShortcutsOpen = (open: boolean) => {
    if (open !== (chrome.state.popover === "shortcuts"))
      chrome.dispatch({ type: "toggle-popover", popover: "shortcuts" });
  };
  useNodeFlowShellShortcuts((command) => {
    if (command === "toggle-agent") chrome.dispatch({ type: "toggle-agent" });
    else if (command === "save") save();
    else if (command === "search") chrome.dispatch({ type: "open-left", panel: "search" });
    else if (command === "fit") fit();
    else if (command === "actual-size") void editor.graph.zoomTo(1);
    else if (command === "shortcuts") setShortcutsOpen(true);
    else if (command === "comment") comments.togglePicking();
    else chooseTool(command);
  });
  const renameFailed = () => toast.error(t("canvas:page.renameFailed"));
  const reportRenameFailure = useRef(renameFailed);
  reportRenameFailure.current = renameFailed;
  useEffect(() => {
    if (flow.titleSaveOutcome?.saved === false) reportRenameFailure.current();
  }, [flow.titleSaveOutcome]);
  const draftIdea = (prompt: string) => {
    useAgentStore.getState().setComposerDraft(prompt);
    chrome.dispatch({ type: "open-agent" });
    requestAnimationFrame(() =>
      window.document.querySelector<HTMLElement>("[data-agent-composer-input]")?.focus(),
    );
  };
  const menu = {
    projectId,
    title: flow.title,
    onRename: (title: string) => {
      if (!flow.updateTitle(title)) renameFailed();
    },
    saveState,
    onSave: save,
    disabled: locked,
    canUndo: editor.canUndo,
    canRedo: editor.canRedo,
    onUndo: editor.undo,
    onRedo: editor.redo,
    onUpload: () => upload(),
    onFit: () => fit(),
    onShortcuts: () => setShortcutsOpen(true),
    onNew: () => navigate(ROUTES.FLOW_NEW),
    onPublishShowcase: account?.isAdmin ? () => setPublishOpen(true) : undefined,
  } satisfies ComponentProps<typeof NodeFlowWorkbench>["menu"];
  const hand = tool === "hand" && !picking && !comments.picking;
  const empty = flow.document.nodes.length === 0;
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
          (agentFilm.isGenerating(nodeId) ?? feed.owned.has(nodeId)) ||
          audioNode.generating.has(nodeId),
        nodeActivity: (nodeId) =>
          getNodeFlowActivity(nodeId, {
            uploadingNodeId: uploads.replacing(nodeId) ? nodeId : undefined,
            submittingNodeIds: [...flow.submittingNodeIds, ...audioNode.generating.keys(), ...agentFilm.generatingIds],
            serverRuns: feed.active,
            changedNodeIds: preview.changedNodeIds,
          }),
        previewDocument: preview.document,
        stepStartedAt: preview.stepStartedAt,
        pollingError: flow.pollingError,
        imageDisplayZoom,
        onImageLoad: loadImage,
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
        onOpenGroupExecution: openGroupExecution,
        openPlaylistId: chrome.state.playlistId,
        onOpenPlaylist: playlist.open,
        ...videoTrim.contextProps,
        ...audioNode.contextProps,
        onOpenSubjectCreate: requestNodeFlowSubjectCreate,
        onChooseAsset: (nodeId) => setPicker({ nodeId }),
        onDuplicate: (nodeId) => editor.duplicate(nodeId),
        onComment: comments.commentOnNode,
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
        onOpenShotTable: shotTable.open,
        shotTablesWorking: shotTable.working,
      }}
    >
      <div
        ref={chrome.rootRef}
        className="berryon-workflow-canvas relative h-full w-full overflow-hidden"
        style={{
          ...chrome.rootStyle,
          ["--canvas-background" as string]: theme.background,
          ["--canvas-dot" as string]: theme.dot,
        }}
      >
      <div
        className={cn("node-flow-canvas", filmOpen && "isolate")}
        inert={filmOpen}
        data-reference-picking={picking || undefined}
      >
      <div ref={chrome.stageRef} className="node-flow-stage" data-tool={hand ? "hand" : undefined}>
        <NodeFlowClipMetadata
          document={flow.document}
          hydrateClipDuration={flow.hydrateClipDuration}
        />
        <ReactFlow
          {...drop.dropZoneProps}
          onClick={() => setOpenResultsNodeId(null)}
          onDrop={(event) => {
            if (!locked)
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
          nodesDraggable={!locked && !picking && !hand}
          nodesConnectable={!locked && !picking}
          elementsSelectable={!picking}
          edgesReconnectable={false}
          connectOnClick={false}
          deleteKeyCode={null}
          multiSelectionKeyCode="Shift"
          selectionOnDrag={!picking && !hand}
          selectionMode={SelectionMode.Partial}
          panOnScroll
          panOnScrollSpeed={1.2}
          panOnDrag={hand ? [0, 1, 2] : [1, 2]}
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
          onMoveEnd={(event, viewport) => {
            if (imageZoomTimer.current !== null) clearTimeout(imageZoomTimer.current);
            imageZoomTimer.current = setTimeout(() => {
              imageZoomTimer.current = null;
              setImageDisplayZoom(viewport.zoom);
            }, 80);
            const opening = openingView.current && !event;
            openingView.current = false;
            if (opening) return;
            const view = { x: viewport.x, y: viewport.y, zoom: viewport.zoom };
            rememberViewWidth(projectId, view, chrome.stageWidth);
            flow.updateViewport(view);
          }}
          defaultViewport={{ x: 0, y: 0, zoom: 1 }}
          onInit={(instance) => {
            if (migrated || !hasSavedViewport) return;
            openingView.current = true;
            const refit = shouldRefitSavedView({
              nodes: instance
                .getNodes()
                .map((node) => ({ ...node.position, ...instance.getNodesBounds([node]) })),
              view: initial.viewport,
              window: { width: window.innerWidth, height: window.innerHeight },
              savedWidth: recallViewWidth(projectId, initial.viewport),
              stageWidth: chrome.stageWidth,
            });
            if (refit) void instance.fitView(NODE_FLOW_OPENING_FIT);
            else void instance.setViewport(initial.viewport);
          }}
          fitView={migrated ? initial.nodes.length > 0 : !hasSavedViewport}
          fitViewOptions={NODE_FLOW_OPENING_FIT}
          minZoom={NODE_FLOW_MIN_ZOOM}
          maxZoom={2}
        >
          {!picking && editor.selectedIds.length > 1 && (
            <NodeFlowSelectionToolbar ids={editor.selectedIds} />
          )}
          <FlowCommentsLayer comments={comments} />
        </ReactFlow>
        {picking && <NodeFlowReferencePickBanner onExit={referencePick.exit} />}
        {picking && referencePick.hint && <NodeFlowReferencePickHint {...referencePick.hint} />}
        <NodeFlowCanvasOverlays
          document={flow.document}
          editor={editor}
          showEdges={showEdges}
          locked={locked}
          locate={chrome.locate}
          chooseMenuNode={(type) => createNodeFlowMenuNode(editor, flow.document.nodes, type)}
          onShotTable={() => {
            editor.setMenu(null);
            shotTable.open();
          }}
          upload={upload}
          onSaveNodes={openSaveNodes}
          onOpenLibrary={openLibrary}
          onTidy={tidy}
          onComment={comments.commentOnNode}
        />
        {empty && !agentStarted && !editor.menu && !picking && (
          <NodeFlowEmptyState agentOpen={chrome.state.agentOpen} onIdea={draftIdea} />
        )}
        {flow.conflict && (
          <NodeFlowNotice action={t("reload")} onAction={() => window.location.reload()}>
            {flow.saveError}
          </NodeFlowNotice>
        )}
      </div>
        <NodeFlowPanels
          projectId={projectId}
          ownerId={ownerId}
          locked={locked}
          picking={picking}
          document={flow.document}
          editor={editor}
          dropVisible={drop.isDragging}
          inputRef={inputRef}
          handleFiles={handleFiles}
          {...playlist.overlayProps}
          onDownloadPlaylistOriginals={playlist.downloadOriginals}
          onLocatePlaylistSource={chrome.locate}
          {...videoTrim.overlayProps}
          saveDialog={saveDialog}
          onCloseSaveDialog={() => setSaveDialog(null)}
          picker={picker}
          onClosePicker={() => setPicker(null)}
          libraryOpen={libraryOpen}
          templateSeed={templateSeed}
          onTemplateSeedUsed={() => setTemplateSeed(null)}
          chrome={chrome.state}
          dispatchChrome={chrome.dispatch}
          locate={chrome.locate}
        />
      </div>
        <div className={cn("contents", filmOpen && "invisible")}>
        <NodeFlowWorkbench
          menu={menu}
          toolbar={{
            tool,
            onToolChange: chooseTool,
            commenting: comments.picking,
            onToggleComment: comments.togglePicking,
            onAdd: (type) => createNodeFlowStarterNode(editor, type),
            onShotTable: () => {
              comments.stop();
              shotTable.open();
            },
            onUpload: () => upload(),
            above: uploadProgress && (
              <NodeFlowUploadStatus progress={uploadProgress} onCancel={cancelUploads} />
            ),
            disabled: locked,
            labelled: empty && chrome.labelled,
            stacked: chrome.stacked,
          }}
          zoom={{
            onFit: fit,
            selectedIds: editor.selectedIds,
            snapToGrid: editor.snapToGrid,
            onToggleSnap: () => editor.setSnapToGrid(!editor.snapToGrid),
            showEdges,
            onToggleEdges: () => setShowEdges(!showEdges),
            onTidy: locked || flow.document.nodes.length < 2 ? undefined : tidy,
          }}
          agentOpen={chrome.state.agentOpen}
          agentSide={chrome.agentSide}
          agentWorking={agentWorking || agentRun.running || agentFilm.busy}
          onOpenAgent={() => chrome.dispatch({ type: "open-agent" })}
          assetsOpen={libraryOpen}
          panelDocked={isNodeFlowDockedPanel(left)}
          assetsDisabled={locked || !ownerId}
          onToggleAssets={toggleAssets}
          picking={picking}
          onOpenFilm={
            hasFinishedNodeFlowVideo(flow.document)
              ? () => chrome.dispatch({ type: "open-film" })
              : undefined
          }
          tasks={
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
            />
          }
          comments={<FlowCommentsButton comments={comments} />}
          commentsOpen={comments.open}
          share={
            env.VITE_DESKTOP_MODE ? null : (
              <FlowShareDialog key={projectId} projectId={projectId} />
            )
          }
        />
        <FlowCommentsDrawer
          comments={comments}
          threadActions={(thread) =>
            ownerId && !locked && !thread.resolved ? (
              <AskAgentButton
                projectId={projectId}
                thread={thread}
                nodes={flow.document.nodes}
                onOpenAgent={() => chrome.dispatch({ type: "open-agent" })}
              />
            ) : null
          }
        />
        </div>
        <div ref={setPortalContainer} className="node-flow-portal" />
        {ownerId && (
          <NodeFlowAgentDrawer
            key={ownerId}
            projectId={projectId}
            ownerId={ownerId}
            nodeCount={flow.document.nodes.length}
            editor={editor}
            readDocument={flow.readDocument}
            run={agentRun}
            filmAudio={agentFilm}
            onPlayFilm={playFilm}
            summarizedIds={feed.list?.runs.filter((r) => ["active", "stopping", "completed"].includes(r.status) && videoWorkspaceExtension.summarizesRun?.(r)).map((r) => r.id)}
            intro={videoWorkspaceExtension.renderProgress?.({
              document: flow.document,
              runs: feed.list?.runs ?? [],
              onStop: feed.stop,
              onPlay: playFilm,
            })}
            open={chrome.state.agentOpen}
            locked={locked}
            onClose={() => chrome.dispatch({ type: "close-agent" })}
            header={
              filmOpen ? (
                <FilmAgentHeader onBack={closeFilm} />
              ) : (
                <NodeFlowProjectMenu {...menu} variant="embedded" />
              )
            }
            film={
              filmOpen
                ? {
                    selectedShotId: filmShotId,
                    onLocate: (shotId) => setFilmRequest({ shotId }),
                  }
                : undefined
            }
            side={chrome.agentSide}
            onToggleSide={toggleAgentSide}
          />
        )}
        <NodeFlowFilmEditor
          open={filmOpen}
          onOpenChange={(open) => chrome.dispatch({ type: open ? "open-film" : "close-film" })}
          document={flow.document}
          editor={editor}
          ownerId={ownerId}
          locked={locked}
          projectId={projectId}
          name={flow.title}
          agentOpen={chrome.state.agentOpen}
          agentSide={chrome.agentSide}
          agentWorking={agentWorking || agentRun.running || agentFilm.busy}
          onOpenAgent={ownerId ? () => chrome.dispatch({ type: "open-agent" }) : undefined}
          onSelectedShotChange={setFilmShotId}
          onRequestVoice={(shotId, text) =>
            void agentFilm.requestVoice(shotId, text).then((outcome) => {
              if (outcome === "panel") chrome.dispatch({ type: "open-agent" });
            })
          }
          onRemakeShot={(nodeId, approvedMicroUsd) => void flow.run(nodeId, { approvedMicroUsd })}
          failedVoiceIds={agentFilm.failedVoiceIds}
          request={filmRequest}
          onRequestHandled={clearFilmRequest}
        />
        <ShotTableDialog
          controller={shotTable}
          document={flow.document}
          editor={editor}
          locked={locked}
          onReveal={(nodeIds) => {
            selectNodesOnly(nodeIds.length === 1 ? nodeIds : []);
            requestAnimationFrame(() => fit(nodeIds));
          }}
          busyNodeIds={feed.owned}
          onRunNode={(nodeId, approvedMicroUsd) => void flow.run(nodeId, { approvedMicroUsd })}
          onGenerate={openGroupExecution}
          voicesReady={agentFilm.ready}
          onVoices={(lines) => {
            const shown = agentFilm.requestVoices(lines);
            if (shown) chrome.dispatch({ type: "open-agent" });
            return shown;
          }}
          onOpenFilm={() => chrome.dispatch({ type: "open-film" })}
        />
        <NodeFlowShortcutsDialog
          open={chrome.state.popover === "shortcuts"}
          onOpenChange={setShortcutsOpen}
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
        <NodeFlowGroupExecutionDialog
          open={executionGroupId !== null}
          onOpenChange={(next) => {
            if (!next) setExecutionGroupId(null);
          }}
          groupId={executionGroupId}
          document={flow.document}
          availableMicroUsd={billingEnabled ? balance : undefined}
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
