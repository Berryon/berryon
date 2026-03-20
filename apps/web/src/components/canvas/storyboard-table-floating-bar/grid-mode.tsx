import { api } from "@/lib/api";
import { requestCanvasSave } from "@/lib/canvas-events";
import {
  createPlaceholderShape,
  removePlaceholderShape,
  updatePlaceholderWithImage,
} from "@/lib/image-assets";
import type { StoryboardRow } from "@/lib/shapes/storyboard-table/storyboard-table-types";
import type { TLStoryboardTableShape } from "@/lib/shapes/storyboard-table/storyboard-table-types";
import { useAIStore } from "@/stores/use-ai-store";
import { GridFourIcon, SpinnerGapIcon } from "@phosphor-icons/react";
import { useCallback, useState } from "react";
import { toast } from "sonner";
import { stopEventPropagation, useEditor } from "tldraw";

const PANEL_COUNT_OPTIONS = [6, 9, 12, 15] as const;

const SHOT_RATIO_OPTIONS: { value: "16:9" | "9:16" | "1:1"; label: string }[] = [
  { value: "16:9", label: "横屏" },
  { value: "9:16", label: "竖屏" },
  { value: "1:1", label: "方形" },
];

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
    if (row.shotType) segments.push(`Shot type: ${row.shotType}`);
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
  const editor = useEditor();
  const projectId = useAIStore((s) => s.projectId);
  const [panelCount, setPanelCount] = useState<number>(6);
  const [shotRatio, setShotRatio] = useState<"16:9" | "9:16" | "1:1">("16:9");
  const [gridPrompt, setGridPrompt] = useState("");
  const [isGenerating, setIsGenerating] = useState(false);

  const handleGenerate = useCallback(async () => {
    if (!projectId || isGenerating) return;
    setIsGenerating(true);

    const prompt = buildGridPrompt(shape.props.rows, panelCount, shotRatio, gridPrompt);
    const tableProps = shape.props as { w?: number };
    const taskId = `grid-image-${Date.now()}`;

    const shapeIdStr = createPlaceholderShape(editor, {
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

    try {
      let referenceImages: string[] | undefined;
      if (refImages.length > 0) {
        referenceImages = refImages.map((img) => img.src);
      }

      const response = await api.api["ai-images"].generate.$post({
        json: {
          projectId,
          prompt,
          aspectRatio: "auto",
          imageSize: "2K",
          model: "nano-banana-2",
          numberOfImages: 1,
          referenceImages,
        },
      });

      const json = await response.json();
      if (!json.success) throw new Error("Grid image generation failed");

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const data = json.data as any;
      const image = data.image as { r2Url: string; id: string };
      await updatePlaceholderWithImage(editor, shapeIdStr, image.r2Url, image.id);
      requestCanvasSave();
    } catch (err) {
      console.error("[GridImage] generation failed:", err);
      removePlaceholderShape(editor, shapeIdStr);
      toast.error(err instanceof Error ? err.message : "宫格图生成失败，请重试");
    } finally {
      setIsGenerating(false);
    }
  }, [editor, projectId, isGenerating, shape, refImages, panelCount, shotRatio, gridPrompt]);

  return (
    <>
      {/* Settings row */}
      <div className="flex items-center gap-2">
        {/* Shot ratio pills */}
        <div className="flex items-center rounded-[12px] bg-[rgba(45,45,49,0.88)] p-0.5">
          {SHOT_RATIO_OPTIONS.map((opt) => (
            <button
              type="button"
              key={opt.value}
              onClick={() => setShotRatio(opt.value)}
              className={`rounded-[8px] px-2 py-1 text-xs font-medium transition-colors ${
                shotRatio === opt.value
                  ? "bg-[#3a3a41] text-foreground"
                  : "text-muted-foreground hover:bg-white/5 hover:text-foreground"
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        {/* Panel count pills */}
        <div className="flex items-center rounded-[12px] bg-[rgba(45,45,49,0.88)] p-0.5">
          {PANEL_COUNT_OPTIONS.map((n) => (
            <button
              type="button"
              key={n}
              onClick={() => setPanelCount(n)}
              className={`rounded-[8px] px-2 py-1 text-xs font-medium transition-colors ${
                panelCount === n
                  ? "bg-[#3a3a41] text-foreground"
                  : "text-muted-foreground hover:bg-white/5 hover:text-foreground"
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
          className="flex h-8 items-center gap-1.5 rounded-full bg-[#4ade80] px-3 text-[#18181b] transition-opacity disabled:opacity-50"
        >
          {isGenerating ? (
            <SpinnerGapIcon className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <GridFourIcon className="h-3.5 w-3.5" />
          )}
          <span className="text-xs font-medium">{isGenerating ? "生成中..." : "生成宫格图"}</span>
        </button>
      </div>

      {/* Textarea row */}
      <textarea
        value={gridPrompt}
        onChange={(e) => setGridPrompt(e.target.value)}
        onPointerDown={stopEventPropagation}
        placeholder="描述整体风格、色调、氛围..."
        rows={1}
        className="w-full resize-none rounded-[10px] bg-[rgba(45,45,49,0.88)] px-3 py-1.5 text-xs text-foreground placeholder:text-muted-foreground outline-none focus:bg-[#323238]"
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
