import { ArrowsOutIcon, FilmStripIcon, FrameCornersIcon, SparkleIcon } from "@phosphor-icons/react";
import type { NodeFlowMedia, NodeFlowNode, NodeFlowRunRecord, VideoToolInput } from "@repo/shared";
import {
  Handle,
  type NodeProps,
  NodeResizer,
  NodeToolbar,
  type NodeTypes,
  Position,
  useConnection,
  useStore,
} from "@xyflow/react";
import { useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { downloadFileWithFallback } from "@/lib/download-utils";
import {
  canConnectNodeFlow,
  getNodeFlowNodeSize,
  getNodeFlowRun,
  isNodeFlowNodeLocked,
  isNodeFlowRunActive,
} from "@/lib/node-flow";
import { resolveNodeFlowBranchSourceIds } from "@/lib/node-flow-branch";
import type { NodeFlowImageEditSource } from "@/lib/node-flow-image-edit-types";
import { getNodeFlowPin } from "@/lib/node-flow-pins";
import { getNodeFlowReferences, getNodeFlowUpstreamText } from "@/lib/node-flow-references";
import { getNodeFlowDisplayMedia } from "@/lib/node-flow-result-preview";
import { getNodeFlowResultCount } from "@/lib/node-flow-results";
import { getNodeFlowErrorKey, getNodeFlowRunLifecycle } from "@/lib/node-flow-run-lifecycle";
import { cn } from "@/lib/utils";
import { FlowImageEditDialog } from "./ai-image-edit-dialog";
import { NodeFlowAudioNodeCard } from "./audio-node";
import { NodeFlowAudioNodePanel } from "./audio-node-panel";
import { NodeFlowComposer } from "./composer";
import { useNodeFlowUI } from "./context";
import { FlowIcon } from "./flow-icons";
import { NodeFlowCropDialog } from "./image-crop-dialog";
import { useNodeFlowImageEdit } from "./image-edit-context";
import { NodeFlowImageMoreMenu } from "./image-more-menu";
import { NodeFlowResizeDialog } from "./image-resize-dialog";
import { NodeFlowMediaPreview } from "./media-preview";
import { NodeFlowRunStatus } from "./node-flow-run-status";
import { NodeFlowNodeTitle } from "./node-title";
import { NodeFlowPlaylistNodeCard } from "./playlist-node";
import { NodeFlowPrimaryImage } from "./primary-image";
import { NodeFlowReferencePickTarget } from "./reference-picking";
import { FlowTooltip } from "./reference-tooltip";
import { NodeFlowResultsGallery } from "./results-gallery";
import { NodeFlowTextAiPanel } from "./text-ai-panel";
import { NodeFlowTextEditor } from "./text-editor";
import { NodeFlowTextBody } from "./text-node";
import { NodeFlowVideoPlayer } from "./video-player";
import { VideoToolDialog } from "./video-tool-dialog";
import { nodeFlowWheelGuard } from "./wheel-guard";
import "./nodes.css";
import "./pin-badge.css";

function NodePort({
  id,
  direction,
  locked,
}: {
  id: string;
  direction: "input" | "output";
  locked: boolean;
}) {
  const { t } = useTranslation("nodeFlow");
  const ui = useNodeFlowUI();
  const pointerStart = useRef({ x: 0, y: 0 });
  // RF stores selection; a primitive selector keeps this node from re-rendering on every drag.
  const selectedIdsValue = useStore((state) =>
    state.nodes
      .filter((node) => node.selected)
      .map((node) => node.id)
      .join("|"),
  );
  // RF09: capture branch sources on pointerdown, before a click-driven selection change could
  // collapse the multi-selection to the clicked node.
  const branchSources = useRef<string[] | null>(null);
  const selectedIds = selectedIdsValue ? selectedIdsValue.split("|") : [];
  const selected = selectedIds.includes(id);
  const readBranchSources = () => resolveNodeFlowBranchSourceIds(id, selectedIds);
  const input = direction === "input";
  return (
    <Handle
      type={input ? "target" : "source"}
      position={input ? Position.Left : Position.Right}
      id={direction}
      isConnectable={!locked}
      className={cn("nf-port", input ? "nf-port-left" : "nf-port-right")}
    >
      <button
        type="button"
        // Keyboard/AT reachability (RF09 S2): roving tabindex keeps the canvas at one tab stop per
        // node until it is selected; the port then opens the create menu on Enter/Space using the
        // live selection as branch sources. Disabled ports opt out natively when locked.
        tabIndex={selected ? 0 : -1}
        className="nf-port-hit nodrag nopan"
        disabled={locked}
        aria-label={t(input ? "inputPort" : "outputPort")}
        aria-haspopup="menu"
        onPointerDown={(event) => {
          pointerStart.current = { x: event.clientX, y: event.clientY };
          branchSources.current = readBranchSources();
        }}
        onClick={(event) => {
          event.stopPropagation();
          if (
            event.detail !== 0 &&
            Math.hypot(
              event.clientX - pointerStart.current.x,
              event.clientY - pointerStart.current.y,
            ) > 4
          ) {
            // The pointer became a drag/connection; do not let a later keyboard activation reuse
            // this stale pointerdown selection snapshot.
            branchSources.current = null;
            return;
          }
          let point = { x: event.clientX, y: event.clientY };
          if (event.detail === 0) {
            const bounds = event.currentTarget.getBoundingClientRect();
            point = { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 };
          }
          // Keyboard/AT activation (detail 0) has no pointerdown snapshot; read the live selection.
          const sources =
            event.detail === 0
              ? readBranchSources()
              : (branchSources.current ?? readBranchSources());
          branchSources.current = null;
          ui.onOpenCreateMenu(point, sources, direction);
        }}
      >
        <div className="nf-port-plus-motion">
          <FlowIcon
            className="nf-port-plus"
            strokeWidth={2}
            name={input ? "connection-plus-left" : "connection-plus-right"}
          />
        </div>
      </button>
    </Handle>
  );
}

function MediaTools({ node, onPreview }: { node: NodeFlowNode; onPreview: () => void }) {
  const { t } = useTranslation("nodeFlow");
  const ui = useNodeFlowUI();
  const imageEdit = useNodeFlowImageEdit();
  const [videoTool, setVideoTool] = useState<VideoToolInput["tool"] | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [cropOpen, setCropOpen] = useState(false);
  const [resizeOpen, setResizeOpen] = useState(false);
  const imageSource = useMemo<NodeFlowImageEditSource | null>(() => {
    if (node.type !== "image" || !node.media) return null;
    // Dimensional fallbacks: media metadata, then the calibrated display size, then 1. A positive
    // fallback is authoritative; only legacy nodes without dimensions open at 1x1 until resized.
    const displaySize =
      node.imageDisplayMetadata?.url === node.media.url ? node.imageDisplayMetadata : null;
    return {
      nodeId: node.id,
      url: node.media.url,
      width: node.media.width ?? displaySize?.width ?? 1,
      height: node.media.height ?? displaySize?.height ?? 1,
      title: node.title,
    };
  }, [node]);
  const canEditImage =
    imageEdit !== null &&
    imageSource !== null &&
    !ui.disabled &&
    !isNodeFlowNodeLocked(ui.document, node.id);
  return (
    <>
      {videoTool && node.type === "video" && node.media && ui.projectId && ui.onVideoEdit && (
        <VideoToolDialog
          key={node.media.url + videoTool}
          nodeId={node.id}
          videoUrl={node.media.url}
          tool={videoTool}
          projectId={ui.projectId}
          nodes={ui.document.nodes}
          disabled={ui.disabled || isNodeFlowNodeLocked(ui.document, node.id)}
          onSubmit={ui.onVideoEdit}
          onClose={() => setVideoTool(null)}
        />
      )}
      {editOpen && imageSource && ui.projectId && ui.onImageEdit && (
        <FlowImageEditDialog
          key={imageSource.nodeId + imageSource.url}
          source={imageSource}
          projectId={ui.projectId}
          onSubmit={ui.onImageEdit}
          onClose={() => setEditOpen(false)}
          disabled={!canEditImage}
        />
      )}
      <div
        className={cn("nf-media-tools", node.type !== "image" && "nf-media-tools-compact")}
        ref={nodeFlowWheelGuard}
      >
        <div className="nf-media-tool-group">
          {node.type === "image" && (
            <>
              {ui.onImageEdit && (
                <FlowTooltip label={t("aiEdit.title")}>
                  <span className="nf-media-tool-anchor">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="nf-media-tool"
                      disabled={!canEditImage}
                      aria-label={t("aiEdit.title")}
                      aria-haspopup="dialog"
                      onClick={(event) => {
                        event.currentTarget.focus({ preventScroll: true });
                        setEditOpen(true);
                      }}
                    >
                      <SparkleIcon aria-hidden />
                    </Button>
                  </span>
                </FlowTooltip>
              )}
              <FlowTooltip label={t("p1.tools.crop")}>
                <span className="nf-media-tool-anchor">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="nf-media-tool"
                    disabled={!canEditImage}
                    aria-label={t("p1.tools.crop")}
                    onClick={() => setCropOpen(true)}
                  >
                    <FlowIcon name="toolbar-crop" />
                  </Button>
                </span>
              </FlowTooltip>
              <FlowTooltip label={t("p1.tools.resize")}>
                <span className="nf-media-tool-anchor">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="nf-media-tool"
                    disabled={!canEditImage}
                    aria-label={t("p1.tools.resize")}
                    onClick={() => setResizeOpen(true)}
                  >
                    <FrameCornersIcon aria-hidden />
                  </Button>
                </span>
              </FlowTooltip>
              <NodeFlowImageMoreMenu
                source={imageSource}
                disabled={!canEditImage}
                onSplit={async (grid) => {
                  // Return the real pipeline promise: the menu keeps its splitting state (and
                  // blocks a second split) until the uploads and the batch insert finish.
                  if (!imageSource) return;
                  await imageEdit?.splitImageToGrid(imageSource, grid);
                }}
              />
            </>
          )}
        </div>
        {node.type === "video" &&
          node.media &&
          ui.onVideoEdit &&
          ui.projectId &&
          (["extend", "edit", "upscale"] as const).map((tool) => {
            const Icon = { extend: FilmStripIcon, edit: SparkleIcon, upscale: ArrowsOutIcon }[tool];
            const label = t(`videoTools.${tool}`);
            return (
              <FlowTooltip key={tool} label={label}>
                <span className="nf-media-tool-anchor">
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    className="nf-media-tool"
                    disabled={ui.disabled || isNodeFlowNodeLocked(ui.document, node.id)}
                    aria-label={label}
                    aria-haspopup="dialog"
                    onClick={(event) => {
                      event.currentTarget.focus({ preventScroll: true });
                      setVideoTool(tool);
                    }}
                  >
                    <Icon aria-hidden />
                  </Button>
                </span>
              </FlowTooltip>
            );
          })}
        {node.type === "video" && node.media && (
          <FlowTooltip label={t("media.trim")}>
            <span className="nf-media-tool-anchor">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="nf-media-tool"
                data-video-trim="true"
                aria-label={t("media.trim")}
                aria-haspopup="dialog"
                disabled={ui.disabled || !ui.onTrimVideo}
                onClick={(event) => {
                  // Safari does not focus buttons on pointer activation.
                  event.currentTarget.focus({ preventScroll: true });
                  ui.onTrimVideo?.(node.id);
                }}
              >
                <FlowIcon name="toolbar-edit" />
              </Button>
            </span>
          </FlowTooltip>
        )}
        <div className="nf-media-tool-group">
          <FlowTooltip label={t(node.origin ? "saveResult" : "media.alreadySaved")}>
            <span className="nf-media-tool-anchor">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="nf-media-tool"
                disabled={ui.disabled || !node.media || !node.origin}
                aria-label={t(node.origin ? "saveResult" : "media.alreadySaved")}
                onClick={() => ui.onSaveNodes([node.id])}
              >
                <FlowIcon name="toolbar-save" />
              </Button>
            </span>
          </FlowTooltip>
          <FlowTooltip label={t("p1.tools.download")}>
            <span className="nf-media-tool-anchor">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="nf-media-tool"
                aria-label={t("p1.tools.download")}
                onClick={() => {
                  if (node.media)
                    void downloadFileWithFallback(node.media.url, node.title || node.id);
                }}
              >
                <FlowIcon name="toolbar-download" />
              </Button>
            </span>
          </FlowTooltip>
          <FlowTooltip label={t("media.preview")}>
            <span className="nf-media-tool-anchor">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="nf-media-tool"
                aria-label={t("media.preview")}
                onClick={onPreview}
              >
                <FlowIcon name="toolbar-expand" />
              </Button>
            </span>
          </FlowTooltip>
        </div>
      </div>
      {imageSource && (
        <>
          <NodeFlowCropDialog
            open={cropOpen}
            source={imageSource}
            onOpenChange={setCropOpen}
            onConfirm={async (rect) => {
              if (!imageEdit) throw new Error(t("imageTools.insertFailed"));
              await imageEdit.cropImage(imageSource, rect);
              setCropOpen(false);
            }}
          />
          <NodeFlowResizeDialog
            open={resizeOpen}
            source={imageSource}
            onOpenChange={setResizeOpen}
            onConfirm={async (size) => {
              if (!imageEdit) throw new Error(t("imageTools.insertFailed"));
              await imageEdit.resizeImage(imageSource, size);
              setResizeOpen(false);
            }}
          />
        </>
      )}
    </>
  );
}

function ComposerToolbar({
  node,
  visible,
  zoom,
}: {
  node: NodeFlowNode;
  visible: boolean;
  zoom: number;
}) {
  if (!visible) return null;
  return (
    <NodeToolbar
      nodeId={node.id}
      isVisible
      position={Position.Bottom}
      offset={Math.round(8 * zoom + 8)}
      className="nodrag nopan nowheel"
    >
      {node.type === "text" ? (
        <NodeFlowTextAiPanel node={node} visible />
      ) : (
        <NodeFlowComposer node={node} visible />
      )}
    </NodeToolbar>
  );
}

export function resolveAudioNodeError(
  run: NodeFlowRunRecord | undefined,
  t: (key: string) => string,
  exists: (key: string) => boolean,
): string | undefined {
  if (run?.status !== "failed") return undefined;
  if (run.errorCode) {
    return t(getNodeFlowErrorKey(run.errorCode));
  }
  if (!run.taskId && run.error && exists(run.error)) {
    return t(run.error);
  }
  return t("audioNode.failed");
}

function FlowNode({ id, selected, width, height, data }: NodeProps) {
  const { t, i18n } = useTranslation("nodeFlow");
  const ui = useNodeFlowUI();
  const [previewOpen, setPreviewOpen] = useState(false);
  const [editorOpen, setEditorOpen] = useState(false);
  const selectedNodesCount = useStore(
    (state) => state.nodes.filter((item) => item.selected).length,
  );
  const zoom = useStore((state) => state.transform[2]);
  const connection = useConnection((state) => ({
    fromNodeId: state.fromNode?.id ?? null,
    fromHandleType: state.fromHandle?.type ?? null,
  }));
  const exiting = data.exiting === true;
  const node =
    ui.document.nodes.find((item) => item.id === id) ??
    (data.displayNode as NodeFlowNode | undefined);
  const run = getNodeFlowRun(ui.document, id);
  const locked = exiting || ui.disabled || isNodeFlowNodeLocked(ui.document, id);
  const active = isNodeFlowRunActive(run);
  const [audioGenerating, setAudioGenerating] = useState(false);
  if (!node) return null;
  const onlySelected = !exiting && selected && selectedNodesCount === 1;
  const isMedia = node.type === "image" || node.type === "video";
  const displayMedia = getNodeFlowDisplayMedia(ui.document, node);
  const size = getNodeFlowNodeSize(node);
  const resultsOpen = !exiting && isMedia && ui.openResultsNodeId === id;
  const resultCount = isMedia ? getNodeFlowResultCount(ui.document, id) : 0;
  const title =
    node.title || (node.type === "playlist" ? t("film.title") : t(`media.${node.type}`));
  const titleIcon = {
    image: "image-title",
    video: "node-video",
    text: "node-text",
    audio: "audio-node",
    playlist: "playlist",
  } as const;
  const onPreview = () => setPreviewOpen(true);
  // The player only reports the playback time; the page binds it to this node's id.
  const onCaptureFrame = ui.onCaptureFrame
    ? (time: number) => ui.onCaptureFrame?.(id, time)
    : undefined;
  const pinColor = getNodeFlowPin(node)?.color ?? null;
  const pinLabel = pinColor
    ? `${t("pin.label")} · ${t(`pin.color${pinColor[0].toUpperCase()}${pinColor.slice(1)}`)}`
    : "";
  const picking = ui.referencePickTarget !== null;
  const pickTarget = ui.referencePickTarget === id;
  const pickCandidate =
    picking && canConnectNodeFlow(ui.document, { source: id, target: ui.referencePickTarget });
  const connecting =
    !exiting &&
    !ui.disabled &&
    !picking &&
    connection.fromNodeId !== null &&
    connection.fromHandleType !== null;
  const connectionCandidate =
    connecting &&
    connection.fromNodeId !== id &&
    canConnectNodeFlow(
      ui.document,
      connection.fromHandleType === "source"
        ? { source: connection.fromNodeId, target: id }
        : { source: id, target: connection.fromNodeId },
    );
  const connectionUnavailable = connecting && connection.fromNodeId !== id && !connectionCandidate;
  const titleFontSize = Math.max(12, Math.min(12 / zoom, 60));
  const titleHeight = titleFontSize * 1.5 + 8;
  const hasImageReference =
    node.type === "image" &&
    getNodeFlowReferences(ui.document, id).some(
      (reference) => reference.type === "image" && reference.media,
    );
  return (
    <>
      <section
        aria-label={title}
        className={cn(
          "nf-node",
          selected && "nf-node-selected",
          resultsOpen && "nf-results-open",
          (pickCandidate || connectionCandidate) && "nf-reference-pick-candidate",
          connectionCandidate && "nf-connection-candidate",
          connectionCandidate && connection.fromHandleType === "target" && "nf-connection-reverse",
          ((picking && !pickTarget && !pickCandidate) || connectionUnavailable) &&
            "nf-reference-pick-unavailable",
        )}
        style={{ width: width ?? size.width, height: height ?? size.height }}
      >
        <header className="nf-node-title" style={{ fontSize: titleFontSize, height: titleHeight }}>
          <FlowIcon name={titleIcon[node.type]} />
          {pinColor && (
            <span
              role="img"
              className={`nf-pin-badge nf-pin-${pinColor}`}
              data-pin-color={pinColor}
              aria-label={pinLabel}
              title={pinLabel}
            />
          )}
          <NodeFlowNodeTitle
            nodeId={id}
            title={node.title}
            fallback={title}
            selected={selected}
            disabled={locked}
          />
        </header>
        {isMedia && node.media && resultCount > 1 && (
          <NodeFlowResultsGallery
            node={node}
            selected={onlySelected && !active && !picking}
            disabled={locked || picking}
            size={{ width: width ?? size.width, height: height ?? size.height }}
          />
        )}
        {node.type === "playlist" ? (
          <NodeFlowPlaylistNodeCard
            document={ui.document}
            node={node}
            expanded={ui.openPlaylistId === node.id}
            onOpen={(playlistId) => ui.onOpenPlaylist?.(playlistId)}
          />
        ) : node.type === "text" ? (
          <NodeFlowTextBody
            text={node.text || ""}
            disabled={locked || picking}
            scrollable={selected}
            onEdit={() => setEditorOpen(true)}
          />
        ) : node.type === "audio" ? (
          <NodeFlowAudioNodeCard
            node={node}
            locked={locked}
            onDownload={() => {
              if (node.media) void downloadFileWithFallback(node.media.url, node.title || node.id);
            }}
            onSave={() => ui.onSaveNodes([id])}
          />
        ) : (
          <MediaContent
            node={node}
            media={displayMedia}
            onPreview={onPreview}
            onCaptureFrame={onCaptureFrame}
          />
        )}
        {node.type !== "playlist" && (
          <NodeFlowRunStatus lifecycle={getNodeFlowRunLifecycle(ui.document, id)} />
        )}
        {node.type === "audio" && onlySelected && (
          <NodeFlowAudioNodePanel
            upstreamText={getNodeFlowUpstreamText(ui.document, id)}
            node={node}
            locked={locked}
            generating={audioGenerating || active}
            error={resolveAudioNodeError(run, t, (key) => i18n.exists(`nodeFlow:${key}`))}
            onGenerate={(input) => {
              if (audioGenerating) return;
              setAudioGenerating(true);
              const result = ui.onGenerateAudio?.(id, input);
              void Promise.resolve(result).finally(() => setAudioGenerating(false));
            }}
            onUpload={() => {
              if (ui.onUploadAudio) ui.onUploadAudio(id);
              else ui.onUploadMedia(id);
            }}
          />
        )}
        {onlySelected &&
          isMedia &&
          node.media &&
          node.origin &&
          !resultsOpen &&
          !active &&
          !picking && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="nf-result-favorite nodrag nopan nowheel"
              ref={nodeFlowWheelGuard}
              aria-label={t("saveResult")}
              disabled={locked}
              onPointerDown={(event) => event.stopPropagation()}
              onClick={(event) => {
                event.stopPropagation();
                if (displayMedia) ui.onSaveResult(displayMedia.id);
              }}
            >
              <FlowIcon name="results-save" />
            </Button>
          )}
        {onlySelected && isMedia && node.media && !node.origin && resultCount <= 1 && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="nf-replace nodrag nopan nowheel"
            disabled={locked}
            onClick={() => ui.onUploadMedia(id)}
          >
            <FlowIcon name="node-upload" />
            {t(node.type === "video" ? "composer.replaceVideo" : "composer.replace")}
          </Button>
        )}
        {pickTarget && <NodeFlowReferencePickTarget />}
      </section>
      <NodePort id={id} direction="input" locked={locked || picking || resultsOpen} />
      <NodePort id={id} direction="output" locked={locked || picking || resultsOpen} />
      <NodeResizer
        isVisible={onlySelected && !locked && !picking && !resultsOpen}
        minWidth={120}
        minHeight={120}
        keepAspectRatio={node.type === "image" && Boolean(node.media)}
        onResizeEnd={(_event, params) =>
          ui.onResizeNode(
            id,
            { width: params.width, height: params.height },
            { x: params.x, y: params.y },
          )
        }
      />
      {onlySelected && isMedia && !node.media && !hasImageReference && (
        <NodeToolbar
          nodeId={id}
          isVisible
          position={Position.Top}
          offset={Math.round(titleHeight * zoom + 12)}
          className="nodrag nopan nowheel"
        >
          <Button
            type="button"
            variant="outline"
            className="nf-upload"
            disabled={locked}
            onClick={() => ui.onUploadMedia(id)}
          >
            <FlowIcon name="node-upload" />
            {t("p1.upload")}
          </Button>
        </NodeToolbar>
      )}
      {onlySelected && isMedia && node.media && !resultsOpen && (
        <NodeToolbar
          nodeId={id}
          isVisible
          position={Position.Top}
          offset={Math.round(titleHeight * zoom + 12)}
          className="nodrag nopan nowheel"
        >
          <MediaTools node={node} onPreview={onPreview} />
        </NodeToolbar>
      )}
      {/* D06 owns the audio node's only editable TTS surface: no second, disabled composer. */}
      <ComposerToolbar
        node={node}
        visible={onlySelected && (isMedia || node.type === "text") && !resultsOpen}
        zoom={zoom}
      />
      <NodeFlowMediaPreview
        node={node}
        open={!exiting && previewOpen}
        onOpenChange={setPreviewOpen}
      />
      {!exiting && editorOpen && node.type === "text" && (
        <NodeFlowTextEditor node={node} onClose={() => setEditorOpen(false)} />
      )}
    </>
  );
}

function MediaContent({
  node,
  media,
  onPreview,
  onCaptureFrame,
}: {
  node: NodeFlowNode;
  media: NodeFlowMedia | null;
  onPreview: () => void;
  onCaptureFrame?: (time: number) => void;
}) {
  const { t } = useTranslation("nodeFlow");
  const ui = useNodeFlowUI();
  // Touch double-taps can synthesize dblclick; remember the last pointer source so a
  // touch gesture does not accidentally open the full-screen preview.
  const lastPointerType = useRef<string | null>(null);
  const placeholderIcon = {
    image: "image-placeholder",
    video: "node-video",
    text: "node-text",
    audio: "audio-node",
    playlist: "playlist",
  } as const;
  if (!media)
    return (
      <div
        className={cn("nf-node-placeholder", node.type === "image" && "nf-node-placeholder-image")}
        aria-hidden
      >
        <FlowIcon name={placeholderIcon[node.type]} />
      </div>
    );
  return (
    // Double-click is a pointer shortcut; the focusable MediaTools full-screen button is the
    // keyboard path for the same preview (ND12).
    // biome-ignore lint/a11y/noStaticElementInteractions: media preview pointer shortcut only.
    <div
      className="nf-node-media"
      onPointerDownCapture={(event) => {
        lastPointerType.current = event.pointerType;
      }}
      onDoubleClick={(event) => {
        // Matrix ND12: double-clicking the media surface opens the full-screen preview while text
        // nodes keep their own editor and the pane keeps its add menu. Controls inside the node
        // (video toolbar, tools, result gallery) keep their own double-click behaviour, and an
        // active reference-pick gesture stays untouched.
        if (node.type !== "image" && node.type !== "video") return;
        if (lastPointerType.current === "touch") return;
        if (ui.referencePickTarget) return;
        const target = event.target;
        if (
          target instanceof Element &&
          target.closest(
            "button, input, textarea, select, a, [role='toolbar'], [role='button'], [role='slider'], [role='alert'], [contenteditable], .nf-results-gallery",
          )
        )
          return;
        event.preventDefault();
        event.stopPropagation();
        onPreview();
      }}
    >
      {node.type === "image" ? (
        <NodeFlowPrimaryImage
          media={media}
          alt={node.title || t("media.image")}
          zoom={ui.imageDisplayZoom}
          onImageLoad={(loadedMedia, dimensions) =>
            ui.onImageLoad(node.id, loadedMedia, dimensions)
          }
        />
      ) : node.type === "video" ? (
        <NodeFlowVideoPlayer
          src={media.url}
          label={node.title || t("media.video")}
          onOpenFullscreen={onPreview}
          onCaptureFrame={onCaptureFrame}
        />
      ) : (
        <video
          src={media.url}
          muted
          playsInline
          preload="metadata"
          aria-label={node.title || t("media.video")}
        >
          <track kind="captions" />
        </video>
      )}
    </div>
  );
}

export const NODE_FLOW_NODE_TYPES = {
  image: FlowNode,
  video: FlowNode,
  text: FlowNode,
  audio: FlowNode,
  playlist: FlowNode,
} satisfies NodeTypes;
