import {
  ArrowsOutSimpleIcon,
  ChatCircleIcon,
  CornersOutIcon,
  DotsThreeIcon,
  DownloadSimpleIcon,
  FilmSlateIcon,
  FilmStripIcon,
  FloppyDiskIcon,
  FrameCornersIcon,
  ImagesIcon,
  PaintBrushIcon,
  PencilSimpleIcon,
  ScissorsIcon,
  SelectionForegroundIcon,
  UploadSimpleIcon,
  VideoCameraIcon,
} from "@phosphor-icons/react";
import type { NodeFlowNode, VideoToolInput } from "@repo/shared";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  FloatingToolbarButton,
  floatingToolbarButtonClass,
} from "@/components/canvas/floating-surface";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { downloadFileWithFallback } from "@/lib/download-utils";
import { getNodeFlowRun, isNodeFlowNodeLocked, isNodeFlowRunActive } from "@/lib/node-flow";
import type { NodeFlowImageEditSource } from "@/lib/node-flow-image-edit-types";
import { FlowImageEditDialog, type FlowImageOperation } from "./ai-image-edit-dialog";
import { NodeFlowAudioNodePanel, type NodeFlowAudioNodePanelProps } from "./audio-node-panel";
import { NodeFlowComposer } from "./composer";
import { useNodeFlowUI } from "./context";
import { NodeFlowCropDialog } from "./image-crop-dialog";
import { useNodeFlowImageEdit } from "./image-edit-context";
import { NodeFlowImageMoreMenu } from "./image-more-menu";
import { NodeFlowResizeDialog } from "./image-resize-dialog";
import { RevealComposerButton, SelectionFrame, useSelectionFrame } from "./selected-node-frame";
import { TextAiActions, TextAiComposer, useTextAi } from "./text-ai-panel";
import { VideoToolDialog } from "./video-tool-dialog";

const icon = "h-4 w-4";

const PRIMARY_IMAGE_TOOLS = [
  { operation: "upscale", icon: CornersOutIcon },
  { operation: "remove-background", icon: SelectionForegroundIcon },
  { operation: "repaint", icon: PaintBrushIcon },
  { operation: "expand", icon: FrameCornersIcon },
] as const satisfies readonly { operation: FlowImageOperation; icon: typeof CornersOutIcon }[];

const VIDEO_TOOLS = [
  { tool: "edit", icon: VideoCameraIcon },
  { tool: "extend", icon: FilmStripIcon },
  { tool: "upscale", icon: CornersOutIcon },
] as const satisfies readonly { tool: VideoToolInput["tool"]; icon: typeof CornersOutIcon }[];

export interface NodeFlowSelectedNodeProps {
  node: NodeFlowNode;
  onPreview: () => void;
  onEditText?: () => void;
  audio?: Pick<
    NodeFlowAudioNodePanelProps,
    "upstreamText" | "generating" | "error" | "onGenerate" | "onUpload"
  >;
}

export function NodeFlowSelectedNode(props: NodeFlowSelectedNodeProps) {
  switch (props.node.type) {
    case "image":
    case "video":
      return <SelectedMedia {...props} />;
    case "text":
      return <SelectedText {...props} />;
    case "audio":
      return <SelectedAudio {...props} />;
    default:
      return null;
  }
}

function useNodeState(node: NodeFlowNode) {
  const ui = useNodeFlowUI();
  const locked = ui.disabled || isNodeFlowNodeLocked(ui.document, node.id);
  return { ui, locked, running: isNodeFlowRunActive(getNodeFlowRun(ui.document, node.id)) };
}

function DownloadButton({ node }: { node: NodeFlowNode }) {
  const { t } = useTranslation("nodeFlow");
  const { compact } = useSelectionFrame();
  return (
    <FloatingToolbarButton
      label={t("p1.tools.download")}
      icon={<DownloadSimpleIcon className={icon} />}
      compact={compact}
      onClick={() => {
        if (node.media) void downloadFileWithFallback(node.media.url, node.title || node.id);
      }}
    />
  );
}

function CommentButton({ nodeId }: { nodeId: string }) {
  const { t } = useTranslation("nodeFlow");
  const ui = useNodeFlowUI();
  if (!ui.onComment) return null;
  return (
    <FloatingToolbarButton
      label={t("context.comment")}
      icon={<ChatCircleIcon className={icon} />}
      compact
      onClick={() => ui.onComment?.(nodeId)}
    />
  );
}

function EmptyNodeActions({ node, locked }: { node: NodeFlowNode; locked: boolean }) {
  const { t } = useTranslation("nodeFlow");
  const ui = useNodeFlowUI();
  return (
    <>
      <RevealComposerButton />
      <FloatingToolbarButton
        label={t("p1.upload")}
        icon={<UploadSimpleIcon className={icon} />}
        disabled={locked}
        onClick={() => ui.onUploadMedia(node.id)}
      />
      {node.type === "image" && (
        <FloatingToolbarButton
          label={t("assetsButton")}
          icon={<ImagesIcon className={icon} />}
          disabled={locked}
          onClick={() => ui.onChooseAsset(node.id)}
        />
      )}
    </>
  );
}

function SelectedMedia({ node, onPreview }: NodeFlowSelectedNodeProps) {
  const { t } = useTranslation("nodeFlow");
  const { ui, locked, running } = useNodeState(node);
  const imageEdit = useNodeFlowImageEdit();
  const [operation, setOperation] = useState<FlowImageOperation | null>(null);
  const [videoTool, setVideoTool] = useState<VideoToolInput["tool"] | null>(null);
  const [local, setLocal] = useState<"crop" | "resize" | null>(null);
  const isImage = node.type === "image";
  const source = useMemo<NodeFlowImageEditSource | null>(() => {
    if (node.type !== "image" || !node.media) return null;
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
  const canEditImage = imageEdit !== null && source !== null && !locked;
  const requireImageEdit = () => {
    if (!imageEdit) throw new Error(t("imageTools.insertFailed"));
    return imageEdit;
  };

  let toolbar = running ? null : <EmptyNodeActions node={node} locked={locked} />;
  if (node.media)
    toolbar = isImage ? (
      <ImageTools
        node={node}
        source={source}
        disabled={!canEditImage}
        onOperation={ui.onImageEdit ? setOperation : undefined}
        onLocal={setLocal}
        onPreview={onPreview}
        onSplit={async (grid) => {
          if (source) await imageEdit?.splitImageToGrid(source, grid);
        }}
      />
    ) : (
      <VideoTools node={node} locked={locked} onTool={setVideoTool} onPreview={onPreview} />
    );

  return (
    <>
      <SelectionFrame
        nodeIds={useMemo(() => [node.id], [node.id])}
        label={t(isImage ? "selected.imageActions" : "selected.videoActions")}
        toolbar={
          (toolbar || ui.onComment) && (
            <>
              {toolbar}
              <CommentButton nodeId={node.id} />
            </>
          )
        }
        composer={<NodeFlowComposer node={node} />}
      />
      {operation && source && ui.projectId && ui.onImageEdit && (
        <FlowImageEditDialog
          key={source.url + operation}
          operation={operation}
          source={source}
          projectId={ui.projectId}
          onSubmit={ui.onImageEdit}
          onClose={() => setOperation(null)}
          disabled={!canEditImage}
        />
      )}
      {videoTool && !isImage && node.media && ui.projectId && ui.onVideoEdit && (
        <VideoToolDialog
          key={node.media.url + videoTool}
          nodeId={node.id}
          videoUrl={node.media.url}
          tool={videoTool}
          projectId={ui.projectId}
          nodes={ui.document.nodes}
          disabled={locked}
          onSubmit={ui.onVideoEdit}
          onClose={() => setVideoTool(null)}
        />
      )}
      {source && (
        <>
          <NodeFlowCropDialog
            open={local === "crop"}
            source={source}
            onOpenChange={(open) => !open && setLocal(null)}
            onConfirm={async (rect) => {
              await requireImageEdit().cropImage(source, rect);
              setLocal(null);
            }}
          />
          <NodeFlowResizeDialog
            open={local === "resize"}
            source={source}
            onOpenChange={(open) => !open && setLocal(null)}
            onConfirm={async (size) => {
              await requireImageEdit().resizeImage(source, size);
              setLocal(null);
            }}
          />
        </>
      )}
    </>
  );
}

function ImageTools({
  node,
  source,
  disabled,
  onOperation,
  onLocal,
  onPreview,
  onSplit,
}: {
  node: NodeFlowNode;
  source: NodeFlowImageEditSource | null;
  disabled: boolean;
  onOperation?: (operation: FlowImageOperation) => void;
  onLocal: (tool: "crop" | "resize") => void;
  onPreview: () => void;
  onSplit: React.ComponentProps<typeof NodeFlowImageMoreMenu>["onSplit"];
}) {
  const { t } = useTranslation("nodeFlow");
  const ui = useNodeFlowUI();
  const { compact } = useSelectionFrame();
  return (
    <>
      <RevealComposerButton />
      {onOperation &&
        PRIMARY_IMAGE_TOOLS.map(({ operation, icon: Icon }) => (
          <FloatingToolbarButton
            key={operation}
            data-image-tool={operation}
            label={t(`aiEdit.${operation}`)}
            icon={<Icon className={icon} />}
            compact={compact}
            disabled={disabled}
            aria-haspopup="dialog"
            onClick={(event) => {
              event.currentTarget.focus({ preventScroll: true });
              onOperation(operation);
            }}
          />
        ))}
      <NodeFlowImageMoreMenu
        source={source}
        disabled={disabled}
        onSplit={onSplit}
        onOperation={onOperation}
        onCrop={() => onLocal("crop")}
        onResize={() => onLocal("resize")}
        onPreview={onPreview}
        onReplace={() => ui.onUploadMedia(node.id)}
        onSave={node.origin ? () => ui.onSaveNodes([node.id]) : undefined}
      />
      <DownloadButton node={node} />
    </>
  );
}

function VideoTools({
  node,
  locked,
  onTool,
  onPreview,
}: {
  node: NodeFlowNode;
  locked: boolean;
  onTool: (tool: VideoToolInput["tool"]) => void;
  onPreview: () => void;
}) {
  const { t } = useTranslation("nodeFlow");
  const ui = useNodeFlowUI();
  const { compact } = useSelectionFrame();
  const more = t("selected.more");
  return (
    <>
      <RevealComposerButton />
      {ui.onVideoEdit &&
        ui.projectId &&
        VIDEO_TOOLS.map(({ tool, icon: Icon }) => (
          <FloatingToolbarButton
            key={tool}
            data-video-tool={tool}
            label={t(`videoTools.short.${tool}`)}
            icon={<Icon className={icon} />}
            compact={compact}
            disabled={locked}
            aria-haspopup="dialog"
            onClick={(event) => {
              event.currentTarget.focus({ preventScroll: true });
              onTool(tool);
            }}
          />
        ))}
      {ui.onTrimVideo && (
        <FloatingToolbarButton
          data-video-trim="true"
          label={t("media.trim")}
          icon={<ScissorsIcon className={icon} />}
          compact={compact}
          disabled={ui.disabled}
          aria-haspopup="dialog"
          onClick={(event) => {
            event.currentTarget.focus({ preventScroll: true });
            ui.onTrimVideo?.(node.id);
          }}
        />
      )}
      <DropdownMenu modal={false} handoffScope={node.id}>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            className={floatingToolbarButtonClass}
            aria-label={more}
            title={compact ? more : undefined}
          >
            <DotsThreeIcon className={icon} weight="bold" />
            {!compact && <span>{more}</span>}
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="end"
          side="bottom"
          collisionPadding={8}
          className="nodrag nopan nowheel z-[300] w-52"
        >
          <DropdownMenuItem onSelectAfterClose={onPreview}>
            <ArrowsOutSimpleIcon />
            {t("media.preview")}
          </DropdownMenuItem>
          <DropdownMenuItem disabled={locked} onSelect={() => ui.onUploadMedia(node.id)}>
            <UploadSimpleIcon />
            {t("selected.replace")}
          </DropdownMenuItem>
          {node.origin && (
            <DropdownMenuItem disabled={ui.disabled} onSelect={() => ui.onSaveNodes([node.id])}>
              <FloppyDiskIcon />
              {t("saveResult")}
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      <DownloadButton node={node} />
    </>
  );
}

function SelectedText(props: NodeFlowSelectedNodeProps) {
  if (props.node.shots) return <SelectedShotTable node={props.node} />;
  return <SelectedPlainText {...props} />;
}

function ShotTableButton({ node, label }: { node: NodeFlowNode; label: string }) {
  const { ui, locked } = useNodeState(node);
  const { compact } = useSelectionFrame();
  if (!ui.onOpenShotTable) return null;
  return (
    <FloatingToolbarButton
      label={label}
      icon={<FilmSlateIcon className={icon} />}
      compact={compact}
      disabled={locked}
      onClick={() => ui.onOpenShotTable?.(node.id)}
    />
  );
}

function SelectedShotTable({ node }: { node: NodeFlowNode }) {
  const { t } = useTranslation("nodeFlow");
  return (
    <SelectionFrame
      nodeIds={useMemo(() => [node.id], [node.id])}
      label={t("shots.title")}
      toolbar={<ShotTableButton node={node} label={t("shots.open")} />}
    />
  );
}

function SelectedPlainText({ node, onEditText }: NodeFlowSelectedNodeProps) {
  const { t } = useTranslation("nodeFlow");
  const { locked } = useNodeState(node);
  const ai = useTextAi({ node });
  return (
    <SelectionFrame
      nodeIds={useMemo(() => [node.id], [node.id])}
      label={t("selected.textActions")}
      toolbar={
        <>
          {onEditText && <EditTextButton disabled={locked} onClick={onEditText} />}
          <TextAiActions ai={ai} />
          <ShotTableButton node={node} label={t("shots.title")} />
          <RevealComposerButton />
          <CommentButton nodeId={node.id} />
        </>
      }
      composer={ai.action && <TextAiComposer key={ai.action} ai={ai} />}
      composerTitle={ai.action ? t(`textAi.quickActions.${ai.action}`) : undefined}
    />
  );
}

function EditTextButton({ disabled, onClick }: { disabled: boolean; onClick: () => void }) {
  const { t } = useTranslation("nodeFlow");
  const { compact } = useSelectionFrame();
  return (
    <FloatingToolbarButton
      label={t("selected.editText")}
      icon={<PencilSimpleIcon className={icon} />}
      compact={compact}
      disabled={disabled}
      onClick={onClick}
    />
  );
}

function SelectedAudio({ node, audio }: NodeFlowSelectedNodeProps) {
  const { t } = useTranslation("nodeFlow");
  const { ui, locked } = useNodeState(node);
  if (!audio) return null;
  return (
    <SelectionFrame
      nodeIds={[node.id]}
      label={t("selected.audioActions")}
      toolbar={
        <>
          <RevealComposerButton />
          <FloatingToolbarButton
            data-audio-upload="true"
            label={t(node.media ? "selected.replace" : "p1.upload")}
            icon={<UploadSimpleIcon className={icon} />}
            disabled={locked || audio.generating}
            onClick={audio.onUpload}
          />
          {node.media && (
            <>
              <FloatingToolbarButton
                label={t("saveResult")}
                icon={<FloppyDiskIcon className={icon} />}
                disabled={ui.disabled}
                onClick={() => ui.onSaveNodes([node.id])}
              />
              <DownloadButton node={node} />
            </>
          )}
          <CommentButton nodeId={node.id} />
        </>
      }
      composer={<NodeFlowAudioNodePanel node={node} locked={locked} {...audio} />}
    />
  );
}
