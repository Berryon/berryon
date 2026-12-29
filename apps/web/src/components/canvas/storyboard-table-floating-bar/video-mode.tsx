import { CaretDownIcon, VideoCameraIcon } from "@phosphor-icons/react";
import type { VideoAspectRatio, VideoModel } from "@repo/shared";
import { quoteVideoMicroUsd, VIDEO_MODELS, type VideoModelConfig } from "@repo/shared";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { useEditor } from "tldraw";
import { BerryOrbit } from "@/components/common/berryon-loader";
import { useSession } from "@/lib/auth-client";
import { useBillingEnabled, useCostLabel } from "@/lib/billing-display";
import { requestCanvasSave } from "@/lib/canvas-events";
import { promptFirstPurchase } from "@/lib/first-purchase";
import { createPlaceholderShape, getVideoPlaceholderDimensions } from "@/lib/image-assets";
import { getModelDescriptionKey } from "@/lib/model-display";
import type {
  StoryboardRow,
  TLStoryboardTableShape,
} from "@/lib/shapes/storyboard-table/storyboard-table-types";
import { useAIStore } from "@/stores/use-ai-store";
import { useGenerationTaskStore } from "@/stores/use-generation-task-store";
import { AspectRatioIcon } from "../aspect-ratio-icon";
import { PendingActionLabel } from "../pending-action-label";
import { VideoDurationSlider } from "../video-duration-slider";

const STORYBOARD_VIDEO_MODELS: VideoModelConfig[] = [
  VIDEO_MODELS["seedance-2.6"],
  VIDEO_MODELS["pixverse-v7"],
  VIDEO_MODELS["seedance-2.6-flash"],
  VIDEO_MODELS["kling-v4.5-preview"],
  VIDEO_MODELS["kling-v3-pro"],
  VIDEO_MODELS["seedance-v1.5-pro"],
  VIDEO_MODELS["seedance-2.0"],
  VIDEO_MODELS["seedance-2.0-fast"],
];

const ASPECT_RATIO_OPTIONS: { value: VideoAspectRatio; label: string }[] = [
  { value: "auto", label: "Auto" },
  { value: "21:9", label: "21:9" },
  { value: "16:9", label: "16:9" },
  { value: "9:16", label: "9:16" },
  { value: "1:1", label: "1:1" },
  { value: "4:3", label: "4:3" },
  { value: "3:4", label: "3:4" },
];

/** Parse "M:SS" to total seconds, returns 0 on failure */
function parseTimepoint(tp: string): number {
  const match = tp.match(/^(\d+):(\d{2})$/);
  if (!match) return 0;
  return Number.parseInt(match[1], 10) * 60 + Number.parseInt(match[2], 10);
}

/** Extract total duration from the last row's timeRange end point */
function computeDuration(rows: StoryboardRow[]): number {
  if (rows.length === 0) return 5;
  const lastRow = rows[rows.length - 1];
  const parts = lastRow.timeRange.split("-");
  if (parts.length !== 2) return 5;
  const endSec = parseTimepoint(parts[1].trim());
  return Math.max(3, Math.min(15, endSec || 5));
}

/** Snap a computed duration to the nearest value in the list */
function snapDuration(seconds: number, options: number[]): number {
  let best = options[0];
  let bestDiff = Math.abs(seconds - best);
  for (const d of options) {
    const diff = Math.abs(seconds - d);
    if (diff < bestDiff) {
      best = d;
      bestDiff = diff;
    }
  }
  return best;
}

/** Build a video prompt from storyboard rows */
function buildVideoPrompt(title: string, rows: StoryboardRow[]): string {
  if (rows.length === 0) return title || "A cinematic video scene";
  const parts: string[] = [];
  parts.push(`Cinematic video: "${title || "Untitled scene"}".`);
  for (const row of rows) {
    const segments: string[] = [];
    if (row.scene) segments.push(row.scene);
    if (row.cameraWork) segments.push(`Camera: ${row.cameraWork}`);
    if (row.dialogue) segments.push(`Dialogue: "${row.dialogue}"`);
    if (row.soundEffect) segments.push(`Sound: ${row.soundEffect}`);
    if (segments.length > 0) {
      parts.push(`[${row.timeRange}] ${segments.join(". ")}`);
    }
  }
  return parts.join("\n");
}

interface VideoModeProps {
  shape: TLStoryboardTableShape;
  refImages: { id: string; src: string }[];
}

export function VideoMode({ shape, refImages }: VideoModeProps) {
  const editor = useEditor();
  const { data: session, isPending: isSessionPending } = useSession();
  const generatingRef = useRef(false);
  const projectId = useAIStore((s) => s.projectId);
  const { t } = useTranslation("canvas");
  const costLabel = useCostLabel();
  const billingEnabled = useBillingEnabled();
  const [isGenerating, setIsGenerating] = useState(false);

  // VideoIcon params -- local state
  const [model, setModel] = useState<VideoModelConfig>(STORYBOARD_VIDEO_MODELS[0]);
  const [aspectRatio, setAspectRatio] = useState<VideoAspectRatio>("16:9");
  const autoDur = snapDuration(computeDuration(shape.props.rows), model.supportedDurations);
  const [duration, setDuration] = useState<number>(autoDur);
  const approvedMicroUsd = billingEnabled
    ? quoteVideoMicroUsd({ modelId: model.id, duration }).microUsd
    : undefined;
  const [showSettings, setShowSettings] = useState(false);
  const settingsRef = useRef<HTMLDivElement>(null);

  // When model changes, validate aspect ratio and duration
  const handleModelChange = (m: VideoModelConfig) => {
    setModel(m);
    if (!m.supportedAspectRatios.includes(aspectRatio)) {
      setAspectRatio(m.supportedAspectRatios[0] as VideoAspectRatio);
    }
    if (!m.supportedDurations.includes(duration)) {
      setDuration(snapDuration(duration, m.supportedDurations));
    }
  };

  useEffect(() => {
    if (!showSettings) return;
    const handleClick = (e: MouseEvent) => {
      if (settingsRef.current && !settingsRef.current.contains(e.target as Node)) {
        setShowSettings(false);
      }
    };
    document.addEventListener("pointerdown", handleClick);
    return () => document.removeEventListener("pointerdown", handleClick);
  }, [showSettings]);

  const handleGenerateVideo = useCallback(async () => {
    if (
      !projectId ||
      isGenerating ||
      generatingRef.current ||
      isSessionPending ||
      !session?.user.id
    )
      return;
    generatingRef.current = true;
    setIsGenerating(true);
    try {
      if (await promptFirstPurchase(session.user.id)) return;
      if (useAIStore.getState().projectId !== projectId) return;
      const { rows, title } = shape.props;
      const prompt = buildVideoPrompt(title, rows);
      const tableProps = shape.props as { w?: number };
      const { height: ph } = getVideoPlaceholderDimensions(aspectRatio);

      let referenceImage: string | undefined;
      if (refImages.length > 0) referenceImage = refImages[0].src;
      const referenceImages = referenceImage ? [referenceImage] : undefined;
      const body = {
        projectId,
        prompt,
        model: model.id as VideoModel,
        aspectRatio,
        duration,
        referenceImages,
      };
      const store = useGenerationTaskStore.getState();
      const task = await store.submitVideoTask(body, approvedMicroUsd);
      if (useAIStore.getState().projectId !== projectId) return;
      const shapeId = createPlaceholderShape(editor, {
        taskId: task.id,
        outputIndex: 0,
        mediaType: "video",
        source: "generating",
        aspectRatio,
        modelId: model.id,
        modelName: model.name,
        prompt,
        imageSize: "1K",
        position: {
          x: shape.x + (tableProps.w ?? 600) + 40,
          y: shape.y + ph / 2,
          anchorLeft: true,
        },
      });
      store.bindTask(task, shapeId);
      requestCanvasSave();
    } catch (err) {
      console.error("[StoryboardVideo] generation failed:", err);
      toast.error(
        err instanceof Error && err.message ? err.message : t("storyboardBar.generateVideo"),
      );
    } finally {
      generatingRef.current = false;
      setIsGenerating(false);
    }
  }, [
    editor,
    projectId,
    isGenerating,
    isSessionPending,
    session?.user.id,
    shape,
    refImages,
    model,
    aspectRatio,
    duration,
    approvedMicroUsd,
    t,
  ]);

  return (
    <>
      <div ref={settingsRef} className="relative">
        <button
          type="button"
          onClick={() => setShowSettings(!showSettings)}
          className="flex h-8 items-center gap-1.5 rounded-full px-3 text-xs text-muted-foreground transition-colors hover:bg-accent/80 hover:text-foreground"
        >
          <span>{model.name}</span>
          <span className="text-border">·</span>
          <span>{aspectRatio}</span>
          <span className="text-border">·</span>
          <span>{duration}s</span>
          <CaretDownIcon className="h-3 w-3" />
        </button>

        {showSettings && (
          <div className="absolute bottom-full left-1/2 z-50 mb-2 w-60 -translate-x-1/2 rounded-[12px] border border-border/80 bg-popover/75 backdrop-blur-md p-3">
            <p className="mb-2 text-[10px] font-medium uppercase tracking-[0.16em] text-muted-foreground/80">
              {t("storyboardBar.model")}
            </p>
            <div className="mb-3 flex flex-col gap-1">
              {STORYBOARD_VIDEO_MODELS.map((m) => {
                const descriptionKey = getModelDescriptionKey(m);

                return (
                  <button
                    type="button"
                    key={m.id}
                    onClick={() => handleModelChange(m)}
                    className={`flex items-center justify-between rounded-[8px] px-3 py-1.5 text-left transition-colors ${
                      model.id === m.id
                        ? "bg-accent text-foreground"
                        : "bg-muted/65 text-muted-foreground hover:bg-accent/80"
                    }`}
                  >
                    <div>
                      <div className="text-xs font-medium">{m.name}</div>
                      {descriptionKey && (
                        <div className="text-[10px] text-muted-foreground">{t(descriptionKey)}</div>
                      )}
                    </div>
                    {billingEnabled && (
                      <span className="text-[10px] tabular-nums text-muted-foreground">
                        {costLabel(
                          quoteVideoMicroUsd({
                            modelId: m.id,
                            duration: snapDuration(duration, m.supportedDurations),
                          }).microUsd,
                        )}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            <p className="mb-2 text-[10px] font-medium uppercase tracking-[0.16em] text-muted-foreground/80">
              {t("storyboardBar.aspectRatio")}
            </p>
            <div className="mb-3 grid grid-cols-3 gap-1.5">
              {ASPECT_RATIO_OPTIONS.filter((o) =>
                model.supportedAspectRatios.includes(o.value),
              ).map((opt) => {
                const isActive = aspectRatio === opt.value;
                return (
                  <button
                    type="button"
                    key={opt.value}
                    onClick={() => setAspectRatio(opt.value)}
                    className={`flex flex-col items-center gap-1 rounded-[7px] px-2 py-2 transition-colors ${
                      isActive
                        ? "bg-accent text-foreground"
                        : "bg-muted/65 text-muted-foreground hover:bg-accent/80"
                    }`}
                  >
                    <AspectRatioIcon ratio={opt.value} size={24} active={isActive} />
                    <span className="text-[10px] font-medium leading-none">{opt.label}</span>
                  </button>
                );
              })}
            </div>

            <p className="mb-2 text-[10px] font-medium uppercase tracking-[0.16em] text-muted-foreground/80">
              {t("storyboardBar.duration")}
            </p>
            <VideoDurationSlider
              value={duration}
              options={model.supportedDurations}
              onChange={setDuration}
              ariaLabel={t("storyboardBar.duration")}
            />
          </div>
        )}
      </div>

      <button
        type="button"
        onClick={handleGenerateVideo}
        aria-busy={isGenerating}
        disabled={isGenerating || shape.props.rows.length === 0}
        className="flex h-8 items-center gap-1.5 rounded-full bg-primary px-3 text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-50"
      >
        {isGenerating ? (
          <BerryOrbit className="size-3.5" />
        ) : (
          <VideoCameraIcon className="h-3.5 w-3.5" />
        )}
        <span className="text-xs font-medium">
          <PendingActionLabel
            pending={isGenerating}
            label={t("storyboardBar.generateVideo")}
            pendingLabel={t("storyboardBar.generating")}
          />
        </span>
        {approvedMicroUsd !== undefined && (
          <span className="text-xs tabular-nums">{costLabel(approvedMicroUsd)}</span>
        )}
      </button>
    </>
  );
}
