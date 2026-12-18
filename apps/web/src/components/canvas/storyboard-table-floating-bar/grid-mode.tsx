import { GridFourIcon } from "@phosphor-icons/react";
import { quoteImageMicroUsd } from "@repo/shared";
import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { stopEventPropagation, useEditor } from "tldraw";
import { BerryOrbit } from "@/components/common/berryon-loader";
import { i18n } from "@/i18n";
import { useSession } from "@/lib/auth-client";
import { requestCanvasSave } from "@/lib/canvas-events";
import { promptFirstPurchase } from "@/lib/first-purchase";
import { createPlaceholderShape } from "@/lib/image-assets";
import { getStoryboardShotTypeLabelKey } from "@/lib/shapes/storyboard-table/storyboard-shot-types";
import type {
  StoryboardRow,
  TLStoryboardTableShape,
} from "@/lib/shapes/storyboard-table/storyboard-table-types";
import { useAIStore } from "@/stores/use-ai-store";
import { useGenerationTaskStore } from "@/stores/use-generation-task-store";
import { PendingActionLabel } from "../pending-action-label";
import { useCanvasCost } from "../use-canvas-cost";

const GRID_IMAGE = {
  model: "nano-banana-2",
  imageSize: "2K",
  numberOfImages: 1,
  aspectRatio: "auto",
} as const;

const PANEL_COUNT_OPTIONS = [6, 9, 12, 15] as const;

const SHOT_RATIO_OPTIONS = ["16:9", "9:16", "1:1"] as const;

function buildGridPrompt(
  rows: StoryboardRow[],
  panelCount: number,
  shotRatio: string,
  userPrompt: string,
): string {
  const parts: string[] = [];
  parts.push(
    `Professional cinematic storyboard contact sheet with ${panelCount} panels.`,
    `Each panel is in ${shotRatio} aspect ratio.`,
    "Clean grid layout, professional, muted cinematic color palette, no text overlays, no panel numbers.",
    "",
  );
  const usableRows = rows.slice(0, panelCount);
  for (let i = 0; i < usableRows.length; i++) {
    const row = usableRows[i];
    const segments: string[] = [];
    if (row.scene) segments.push(row.scene);
    if (row.shotType) {
      const shotTypeLabelKey = getStoryboardShotTypeLabelKey(row.shotType);
      const shotTypeLabel = shotTypeLabelKey
        ? i18n.t(`canvas:storyboardTable.shotTypes.${shotTypeLabelKey}`)
        : row.shotType;
      segments.push(`Shot type: ${shotTypeLabel}`);
    }
    if (row.cameraWork) segments.push(`Camera: ${row.cameraWork}`);
    if (segments.length > 0) {
      parts.push(`Panel ${i + 1}: ${segments.join(". ")}.`);
    }
  }
  if (userPrompt.trim()) {
    parts.push("", userPrompt.trim());
  }
  return parts.join("\n");
}

interface GridModeProps {
  shape: TLStoryboardTableShape;
  refImages: { id: string; src: string }[];
}

export function GridMode({ shape, refImages }: GridModeProps) {
  const { data: session } = useSession();
  const editor = useEditor();
  const projectId = useAIStore((s) => s.projectId);
  const { t } = useTranslation("canvas");
  const quoteCost = useCanvasCost();
  const { cost, approvedMicroUsd } = quoteCost(
    () =>
      quoteImageMicroUsd({
        modelId: GRID_IMAGE.model,
        imageSize: GRID_IMAGE.imageSize,
        numberOfImages: GRID_IMAGE.numberOfImages,
        aspectRatio: GRID_IMAGE.aspectRatio,
        referenceImageCount: refImages.length,
      }).microUsd,
  );
  const [panelCount, setPanelCount] = useState<number>(6);
  const [shotRatio, setShotRatio] = useState<"16:9" | "9:16" | "1:1">("16:9");
  const [gridPrompt, setGridPrompt] = useState("");
  const [isGenerating, setIsGenerating] = useState(false);

  const handleGenerate = useCallback(async () => {
    if (!session || !projectId || isGenerating || shape.props.rows.length === 0) return;
    setIsGenerating(true);

    try {
      if (await promptFirstPurchase(session.user.id)) return;
      if (useAIStore.getState().projectId !== projectId) return;
      const prompt = buildGridPrompt(shape.props.rows, panelCount, shotRatio, gridPrompt);
      const tableProps = shape.props as { w?: number };

      let referenceImages: string[] | undefined;
      if (refImages.length > 0) {
        referenceImages = refImages.map((img) => img.src);
      }

      const body = {
        projectId,
        prompt,
        ...GRID_IMAGE,
        referenceImages,
      };
      const store = useGenerationTaskStore.getState();
      const task = await store.submitImageTask(body, approvedMicroUsd);
      if (useAIStore.getState().projectId !== projectId) return;
      const shapeId = createPlaceholderShape(editor, {
        taskId: task.id,
        outputIndex: 0,
        mediaType: "image",
        source: "generating",
        aspectRatio: "auto",
        modelId: GRID_IMAGE.model,
        modelName: "Nanobanana",
        prompt,
        imageSize: GRID_IMAGE.imageSize,
        position: {
          x: shape.x + (tableProps.w ?? 600) + 40,
          y: shape.y + 200,
          anchorLeft: true,
        },
      });
      store.bindTask(task, shapeId);
      requestCanvasSave();
    } catch (err) {
      console.error("[GridImage] generation failed:", err);
      toast.error(
        err instanceof Error && err.message ? err.message : t("storyboardBar.generateGrid"),
      );
    } finally {
      setIsGenerating(false);
    }
  }, [
    editor,
    projectId,
    isGenerating,
    shape,
    refImages,
    approvedMicroUsd,
    panelCount,
    shotRatio,
    gridPrompt,
    session,
    t,
  ]);

  return (
    <>
      <div className="flex items-center gap-2">
        <div className="flex items-center rounded-[12px] bg-muted/65 p-0.5">
          {SHOT_RATIO_OPTIONS.map((opt) => (
            <button
              type="button"
              key={opt}
              onClick={() => setShotRatio(opt)}
              className={`flex h-8 items-center rounded-[9px] px-2.5 text-xs font-medium transition-colors ${
                shotRatio === opt
                  ? "bg-accent text-foreground"
                  : "text-muted-foreground hover:bg-accent/80 hover:text-foreground"
              }`}
            >
              {t(`storyboardBar.shotRatios.${opt}`)}
            </button>
          ))}
        </div>

        <div className="flex items-center rounded-[12px] bg-muted/65 p-0.5">
          {PANEL_COUNT_OPTIONS.map((n) => (
            <button
              type="button"
              key={n}
              onClick={() => setPanelCount(n)}
              className={`flex h-8 items-center rounded-[9px] px-2.5 text-xs font-medium transition-colors ${
                panelCount === n
                  ? "bg-accent text-foreground"
                  : "text-muted-foreground hover:bg-accent/80 hover:text-foreground"
              }`}
            >
              {n}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={handleGenerate}
          aria-busy={isGenerating}
          disabled={isGenerating || shape.props.rows.length === 0}
          className="flex h-8 items-center gap-1.5 rounded-full bg-primary px-3 text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-50"
        >
          {isGenerating ? (
            <BerryOrbit className="size-3.5" />
          ) : (
            <GridFourIcon className="h-3.5 w-3.5" />
          )}
          <span className="text-xs font-medium">
            <PendingActionLabel
              pending={isGenerating}
              label={t("storyboardBar.generateGrid")}
              pendingLabel={t("storyboardBar.generating")}
            />
          </span>
          {cost && <span className="text-xs tabular-nums">{cost}</span>}
        </button>
      </div>

      <textarea
        value={gridPrompt}
        onChange={(e) => setGridPrompt(e.target.value)}
        onPointerDown={stopEventPropagation}
        placeholder={t("storyboardBar.gridPromptPlaceholder")}
        rows={1}
        className="w-full resize-none rounded-[9px] bg-muted/65 px-3 py-1.5 text-xs text-foreground placeholder:text-muted-foreground outline-hidden transition-colors focus:bg-accent"
        onFocus={(e) => {
          e.currentTarget.rows = 3;
        }}
        onBlur={(e) => {
          if (!e.currentTarget.value) e.currentTarget.rows = 1;
        }}
      />
    </>
  );
}
