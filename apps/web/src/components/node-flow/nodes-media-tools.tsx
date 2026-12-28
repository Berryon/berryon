import { ArrowsOutIcon, FilmStripIcon, FrameCornersIcon, SparkleIcon } from "@phosphor-icons/react";
import type { NodeFlowNode, VideoToolInput } from "@repo/shared";
import { type ComponentProps, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { downloadFileWithFallback } from "@/lib/download-utils";
import { isNodeFlowNodeLocked } from "@/lib/node-flow";
import type { NodeFlowImageEditSource } from "@/lib/node-flow-image-edit-types";
import { FlowImageEditDialog } from "./ai-image-edit-dialog";
import { useNodeFlowUI } from "./context";
import { FlowIcon } from "./flow-icons";
import { NodeFlowCropDialog } from "./image-crop-dialog";
import { useNodeFlowImageEdit } from "./image-edit-context";
import { NodeFlowImageMoreMenu } from "./image-more-menu";
import { NodeFlowResizeDialog } from "./image-resize-dialog";
import { FlowTooltip } from "./reference-tooltip";
import { VideoToolDialog } from "./video-tool-dialog";
import { nodeFlowWheelGuard } from "./wheel-guard";

function ToolButton({ label, ...props }: ComponentProps<typeof Button> & { label: string }) {
  return (
    <FlowTooltip label={label}>
      <span className="inline-flex shrink-0">
        <Button type="button" variant="ghost" size="icon" aria-label={label} {...props} />
      </span>
    </FlowTooltip>
  );
}

export function NodeFlowMediaTools({
  node,
  onPreview,
}: {
  node: NodeFlowNode;
  onPreview: () => void;
}) {
  const { t } = useTranslation("nodeFlow");
  const ui = useNodeFlowUI();
  const imageEdit = useNodeFlowImageEdit();
  const [videoTool, setVideoTool] = useState<VideoToolInput["tool"] | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [cropOpen, setCropOpen] = useState(false);
  const [resizeOpen, setResizeOpen] = useState(false);
  const imageSource = useMemo<NodeFlowImageEditSource | null>(() => {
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
        className="flex w-max max-w-[calc(100vw-16px)] items-center gap-0.5 overflow-x-auto overscroll-contain rounded-full border border-border/80 bg-popover/95 px-1.5 py-1 text-foreground backdrop-blur-md [&_button]:size-8 [&_button]:shrink-0 [&_button]:rounded-full [&_button]:p-0 [&_svg]:size-4"
        ref={nodeFlowWheelGuard}
      >
        {node.type === "image" && (
          <>
            {ui.onImageEdit && (
              <ToolButton
                label={t("aiEdit.title")}
                disabled={!canEditImage}
                aria-haspopup="dialog"
                onClick={(event) => {
                  event.currentTarget.focus({ preventScroll: true });
                  setEditOpen(true);
                }}
              >
                <SparkleIcon aria-hidden />
              </ToolButton>
            )}
            <ToolButton
              label={t("p1.tools.crop")}
              disabled={!canEditImage}
              onClick={() => setCropOpen(true)}
            >
              <FlowIcon name="toolbar-crop" />
            </ToolButton>
            <ToolButton
              label={t("p1.tools.resize")}
              disabled={!canEditImage}
              onClick={() => setResizeOpen(true)}
            >
              <FrameCornersIcon aria-hidden />
            </ToolButton>
            <NodeFlowImageMoreMenu
              source={imageSource}
              disabled={!canEditImage}
              onSplit={async (grid) => {
                if (!imageSource) return;
                await imageEdit?.splitImageToGrid(imageSource, grid);
              }}
            />
          </>
        )}
        {node.type === "video" &&
          node.media &&
          ui.onVideoEdit &&
          ui.projectId &&
          (["extend", "edit", "upscale"] as const).map((tool) => {
            const Icon = { extend: FilmStripIcon, edit: SparkleIcon, upscale: ArrowsOutIcon }[tool];
            const label = t(`videoTools.${tool}`);
            return (
              <ToolButton
                key={tool}
                label={label}
                disabled={ui.disabled || isNodeFlowNodeLocked(ui.document, node.id)}
                aria-haspopup="dialog"
                onClick={(event) => {
                  event.currentTarget.focus({ preventScroll: true });
                  setVideoTool(tool);
                }}
              >
                <Icon aria-hidden />
              </ToolButton>
            );
          })}
        {node.type === "video" && node.media && (
          <ToolButton
            label={t("media.trim")}
            data-video-trim="true"
            aria-haspopup="dialog"
            disabled={ui.disabled || !ui.onTrimVideo}
            onClick={(event) => {
              event.currentTarget.focus({ preventScroll: true });
              ui.onTrimVideo?.(node.id);
            }}
          >
            <FlowIcon name="toolbar-edit" />
          </ToolButton>
        )}
        <ToolButton
          label={t(node.origin ? "saveResult" : "media.alreadySaved")}
          disabled={ui.disabled || !node.media || !node.origin}
          onClick={() => ui.onSaveNodes([node.id])}
        >
          <FlowIcon name="toolbar-save" />
        </ToolButton>
        <ToolButton
          label={t("p1.tools.download")}
          onClick={() => {
            if (node.media) void downloadFileWithFallback(node.media.url, node.title || node.id);
          }}
        >
          <FlowIcon name="toolbar-download" />
        </ToolButton>
        <ToolButton label={t("media.preview")} onClick={onPreview}>
          <FlowIcon name="toolbar-expand" />
        </ToolButton>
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
