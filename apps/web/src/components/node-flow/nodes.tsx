import {
  ImageIcon,
  PlaylistIcon,
  TextTIcon,
  VideoCameraIcon,
  WaveformIcon,
} from "@phosphor-icons/react";
import type { NodeFlowNode, NodeFlowRunRecord } from "@repo/shared";
import {
  type NodeProps,
  NodeResizer,
  type NodeTypes,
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
import { getNodeFlowUpstreamText } from "@/lib/node-flow-references";
import { getNodeFlowDisplayMedia } from "@/lib/node-flow-result-preview";
import { getNodeFlowResultCount } from "@/lib/node-flow-results";
import { getNodeFlowErrorKey, getNodeFlowRunLifecycle } from "@/lib/node-flow-run-lifecycle";
import { cn } from "@/lib/utils";
import { NodeFlowAudioNodeCard } from "./audio-node";
import { useNodeFlowUI } from "./context";
import { NodeFlowMediaPreview } from "./media-preview";
import { isNodeFlowActivityBusy, NodeFlowRunStatus } from "./node-flow-run-status";
import { NodeFlowNodeTitle } from "./node-title";
import { NodeFlowMediaContent } from "./nodes-media";
import { NodeFlowPort } from "./nodes-port";
import { NodeFlowPreviewedNode } from "./nodes-preview";
import { useNodeFlowZoomVariables } from "./nodes-zoom";
import { NodeFlowPlaylistNodeCard } from "./playlist-node";
import { NodeFlowReferencePickTarget } from "./reference-picking";
import { NodeFlowResultsGallery } from "./results-gallery";
import { NodeFlowSelectedNode } from "./selected-node";
import { NodeFlowTextEditor } from "./text-editor";
import { NodeFlowTextBody } from "./text-node";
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
  const shownDocument = ui.previewDocument ?? ui.document;
  const shownNode = shownDocument.nodes.find((item) => item.id === id) ?? node;
  const displayMedia = getNodeFlowDisplayMedia(shownDocument, shownNode);
  const previewing =
    !!displayMedia && displayMedia.id !== getNodeFlowDisplayMedia(ui.document, node)?.id;
  const saved = getNodeFlowNodeSize(shownNode);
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
  const submitting = !active && !displayMedia && ui.isNodeSubmitting?.(id) ? "running" : null;
  const activity = ui.nodeActivity ? ui.nodeActivity(id) : submitting;
  const busy = active || isNodeFlowActivityBusy(activity);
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
          pickCandidate && "cursor-pointer",
          (pickCandidate || connectionCandidate) && "hover:outline-foreground",
          ((picking && !pickTarget && !pickCandidate) || connectionUnavailable) &&
            "cursor-not-allowed opacity-35",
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
        {isMedia && node.media && !previewing && resultCount > 1 && (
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
            onCaptureFrame={previewing ? undefined : onCaptureFrame}
          />
        )}
        {(node.type === "image" || node.type === "video") && (
          <NodeFlowRunStatus
            lifecycle={getNodeFlowRunLifecycle(shownDocument, id)}
            activity={activity}
            mediaType={node.type}
            empty={!displayMedia}
            startedAt={ui.stepStartedAt?.(id)}
          />
        )}
        {pickTarget && <NodeFlowReferencePickTarget />}
      </section>
      <NodeFlowPort id={id} direction="input" locked={locked || picking || resultsOpen} />
      <NodeFlowPort id={id} direction="output" locked={locked || picking || resultsOpen} />
      <NodeResizer
        isVisible={editable && !locked && !previewing}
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
      {editable && previewing && (
        <NodeFlowPreviewedNode node={node} media={displayMedia} onPreview={onPreview} />
      )}
      {editable && !previewing && (
        <NodeFlowSelectedNode
          node={node}
          onPreview={onPreview}
          onEditText={editorOpen ? undefined : () => setEditorOpen(true)}
          audio={{
            upstreamText: getNodeFlowUpstreamText(ui.document, id),
            generating: audioGenerating || active,
            error: resolveAudioNodeError(run, t, (key) => i18n.exists(`nodeFlow:${key}`)),
            onGenerate: (input) => {
              if (audioGenerating) return;
              setAudioGenerating(true);
              const result = ui.onGenerateAudio?.(id, input);
              void Promise.resolve(result).finally(() => setAudioGenerating(false));
            },
            onUpload: () => {
              if (ui.onUploadAudio) ui.onUploadAudio(id);
              else ui.onUploadMedia(id);
            },
          }}
        />
      )}
      {isMedia && (
        <NodeFlowMediaPreview
          node={shownNode}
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
