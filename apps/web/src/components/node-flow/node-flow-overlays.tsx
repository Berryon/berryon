import {
  mediaReferenceSchema,
  type NodeFlowDocument,
  type NodeFlowNode,
  type NodeFlowPinColor,
  type SubjectRef,
} from "@repo/shared";
import {
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { AssetDropOverlay, AssetUploadInput } from "@/components/assets/asset-upload";
import { NodeFlowAssetPicker } from "@/components/node-flow/asset-picker";
import { NodeFlowBatchQueue } from "@/components/node-flow/batch-queue";
import type { NodeFlowChromeEvent, NodeFlowChromeState } from "@/components/node-flow/chrome-state";
import {
  type NodeFlowContextAction,
  NodeFlowContextMenu,
} from "@/components/node-flow/context-menu";
import { NodeFlowAddMenuPresence } from "@/components/node-flow/create-menu";
import { FLOW_AGENT_ENABLED } from "@/components/node-flow/feature-flags";
import { NodeFlowFilmDock } from "@/components/node-flow/film-dock";
import { NodeFlowAgentDrawer } from "@/components/node-flow/flow-agent-drawer";
import { NodeFlowGroupFrames } from "@/components/node-flow/group-frames";
import { NodeFlowHistoryPanel } from "@/components/node-flow/history-panel";
import { isComposingKey } from "@/components/node-flow/ime-keyboard";
import { NodeFlowLibrary } from "@/components/node-flow/library";
import { NodeFlowSearch } from "@/components/node-flow/node-search";
import { NodeFlowPins } from "@/components/node-flow/pins";
import { NodeFlowPlaylistEditor } from "@/components/node-flow/playlist-editor";
import { NodeFlowSaveAssetsDialog } from "@/components/node-flow/save-assets-dialog";
import { NodeFlowStackCards } from "@/components/node-flow/stack-cards";
import { NodeFlowSubjectsDialog } from "@/components/node-flow/subjects";
import { NodeFlowVideoTrimDialog } from "@/components/node-flow/video-trim-dialog";
import { downloadFile, encodeImageBlob } from "@/lib/download-utils";
import { isNodeFlowNodeLocked } from "@/lib/node-flow";
import type {
  ApplyFlowAgentOperationsResult,
  FlowAgentApplicableOperation,
} from "@/lib/node-flow-agent-plan";
import { canGroupNodeFlowSelection, groupableNodeFlowNodeIds } from "@/lib/node-flow-groups";
import { insertHistoryResult } from "@/lib/node-flow-history-insert";
import { resolveNodeFlowMenuTargetIds } from "@/lib/node-flow-keys";
import { getNodeFlowPin } from "@/lib/node-flow-pins";
import type { NodeFlowPlaylistOriginalMedia } from "@/lib/node-flow-playlist";
import { getNodeFlowSaveTargets } from "@/lib/node-flow-save-targets";
import {
  resetNodeFlowSubjectCreate,
  useNodeFlowSubjectCreateIntent,
} from "@/lib/node-flow-subject-create-intent";
import type { NodeFlowVideoSegment } from "@/lib/node-flow-video-cut";
import { hasOpenRadixOverlay, isEditableKeyboardTarget } from "@/lib/overlay-keyboard";
import { NODE_FLOW_UPLOAD_ACCEPT } from "@/pages/node-flow/node-flow-upload-batch";
import type { CreateMenu, useNodeFlowEditor } from "@/pages/node-flow/use-node-flow-editor";

type NodeFlowEditor = ReturnType<typeof useNodeFlowEditor>;

/** Context-menu pin actions (frozen `pin-<color>` strings) mapped to the persisted pin colors. */
const PIN_ACTION_COLORS: Partial<Record<NodeFlowContextAction, NodeFlowPinColor>> = {
  "pin-yellow": "yellow",
  "pin-blue": "blue",
  "pin-green": "green",
  "pin-pink": "pink",
  "pin-purple": "purple",
  "pin-orange": "orange",
};

/** Subject refs require Berryon media URLs; canvas media may still carry legacy externals. */
/** Subject refs follow the shared media reference contract (CDN HTTPS + self-host HTTP/RustFS). */
function isSubjectMediaUrl(url: string) {
  return mediaReferenceSchema.safeParse(url).success;
}

/** Image/video media currently on the canvas, mapped to subject reference entries. */
function subjectRefsFromCanvas(nodes: readonly NodeFlowNode[]): SubjectRef[] {
  const seen = new Set<string>();
  const refs: SubjectRef[] = [];
  for (const node of nodes) {
    const media = node.media;
    if (!media || seen.has(media.id)) continue;
    if (node.type !== "image" && node.type !== "video") continue;
    if (!isSubjectMediaUrl(media.url)) continue;
    seen.add(media.id);
    const ref: SubjectRef = { mediaId: media.id, url: media.url, mediaType: node.type };
    if (media.width !== undefined) ref.width = media.width;
    if (media.height !== undefined) ref.height = media.height;
    refs.push(ref);
  }
  return refs;
}

export interface NodeFlowOverlaysProps {
  projectId: string;
  ownerId: string | null;
  locked: boolean;
  picking: boolean;
  document: NodeFlowDocument;
  editor: NodeFlowEditor;
  /** Edge visibility toggle; the display-only stack proxy edges follow it too. */
  showEdges: boolean;
  /** `useAssetDropZone(...).isDragging`: the drop hint only. */
  dropVisible: boolean;
  inputRef: RefObject<HTMLInputElement | null>;
  handleFiles: (files: FileList) => Promise<void>;
  restorableRailMenu: CreateMenu | null;
  railHover: {
    completeExit: (menu: CreateMenu | null) => void;
    close: () => void;
    enter: () => void;
    leave: () => void;
  };
  chooseMenuNode: (type: NodeFlowNode["type"]) => void;
  upload: (nodeId?: string) => void;
  onSaveNodes: (nodeIds: string[]) => void;
  onOpenLibrary: () => void;
  saveDialog: {
    id: string;
    ownerId: string;
    items: ReturnType<typeof getNodeFlowSaveTargets>;
  } | null;
  onCloseSaveDialog: () => void;
  picker: { nodeId?: string } | null;
  onClosePicker: () => void;
  libraryOpen: boolean;
  /** Chrome panel state (left dock, film drawer, popovers); see chrome-state.ts. */
  chrome: NodeFlowChromeState;
  dispatchChrome: (event: NodeFlowChromeEvent) => void;
  /** Selects and centers a node (search, history, pins, film shots). */
  locate: (nodeId: string) => void;
  /** Bumped by the top-right Export button. */
  revealExportRequest: number;
  /** Element inside the tasks popover where the batch queue renders while expanded. */
  batchHost: HTMLElement | null;
  batchOpen: boolean;
  readDocument?: () => NodeFlowDocument;
  conflict?: boolean;
  /** Submits one node's generation; the batch queue panel drives it sequentially. */
  runNode: (
    nodeId: string,
  ) =>
    | Promise<import("@/pages/node-flow/use-node-flow").NodeFlowRunOutcome | undefined>
    | Promise<void>;
  openPlaylistId: string | null;
  onClosePlaylist: () => void;
  onExportPlaylist: (
    plan: import("@/lib/node-flow-timeline").NodeFlowTimelinePlan,
    mode: import("@/components/node-flow/playlist-editor").NodeFlowPlaylistExportMode,
  ) => Promise<void>;
  onDownloadPlaylistOriginals: (clips: NodeFlowPlaylistOriginalMedia[]) => Promise<void>;
  onLocatePlaylistSource: (nodeId: string) => void;
  trimVideoNodeId: string | null;
  onCloseTrimVideo: () => void;
  onCreateVideoSegments: (
    node: import("@repo/shared").NodeFlowNode,
    segments: NodeFlowVideoSegment[],
    mode: "trim" | "smart",
  ) => Promise<void>;
  onApplyFlowOperations?: (
    operations: readonly FlowAgentApplicableOperation[],
  ) => ApplyFlowAgentOperationsResult | null;
}

/**
 * Canvas overlays and the docked chrome panels layered on top of the main React Flow surface:
 * the left dock (library, search, history, legacy playlist editor; templates render from the
 * page), the bottom film dock and the batch queue host. Which panel is open comes from the
 * chrome reducer, so no two of them can claim the same region.
 */
export function NodeFlowOverlays({
  projectId,
  ownerId,
  locked,
  picking,
  document,
  editor,
  showEdges,
  dropVisible,
  inputRef,
  handleFiles,
  restorableRailMenu,
  railHover,
  chooseMenuNode,
  upload,
  onSaveNodes,
  onOpenLibrary,
  saveDialog,
  onCloseSaveDialog,
  picker,
  onClosePicker,
  libraryOpen,
  chrome,
  dispatchChrome,
  locate,
  revealExportRequest,
  batchHost,
  batchOpen,
  readDocument,
  conflict = false,
  runNode,
  openPlaylistId,
  onClosePlaylist,
  onExportPlaylist,
  onDownloadPlaylistOriginals,
  onLocatePlaylistSource,
  trimVideoNodeId,
  onCloseTrimVideo,
  onCreateVideoSegments,
  onApplyFlowOperations,
}: NodeFlowOverlaysProps) {
  const { t } = useTranslation("nodeFlow");
  const [subjectsOpen, setSubjectsOpen] = useState(false);
  const closeLeft = (panel: NodeFlowChromeState["left"] & string) =>
    dispatchChrome({ type: "close-left", panel });
  const pendingSubjectCreate = useNodeFlowSubjectCreateIntent();
  const [subjectCreateIntent, setSubjectCreateIntent] = useState<{
    name: string;
    nonce: number;
  } | null>(null);
  useEffect(() => {
    if (!pendingSubjectCreate) return;
    setSubjectCreateIntent(pendingSubjectCreate);
    setSubjectsOpen(true);
    resetNodeFlowSubjectCreate();
  }, [pendingSubjectCreate]);
  const canvasRefs = useMemo(() => subjectRefsFromCanvas(document.nodes), [document.nodes]);
  const menuNode = document.nodes.find((node) => node.id === editor.menu?.nodeId);
  const groupIdForNode = (nodeId: string | undefined) =>
    nodeId ? (document.groups?.find((group) => group.nodeIds.includes(nodeId))?.id ?? null) : null;
  const downloadMedia = async () => {
    if (!menuNode?.media) return;
    const result = await downloadFile(
      menuNode.media.url,
      `${menuNode.title || menuNode.type}.${menuNode.type === "image" ? "png" : "mp4"}`,
    );
    if (!result.success) toast.error(t("media.downloadFailed"));
  };
  const copyMedia = async () => {
    if (!menuNode?.media) return;
    try {
      const png = fetch(menuNode.media.url).then(async (response) => {
        if (!response.ok) throw new Error("image-fetch-failed");
        return encodeImageBlob(await response.blob(), "png");
      });
      await navigator.clipboard.write([new ClipboardItem({ "image/png": png })]);
    } catch {
      toast.error(t("media.copyFailed"));
    }
  };
  const targetIds = resolveNodeFlowMenuTargetIds(menuNode?.id, editor.selectedIds);
  const contextAction = (action: NodeFlowContextAction) => {
    // A removed menu target must never fall back to a different selection.
    if (locked || (editor.menu?.nodeId && !menuNode)) return;
    const pinColor = PIN_ACTION_COLORS[action];
    if (pinColor) {
      // Pin colors write the node document through the editor's single-commit action.
      if (menuNode) editor.setNodePin(menuNode.id, pinColor);
      return;
    }
    switch (action) {
      case "copy":
        void editor.copy(targetIds);
        break;
      case "paste":
        void editor.paste();
        break;
      case "duplicate":
        if (targetIds.length > 0) editor.duplicate(targetIds);
        break;
      case "delete":
        editor.remove(targetIds);
        break;
      case "group": {
        const groupable = groupableNodeFlowNodeIds(document, targetIds);
        const grouped = editor.groupSelection(groupable);
        if (grouped) toast.success(t("selection.grouped", { count: groupable.length }));
        else toast.error(t("selection.groupFailed"));
        break;
      }
      case "ungroup": {
        const groupId = groupIdForNode(editor.menu?.nodeId);
        const ungrouped = groupId ? editor.ungroupGroup(groupId) : false;
        if (ungrouped) toast.success(t("selection.ungrouped"));
        else toast.error(t("selection.groupFailed"));
        break;
      }
      case "pin-clear":
        if (menuNode) editor.setNodePin(menuNode.id, null);
        break;
      case "save":
        onSaveNodes(targetIds);
        break;
      case "copyMedia":
        void copyMedia();
        break;
      case "download":
        void downloadMedia();
        break;
      case "upload":
        upload();
        break;
      case "assets":
        onOpenLibrary();
        break;
      case "undo":
        editor.undo();
        break;
      case "redo":
        editor.redo();
        break;
      case "add": {
        const menu = editor.menu;
        if (menu)
          requestAnimationFrame(() =>
            editor.setMenu({ ...menu, kind: "add", variant: "canvas", sourceIds: [] }),
          );
        break;
      }
    }
  };
  return (
    <>
      <AssetDropOverlay visible={dropVisible} label={t("dropImages")} />
      <AssetUploadInput
        inputRef={inputRef}
        handleFiles={handleFiles}
        accept={NODE_FLOW_UPLOAD_ACCEPT}
      />
      <NodeFlowGroupFrames />
      <NodeFlowStackCards showEdges={showEdges} />
      <NodeFlowAddMenuPresence
        menu={editor.menu?.kind === "add" ? editor.menu : null}
        contextNodeType={(() => {
          if (
            editor.menu?.kind !== "add" ||
            (editor.menu.variant !== "input" && editor.menu.variant !== "output")
          )
            return undefined;
          const type = document.nodes.find((node) => node.id === editor.menu?.sourceIds[0])?.type;
          return type === "playlist" ? undefined : type;
        })()}
        recoverOnHover={!!restorableRailMenu && !editor.menu && !locked}
        onExitComplete={() => railHover.completeExit(restorableRailMenu)}
        onClose={railHover.close}
        onCreate={chooseMenuNode}
        onUpload={upload}
        onMouseEnter={railHover.enter}
        onMouseLeave={railHover.leave}
      />
      <NodeFlowContextMenu
        open={!!editor.menu && editor.menu.kind !== "add"}
        point={editor.menu?.point ?? { x: 0, y: 0 }}
        nodeId={editor.menu?.nodeId}
        nodeType={menuNode && menuNode.type !== "playlist" ? menuNode.type : undefined}
        hasMedia={!!menuNode?.media}
        canDelete={
          !!menuNode &&
          !locked &&
          targetIds.length > 0 &&
          targetIds.every((id) => !isNodeFlowNodeLocked(document, id))
        }
        canPaste={editor.canPaste}
        canUndo={editor.canUndo}
        canRedo={editor.canRedo}
        canSave={!!menuNode && getNodeFlowSaveTargets(document, targetIds).length > 0}
        canCopyMedia={menuNode?.type === "image" && !!menuNode.media}
        canGroup={canGroupNodeFlowSelection(document, targetIds)}
        groupedNodeId={groupIdForNode(editor.menu?.nodeId)}
        nodePin={getNodeFlowPin(menuNode)}
        onAction={contextAction}
        onClose={() => editor.setMenu(null)}
      />
      {saveDialog && saveDialog.ownerId === ownerId && (
        <NodeFlowSaveAssetsDialog
          key={`${ownerId}:${projectId}:${saveDialog.id}`}
          open
          items={saveDialog.items}
          disabled={locked}
          onOpenChange={(open) => {
            if (!open) onCloseSaveDialog();
          }}
        />
      )}
      <NodeFlowAssetPicker
        open={picker !== null}
        selectionKey={`${projectId}:${picker?.nodeId ?? "new"}`}
        onOpenChange={(open) => {
          if (!open) onClosePicker();
        }}
        disabled={locked}
        onSelect={(media) => {
          if (picker?.nodeId) editor.updateNode(picker.nodeId, { media, size: undefined });
          else editor.addNode("image", undefined, [], media);
        }}
      />
      <NodeFlowLibrary
        open={libraryOpen}
        ownerId={ownerId}
        projectId={projectId}
        disabled={locked || picking}
        onClose={() => closeLeft("assets")}
        onInsert={(type, media, title) =>
          !!editor.addNode(type, undefined, [], media, title, "output", "preserve")
        }
        onOpenSubjects={() => setSubjectsOpen(true)}
      />
      <NodeFlowSubjectsDialog
        open={subjectsOpen}
        onOpenChange={(next) => {
          setSubjectsOpen(next);
          if (!next) setSubjectCreateIntent(null);
        }}
        canvasRefs={canvasRefs}
        createIntent={subjectCreateIntent}
      />
      <NodeFlowSearch
        open={chrome.left === "search"}
        onOpenChange={(open) => {
          if (!open) closeLeft("search");
        }}
        nodes={document.nodes}
        onLocate={locate}
      />
      <NodeFlowHistoryPanel
        projectId={projectId}
        open={chrome.left === "history"}
        disabled={locked || picking}
        onClose={() => closeLeft("history")}
        onInsert={(task, result) =>
          insertHistoryResult(editor, {
            disabled: locked || picking,
            task,
            result,
            untitledTitle: t("history.untitled"),
          })
        }
      />
      <NodeFlowPins document={document} editor={editor} onLocate={locate} />
      <NodeFlowFilmDock
        ownerId={ownerId}
        document={document}
        editor={editor}
        locked={locked}
        open={chrome.filmOpen}
        tab={chrome.filmTab}
        onToggle={() => dispatchChrome({ type: "toggle-film" })}
        onClose={() => dispatchChrome({ type: "close-film" })}
        onSelectTab={(tab) => dispatchChrome({ type: "select-tab", tab })}
        onLocate={locate}
        revealExportRequest={revealExportRequest}
      />
      {/* Mounted for the whole session so the scheduler keeps running while the popover is closed. */}
      <NodeFlowBatchQueue
        document={document}
        readDocument={readDocument}
        conflict={conflict}
        projectId={projectId}
        runNode={runNode}
        open={batchOpen}
        container={batchHost}
      />
      {FLOW_AGENT_ENABLED && onApplyFlowOperations && (
        <NodeFlowAgentDrawer
          projectId={projectId}
          document={document}
          selectedNodeIds={editor.selectedIds}
          open={chrome.agentOpen}
          locked={locked}
          onOpenChange={(open) => {
            if (!open) dispatchChrome({ type: "close-agent" });
          }}
          onApplyOperations={onApplyFlowOperations}
          onUndo={editor.undo}
          canUndo={editor.canUndo}
        />
      )}
      {trimVideoNodeId &&
        (() => {
          const trimNode = document.nodes.find(
            (node) => node.id === trimVideoNodeId && node.type === "video",
          );
          if (!trimNode) return null;
          return (
            <NodeFlowVideoTrimDialog
              node={trimNode}
              open
              onOpenChange={(next) => {
                if (!next) onCloseTrimVideo();
              }}
              locked={locked}
              onCreateSegments={onCreateVideoSegments}
            />
          );
        })()}
      {openPlaylistId && chrome.left === "playlist" && (
        <LegacyPlaylistSlot onClose={onClosePlaylist}>
          <NodeFlowPlaylistEditor
            document={document}
            editor={editor}
            playlistId={openPlaylistId}
            locked={locked}
            onClose={onClosePlaylist}
            onExport={onExportPlaylist}
            onDownloadOriginals={onDownloadPlaylistOriginals}
            onLocate={onLocatePlaylistSource}
          />
        </LegacyPlaylistSlot>
      )}
    </>
  );
}

/**
 * The legacy playlist editor in the left dock slot. It opens from its node card, so focus moves
 * into it on open and Escape inside it closes it like every other docked panel.
 */
function LegacyPlaylistSlot({ children, onClose }: { children: ReactNode; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current
      ?.querySelector<HTMLElement>("button:not(:disabled)")
      ?.focus({ preventScroll: true });
  }, []);
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: a layout-free wrapper that only routes Escape from the editor it contains
    <div
      ref={ref}
      className="nf-left-dock-slot"
      data-canvas-shortcuts="off"
      onKeyDown={(event: KeyboardEvent<HTMLDivElement>) => {
        if (
          event.key !== "Escape" ||
          event.repeat ||
          event.defaultPrevented ||
          isComposingKey(event.nativeEvent) ||
          isEditableKeyboardTarget(event.target) ||
          hasOpenRadixOverlay()
        )
          return;
        event.preventDefault();
        onClose();
      }}
    >
      {children}
    </div>
  );
}
