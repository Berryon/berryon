import { GridFourIcon, SpinnerGapIcon } from "@phosphor-icons/react";
import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { stopEventPropagation, useEditor } from "tldraw";
import { i18n } from "@/i18n";
import { api } from "@/lib/api";
import { useSession } from "@/lib/auth-client";
import { requestCanvasSave } from "@/lib/canvas-events";
import { promptFirstPurchase } from "@/lib/first-purchase";
import { generationCommandHeaders } from "@/lib/generation-command-headers";
import {
  createPlaceholderShape,
  removePlaceholderShape,
  updatePlaceholderWithImage,
} from "@/lib/image-assets";
import { getStoryboardShotTypeLabelKey } from "@/lib/shapes/storyboard-table/storyboard-shot-types";
import type {
  StoryboardRow,
  TLStoryboardTableShape,
} from "@/lib/shapes/storyboard-table/storyboard-table-types";
import { useAIStore } from "@/stores/use-ai-store";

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
  const [panelCount, setPanelCount] = useState<number>(6);
  const [shotRatio, setShotRatio] = useState<"16:9" | "9:16" | "1:1">("16:9");
  const [gridPrompt, setGridPrompt] = useState("");
  const [isGenerating, setIsGenerating] = useState(false);

  const handleGenerate = useCallback(async () => {
    if (!session || !projectId || isGenerating || shape.props.rows.length === 0) return;
    setIsGenerating(true);

    let shapeIdStr: string | null = null;
    try {
      if (await promptFirstPurchase(session.user.id)) return;
      if (useAIStore.getState().projectId !== projectId) return;
      const prompt = buildGridPrompt(shape.props.rows, panelCount, shotRatio, gridPrompt);
      const tableProps = shape.props as { w?: number };
      const taskId = `grid-image-${Date.now()}`;

      shapeIdStr = createPlaceholderShape(editor, {
        taskId,
        aspectRatio: "auto",
        modelId: "nano-banana-2",
        modelName: "Nanobanana",
        prompt,
        imageSize: "2K",
        position: {
          x: shape.x + (tableProps.w ?? 600) + 40,
          y: shape.y + 200,
          anchorLeft: true,
        },
      });

      let referenceImages: string[] | undefined;
      if (refImages.length > 0) {
        referenceImages = refImages.map((img) => img.src);
      }

      const body = {
        projectId,
        prompt,
        aspectRatio: "auto" as const,
        imageSize: "2K" as const,
        model: "nano-banana-2" as const,
        numberOfImages: 1,
        referenceImages,
      };
      const response = await api.api["ai-images"].generate.$post(
        { json: body },
        { headers: await generationCommandHeaders() },
      );

      const json = await response.json();
      if (!json.success) throw new Error(t("storyboardBar.generateGrid"));

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const data = json.data as any;
      const image = data.image as { r2Url: string; id: string };
      await updatePlaceholderWithImage(editor, shapeIdStr, image.r2Url, image.id);
      requestCanvasSave();
    } catch (err) {
      console.error("[GridImage] generation failed:", err);
      if (shapeIdStr) removePlaceholderShape(editor, shapeIdStr);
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
    panelCount,
    shotRatio,
    gridPrompt,
    session,
    t,
  ]);

  return (
    <>
      {/* Settings row */}
      <div className="flex items-center gap-2">
        {/* Shot ratio pills */}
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

        {/* Panel count pills */}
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

        {/* Generate button */}
        <button
          type="button"
          onClick={handleGenerate}
          disabled={isGenerating || shape.props.rows.length === 0}
          className="flex h-8 items-center gap-1.5 rounded-full bg-primary px-3 text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-50"
        >
          {isGenerating ? (
            <SpinnerGapIcon className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <GridFourIcon className="h-3.5 w-3.5" />
          )}
          <span className="text-xs font-medium">
            {isGenerating ? t("storyboardBar.generating") : t("storyboardBar.generateGrid")}
          </span>
        </button>
      </div>

      {/* Textarea row */}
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
