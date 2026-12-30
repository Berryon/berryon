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
import type { NodeFlowChromeEvent, NodeFlowChromeState } from "@/components/node-flow/chrome-state";
import {
  type NodeFlowContextAction,
  NodeFlowContextMenu,
} from "@/components/node-flow/context-menu";
import { NodeFlowAddMenuPresence } from "@/components/node-flow/create-menu";
import { NodeFlowGroupFrames } from "@/components/node-flow/group-frames";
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
import { canGroupNodeFlowSelection, groupableNodeFlowNodeIds } from "@/lib/node-flow-groups";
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
import type { NodeFlowEditor } from "@/pages/node-flow/use-node-flow-editor";
import type { NodeFlowGroupTemplateSeed } from "@/pages/node-flow/use-node-flow-group-actions";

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

export interface NodeFlowCanvasOverlaysProps {
  document: NodeFlowDocument;
  editor: NodeFlowEditor;
  /** Edge visibility toggle; the display-only stack proxy edges follow it too. */
  showEdges: boolean;
  locked: boolean;
  /** Selects and centers a node. */
  locate: (nodeId: string) => void;
  chooseMenuNode: (type: NodeFlowNode["type"]) => void;
  onShotTable: () => void;
  upload: (nodeId?: string) => void;
  onSaveNodes: (nodeIds: string[]) => void;
  onOpenLibrary: () => void;
  onTidy: () => void;
  onComment: (nodeId: string, point: { x: number; y: number }) => void;
}

/** Layers that share the canvas coordinates: group frames, stacks, pins and the canvas menus. */
export function NodeFlowCanvasOverlays({
  document,
  editor,
  showEdges,
  locked,
  locate,
  chooseMenuNode,
  onShotTable,
  upload,
  onSaveNodes,
  onOpenLibrary,
  onTidy,
  onComment,
}: NodeFlowCanvasOverlaysProps) {
  const { t } = useTranslation("nodeFlow");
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
    if (action === "comment") {
      if (menuNode && editor.menu) onComment(menuNode.id, editor.menu.point);
      return;
    }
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
      case "tidy":
        onTidy();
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
        onClose={() => editor.setMenu(null)}
        onCreate={chooseMenuNode}
        onShotTable={onShotTable}
        onUpload={upload}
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
        canTidy={document.nodes.length > 1}
        canComment={!!menuNode}
        canSave={!!menuNode && getNodeFlowSaveTargets(document, targetIds).length > 0}
        canCopyMedia={menuNode?.type === "image" && !!menuNode.media}
        canGroup={canGroupNodeFlowSelection(document, targetIds)}
        groupedNodeId={groupIdForNode(editor.menu?.nodeId)}
        nodePin={getNodeFlowPin(menuNode)}
        onAction={contextAction}
        onClose={() => editor.setMenu(null)}
      />
      <NodeFlowPins document={document} editor={editor} onLocate={locate} />
    </>
  );
}

export interface NodeFlowPanelsProps {
  projectId: string;
  ownerId: string | null;
  locked: boolean;
  picking: boolean;
  document: NodeFlowDocument;
  editor: NodeFlowEditor;
  /** `useAssetDropZone(...).isDragging`: the drop hint only. */
  dropVisible: boolean;
  inputRef: RefObject<HTMLInputElement | null>;
  handleFiles: (files: FileList) => Promise<void>;
  saveDialog: {
    id: string;
    ownerId: string;
    items: ReturnType<typeof getNodeFlowSaveTargets>;
  } | null;
  onCloseSaveDialog: () => void;
  picker: { nodeId?: string } | null;
  onClosePicker: () => void;
  libraryOpen: boolean;
  /** A group being saved as a template; the library opens on its templates with it. */
  templateSeed: NodeFlowGroupTemplateSeed | null;
  onTemplateSeedUsed: () => void;
  chrome: NodeFlowChromeState;
  dispatchChrome: (event: NodeFlowChromeEvent) => void;
  locate: (nodeId: string) => void;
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
}

/** Docked panels and dialogs beside or above the canvas. */
export function NodeFlowPanels({
  projectId,
  ownerId,
  locked,
  picking,
  document,
  editor,
  dropVisible,
  inputRef,
  handleFiles,
  saveDialog,
  onCloseSaveDialog,
  picker,
  onClosePicker,
  libraryOpen,
  templateSeed,
  onTemplateSeedUsed,
  chrome,
  dispatchChrome,
  locate,
  openPlaylistId,
  onClosePlaylist,
  onExportPlaylist,
  onDownloadPlaylistOriginals,
  onLocatePlaylistSource,
  trimVideoNodeId,
  onCloseTrimVideo,
  onCreateVideoSegments,
}: NodeFlowPanelsProps) {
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
  return (
    <>
      <AssetDropOverlay visible={dropVisible} label={t("dropImages")} />
      <AssetUploadInput
        inputRef={inputRef}
        handleFiles={handleFiles}
        accept={NODE_FLOW_UPLOAD_ACCEPT}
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
        onClose={() => {
          closeLeft("assets");
          onTemplateSeedUsed();
        }}
        onInsert={(type, media, title) =>
          !!editor.addNode(type, undefined, [], media, title, "output", "preserve")
        }
        onOpenSubjects={() => setSubjectsOpen(true)}
        editor={editor}
        canvasRefs={canvasRefs}
        templateSeed={templateSeed}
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
          if (open) dispatchChrome({ type: "open-left", panel: "search" });
          else closeLeft("search");
        }}
        nodes={document.nodes}
        onLocate={locate}
      />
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
