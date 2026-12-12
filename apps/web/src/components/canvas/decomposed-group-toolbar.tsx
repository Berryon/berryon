import {
  CopyIcon,
  DownloadSimpleIcon,
  LightningIcon,
  SparkleIcon,
  StackIcon,
  UniteSquareIcon,
} from "@phosphor-icons/react";
import { NANO_BANANA_3_MODEL_ID, quoteImageMicroUsd } from "@repo/shared";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { type TLShapeId, useEditor } from "tldraw";
import { BerryOrbit } from "@/components/common/berryon-loader";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { env } from "@/env";
import { useSession } from "@/lib/auth-client";
import { useCostLabel } from "@/lib/billing-display";
import { renderArtwork } from "@/lib/canvas-artwork-export";
import { requestCanvasSave } from "@/lib/canvas-events";
import { placePlaceholderNextToShape } from "@/lib/canvas-placement";
import { downloadBlob } from "@/lib/download-utils";
import { promptFirstPurchase } from "@/lib/first-purchase";
import { runFlattenShapes } from "@/lib/flatten-shapes-handler";
import { createPlaceholderShape } from "@/lib/image-assets";
import { copySvgToClipboard, serializeShapesToEditableSvg } from "@/lib/svg/canvas-svg-export";
import { useAIStore } from "@/stores/use-ai-store";
import { useGenerationTaskStore } from "@/stores/use-generation-task-store";
import {
  buildLayerRecomposePrompt,
  getDecomposedGroupAspectRatio,
  isDecomposedGroupShape,
  resolveDecomposedGroupOriginalUrl,
} from "./decomposed-group-utils";
import { uploadReferenceImageFile } from "./reference-image-upload";
import { SelectionLayerMenu } from "./selection-layer-menu";

export { buildLayerRecomposePrompt, isDecomposedGroupShape } from "./decomposed-group-utils";

interface DecomposedGroupToolbarProps {
  groupId: TLShapeId;
}

export function DecomposedGroupToolbar({ groupId }: DecomposedGroupToolbarProps) {
  const editor = useEditor();
  const { t } = useTranslation("canvas");
  const costLabel = useCostLabel();
  const { data: session } = useSession();
  const projectId = useAIStore((s) => s.projectId);
  const submitImageTask = useGenerationTaskStore((s) => s.submitImageTask);
  const bindTask = useGenerationTaskStore((s) => s.bindTask);

  const [isRecomposing, setIsRecomposing] = useState(false);
  const [isMerging, setIsMerging] = useState(false);
  const [isExporting, setIsExporting] = useState(false);

  const group = editor.getShape(groupId);
  const originalUrl = useMemo(
    () => (group ? resolveDecomposedGroupOriginalUrl(editor, group) : null),
    [editor, group],
  );
  const recomposeCostMicroUsd = useMemo(
    () =>
      quoteImageMicroUsd({
        modelId: NANO_BANANA_3_MODEL_ID,
        imageSize: "2K",
        numberOfImages: 1,
        referenceImageCount: originalUrl ? 2 : 1,
      }).microUsd,
    [originalUrl],
  );

  if (!group || !isDecomposedGroupShape(editor, group)) return null;

  const buttonClassName =
    "inline-flex h-8 shrink-0 items-center justify-center gap-1.5 rounded-full bg-transparent px-2.5 text-xs font-medium text-foreground transition-colors hover:bg-accent/80 disabled:cursor-not-allowed disabled:opacity-50";
  const showCost = !env.VITE_SELF_HOST_MODE;

  const handleRecompose = async () => {
    const userId = session?.user.id;
    if (!projectId || !userId || isRecomposing) return;
    setIsRecomposing(true);
    try {
      if (await promptFirstPurchase(userId)) return;
      if (useAIStore.getState().projectId !== projectId || !editor.getShape(group.id)) return;

      const rendered = await renderArtwork(editor, [group.id], "png", "original");
      if (useAIStore.getState().projectId !== projectId || !editor.getShape(group.id)) return;
      const draftFile = new File([rendered.blob], "recompose-draft.png", { type: "image/png" });
      const uploaded = await uploadReferenceImageFile({ projectId, file: draftFile });
      if (useAIStore.getState().projectId !== projectId || !editor.getShape(group.id)) return;

      const aspectRatio = getDecomposedGroupAspectRatio(rendered.width, rendered.height);
      const prompt = buildLayerRecomposePrompt(Boolean(originalUrl));
      const referenceImages = originalUrl ? [uploaded.r2Url, originalUrl] : [uploaded.r2Url];

      const task = await submitImageTask({
        projectId,
        model: NANO_BANANA_3_MODEL_ID,
        imageSize: "2K",
        aspectRatio,
        numberOfImages: 1,
        referenceImages,
        prompt,
      });
      if (useAIStore.getState().projectId !== projectId || !editor.getShape(group.id)) return;

      const placeholderId = createPlaceholderShape(editor, {
        taskId: task.id,
        outputIndex: 0,
        aspectRatio,
        modelId: NANO_BANANA_3_MODEL_ID,
        modelName: t("studio.decomposedGroup.recompose"),
        prompt: t("studio.decomposedGroup.recompose"),
        imageSize: "2K",
        mediaType: "image",
        source: "generating",
        position: placePlaceholderNextToShape(editor, group.id, aspectRatio),
      });

      bindTask(task, placeholderId);
      requestCanvasSave();
      toast.success(t("studio.decomposedGroup.recomposeSubmitted"));
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : t("studio.decomposedGroup.recomposeFailed"),
      );
    } finally {
      setIsRecomposing(false);
    }
  };

  const handleMerge = async () => {
    if (!projectId || isMerging) return;
    setIsMerging(true);
    try {
      await runFlattenShapes({
        editor,
        shapes: [group],
        projectId,
        boundsMode: "original",
      });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t("floatingToolbar.mergeFailed"));
    } finally {
      setIsMerging(false);
    }
  };

  const handleUngroup = () => {
    editor.markHistoryStoppingPoint();
    editor.ungroupShapes([group.id]);
    requestCanvasSave();
  };

  const handleExportPng = async () => {
    if (isExporting) return;
    setIsExporting(true);
    try {
      const rendered = await renderArtwork(editor, [group.id], "png", "original");
      downloadBlob(rendered.blob, `artwork-${Date.now()}.png`);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : t("studio.decomposedGroup.exportFailed"),
      );
    } finally {
      setIsExporting(false);
    }
  };

  const handleCopySvg = async () => {
    const svg = serializeShapesToEditableSvg(editor, [group]);
    if (!svg) {
      toast.error(t("svgToolbar.copyFailed"));
      return;
    }
    try {
      await copySvgToClipboard(svg);
      toast.success(t("svgToolbar.copiedSvg"));
    } catch {
      toast.error(t("svgToolbar.copyFailed"));
    }
  };

  return (
    <TooltipProvider delayDuration={150}>
      <div
        role="toolbar"
        aria-label={t("studio.decomposedGroup.toolbarLabel")}
        data-testid="decomposed-group-toolbar"
        className="flex min-w-0 max-w-[calc(100vw-16px)] items-center justify-between gap-1 overflow-x-auto whitespace-nowrap"
      >
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              disabled={isRecomposing || !projectId}
              aria-busy={isRecomposing}
              onClick={() => void handleRecompose()}
              className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full bg-primary px-3 text-xs font-semibold text-primary-foreground transition-colors hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isRecomposing ? (
                <BerryOrbit className="size-3.5" />
              ) : (
                <SparkleIcon className="h-3.5 w-3.5" weight="fill" />
              )}
              <span>{t("studio.decomposedGroup.recompose")}</span>
            </button>
          </TooltipTrigger>
          <TooltipContent side="top" className="max-w-xs">
            <div className="flex flex-col gap-1">
              <span>{t("studio.decomposedGroup.recomposeHelp")}</span>
              {showCost ? (
                <span className="inline-flex items-center gap-1 text-[11px] font-medium tabular-nums">
                  <LightningIcon className="h-3 w-3 text-yellow-400" weight="fill" />
                  {costLabel(recomposeCostMicroUsd)}
                </span>
              ) : null}
            </div>
          </TooltipContent>
        </Tooltip>

        <button
          type="button"
          disabled={isMerging || !projectId}
          aria-busy={isMerging}
          onClick={() => void handleMerge()}
          className={buttonClassName}
        >
          {isMerging ? <BerryOrbit className="size-3.5" /> : <StackIcon className="h-4 w-4" />}
          <span>{t("studio.decomposedGroup.merge")}</span>
        </button>

        <button type="button" onClick={handleUngroup} className={buttonClassName}>
          <UniteSquareIcon className="h-4 w-4" />
          <span>{t("studio.decomposedGroup.ungroup")}</span>
        </button>

        <button
          type="button"
          data-testid="decomposed-group-copy-svg"
          onClick={() => void handleCopySvg()}
          className={buttonClassName}
        >
          <CopyIcon className="h-4 w-4" />
          <span>{t("studio.decomposedGroup.copySvg")}</span>
        </button>

        <button
          type="button"
          disabled={isExporting}
          aria-busy={isExporting}
          onClick={() => void handleExportPng()}
          className={buttonClassName}
        >
          {isExporting ? (
            <BerryOrbit className="size-3.5" />
          ) : (
            <DownloadSimpleIcon className="h-4 w-4" />
          )}
          <span>{t("studio.decomposedGroup.exportPng")}</span>
        </button>

        <SelectionLayerMenu />
      </div>
    </TooltipProvider>
  );
}
