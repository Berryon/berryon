import {
  ImageIcon,
  PlaylistIcon,
  TextTIcon,
  UploadSimpleIcon,
  VideoCameraIcon,
  WaveformIcon,
} from "@phosphor-icons/react";
import type { NodeFlowNode, NodeFlowRunRecord } from "@repo/shared";
import {
  type NodeProps,
  NodeResizer,
  NodeToolbar,
  type NodeTypes,
  Position,
  useConnection,
  useStore,
} from "@xyflow/react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  MediaLabelDimensions,
  mediaLabelColor,
  zoomStable,
} from "@/components/canvas/media-label-view";
import { Button } from "@/components/ui/button";
import { downloadFileWithFallback } from "@/lib/download-utils";
import {
  canConnectNodeFlow,
  getNodeFlowNodeSize,
  getNodeFlowRun,
  isNodeFlowNodeLocked,
  isNodeFlowRunActive,
} from "@/lib/node-flow";
import { getNodeFlowNodeRatio } from "@/lib/node-flow-node-size";
import { getNodeFlowPin } from "@/lib/node-flow-pins";
import { getNodeFlowReferences, getNodeFlowUpstreamText } from "@/lib/node-flow-references";
import { getNodeFlowDisplayMedia } from "@/lib/node-flow-result-preview";
import { getNodeFlowResultCount } from "@/lib/node-flow-results";
import { getNodeFlowErrorKey, getNodeFlowRunLifecycle } from "@/lib/node-flow-run-lifecycle";
import { cn } from "@/lib/utils";
import { NodeFlowAudioNodeCard } from "./audio-node";
import { NodeFlowAudioNodePanel } from "./audio-node-panel";
import { NodeFlowComposer } from "./composer";
import { useNodeFlowUI } from "./context";
import { NodeFlowMediaPreview } from "./media-preview";
import { NodeFlowRunStatus } from "./node-flow-run-status";
import { NodeFlowNodeTitle } from "./node-title";
import { NODE_CORNER_BUTTON, NodeFlowMediaContent } from "./nodes-media";
import { NodeFlowMediaTools } from "./nodes-media-tools";
import { NodeFlowPort } from "./nodes-port";
import { useNodeFlowZoomVariables } from "./nodes-zoom";
import { NodeFlowPlaylistNodeCard } from "./playlist-node";
import { NodeFlowReferencePickTarget } from "./reference-picking";
import { NodeFlowResultsGallery } from "./results-gallery";
import { NodeFlowTextAiPanel } from "./text-ai-panel";
import { NodeFlowTextEditor } from "./text-editor";
import { NodeFlowTextBody } from "./text-node";
import { nodeFlowWheelGuard } from "./wheel-guard";
import "./nodes.css";
import "./pin-badge.css";

const TITLE_ICONS = {
  image: ImageIcon,
  video: VideoCameraIcon,
  text: TextTIcon,
  audio: WaveformIcon,
  playlist: PlaylistIcon,
} as const;

const RESIZE_HANDLE = {
  width: 9,
  height: 9,
  borderRadius: 2,
  border: "1.5px solid hsl(var(--foreground))",
  background: "hsl(var(--background))",
};

function ComposerToolbar({ node, zoom }: { node: NodeFlowNode; zoom: number }) {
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
  useNodeFlowZoomVariables();
  const [previewOpen, setPreviewOpen] = useState(false);
  const [editorOpen, setEditorOpen] = useState(false);
  const selectedNodesCount = useStore(
    (state) => state.nodes.filter((item) => item.selected).length,
  );
  const zoom = useStore((state) => (selected ? state.transform[2] : 1));
  const roomForDimensions = useStore((state) => (width ?? 0) * state.transform[2] >= 200);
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
  const saved = getNodeFlowNodeSize(node);
  const size = { width: width ?? saved.width, height: height ?? saved.height };
  const resultsOpen = !exiting && isMedia && ui.openResultsNodeId === id;
  const resultCount = isMedia ? getNodeFlowResultCount(ui.document, id) : 0;
  const title =
    node.title || (node.type === "playlist" ? t("film.title") : t(`media.${node.type}`));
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
  const hasImageReference =
    node.type === "image" &&
    getNodeFlowReferences(ui.document, id).some(
      (reference) => reference.type === "image" && reference.media,
    );
  const activity =
    ui.nodeActivity?.(id) ??
    (!active && !displayMedia && ui.isNodeSubmitting?.(id) ? "running" : null);
  const busy = active || activity !== null;
  const editable = onlySelected && !picking && !resultsOpen;
  const dimensions =
    displayMedia?.width && displayMedia.height
      ? `${displayMedia.width} × ${displayMedia.height}`
      : null;
  return (
    <>
      <section
        aria-label={title}
        className={cn(
          "group/node relative rounded-xl text-foreground outline",
          "fade-in zoom-in-95 animate-in duration-200 motion-reduce:animate-none",
          "[.nf-node-exiting_&]:fade-out [.nf-node-exiting_&]:zoom-out-95 [.nf-node-exiting_&]:pointer-events-none [.nf-node-exiting_&]:animate-out [.nf-node-exiting_&]:fill-mode-forwards",
          selected && "outline-foreground/85",
          !selected && isMedia && "outline-transparent hover:outline-foreground/35",
          !selected && !isMedia && "outline-border hover:outline-foreground/35",
          !isMedia && "bg-card",
          (pickCandidate || connectionCandidate) && "nf-reference-pick-candidate",
          connectionCandidate && "nf-connection-candidate",
          connectionCandidate && connection.fromHandleType === "target" && "nf-connection-reverse",
          ((picking && !pickTarget && !pickCandidate) || connectionUnavailable) &&
            "nf-reference-pick-unavailable",
        )}
        style={{ ...size, outlineWidth: zoomStable(selected ? 2 : 1) }}
      >
        <header
          className={cn(
            "absolute bottom-full left-0 z-10 flex w-full items-center justify-between",
            resultsOpen && "invisible",
          )}
          style={{ gap: zoomStable(8) }}
        >
          <NodeFlowNodeTitle
            nodeId={id}
            icon={TITLE_ICONS[node.type]}
            title={node.title}
            fallback={title}
            selected={selected}
            disabled={locked}
          >
            {pinColor && (
              <span
                role="img"
                className={`nf-pin-badge nf-pin-${pinColor}`}
                style={{ fontSize: zoomStable(12) }}
                data-pin-color={pinColor}
                aria-label={pinLabel}
                title={pinLabel}
              />
            )}
          </NodeFlowNodeTitle>
          {dimensions && roomForDimensions && (
            <span className={cn("shrink-0", !selected && "hidden group-hover/node:block")}>
              <MediaLabelDimensions value={dimensions} color={mediaLabelColor(selected)} />
            </span>
          )}
        </header>
        {isMedia && node.media && resultCount > 1 && (
          <NodeFlowResultsGallery
            node={node}
            selected={onlySelected && !active && !picking}
            disabled={locked || picking}
            size={size}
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
          <NodeFlowMediaContent
            node={node}
            media={displayMedia}
            size={size}
            active={editable && !busy}
            onPreview={onPreview}
            onCaptureFrame={onCaptureFrame}
          />
        )}
        {(node.type === "image" || node.type === "video") && (
          <NodeFlowRunStatus
            lifecycle={getNodeFlowRunLifecycle(ui.document, id)}
            activity={activity}
            mediaType={node.type}
            empty={!displayMedia}
          />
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
        {editable && isMedia && node.media && !node.origin && !busy && resultCount <= 1 && (
          <Button
            type="button"
            variant="ghost"
            className={`${NODE_CORNER_BUTTON} top-2 right-2`}
            style={{ transform: "scale(var(--canvas-inv-zoom, 1))", transformOrigin: "top right" }}
            ref={nodeFlowWheelGuard}
            disabled={locked}
            onPointerDown={(event) => event.stopPropagation()}
            onClick={(event) => {
              event.stopPropagation();
              ui.onUploadMedia(id);
            }}
          >
            <UploadSimpleIcon aria-hidden />
            {t(node.type === "video" ? "composer.replaceVideo" : "composer.replace")}
          </Button>
        )}
        {pickTarget && <NodeFlowReferencePickTarget />}
      </section>
      <NodeFlowPort id={id} direction="input" locked={locked || picking || resultsOpen} />
      <NodeFlowPort id={id} direction="output" locked={locked || picking || resultsOpen} />
      <NodeResizer
        isVisible={editable && !locked}
        minWidth={120}
        minHeight={node.type === "audio" ? 90 : 120}
        keepAspectRatio={Boolean(getNodeFlowNodeRatio(node))}
        lineStyle={{ borderColor: "transparent" }}
        handleStyle={RESIZE_HANDLE}
        onResizeEnd={(_event, params) =>
          ui.onResizeNode(
            id,
            { width: params.width, height: params.height },
            { x: params.x, y: params.y },
          )
        }
      />
      {editable && isMedia && !node.media && !hasImageReference && !busy && (
        <NodeToolbar
          nodeId={id}
          isVisible
          position={Position.Top}
          offset={34}
          className="nodrag nopan nowheel"
        >
          <Button
            type="button"
            variant="ghost"
            className="h-8 rounded-full border border-border/80 bg-popover/95 px-3 text-xs backdrop-blur-md [&_svg]:size-4"
            disabled={locked}
            onClick={() => ui.onUploadMedia(id)}
          >
            <UploadSimpleIcon aria-hidden />
            {t("p1.upload")}
          </Button>
        </NodeToolbar>
      )}
      {editable && isMedia && node.media && (
        <NodeToolbar
          nodeId={id}
          isVisible
          position={Position.Top}
          offset={34}
          className="nodrag nopan nowheel"
        >
          <NodeFlowMediaTools node={node} onPreview={onPreview} />
        </NodeToolbar>
      )}
      {/* D06 owns the audio node's only editable TTS surface: no second, disabled composer. */}
      {onlySelected && (isMedia || node.type === "text") && !resultsOpen && (
        <ComposerToolbar node={node} zoom={zoom} />
      )}
      {isMedia && (
        <NodeFlowMediaPreview
          node={node}
          open={!exiting && previewOpen}
          onOpenChange={setPreviewOpen}
        />
      )}
      {!exiting && editorOpen && node.type === "text" && (
        <NodeFlowTextEditor node={node} onClose={() => setEditorOpen(false)} />
      )}
    </>
  );
}

export const NODE_FLOW_NODE_TYPES = {
  image: FlowNode,
  video: FlowNode,
  text: FlowNode,
  audio: FlowNode,
  playlist: FlowNode,
} satisfies NodeTypes;
