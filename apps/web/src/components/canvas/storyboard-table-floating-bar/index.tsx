import { useSelectionState } from "@/hooks/use-selection-state";
import { requestCanvasSave } from "@/lib/canvas-events";
import {
  STORYBOARD_TABLE_TYPE,
  type TLStoryboardTableShape,
} from "@/lib/shapes/storyboard-table/storyboard-table-types";
import { useAIStore } from "@/stores/use-ai-store";
import {
  GridFourIcon,
  PlusIcon,
  VideoCameraIcon,
  XIcon,
} from "@phosphor-icons/react";
import { useState } from "react";
import { type TLShapeId, stopEventPropagation, useEditor } from "tldraw";
import { GridMode } from "./grid-mode";
import { VideoMode } from "./video-mode";

type BarMode = "video" | "grid";

export function StoryboardTableFloatingBar() {
  const editor = useEditor();
  const { selection, screenPosition, isDragging } = useSelectionState();
  const shapeId = selection.type === "single-storyboard-table" ? selection.shapeId : null;
  const shape = shapeId
    ? (editor.getShape(shapeId as TLShapeId) as TLStoryboardTableShape | undefined)
    : undefined;
  if (!shape || shape.type !== STORYBOARD_TABLE_TYPE || !screenPosition || isDragging) return null;
  return <FloatingBarContent shape={shape} screenPosition={screenPosition} />;
}

function FloatingBarContent({
  shape,
  screenPosition,
}: {
  shape: TLStoryboardTableShape;
  screenPosition: { centerX: number; bottomY: number };
}) {
  const editor = useEditor();
  const enterPickRefImageMode = useAIStore((s) => s.enterPickRefImageMode);
  const [mode, setMode] = useState<BarMode>("video");

  const refImageIds: string[] = shape.props.refImageIds ?? [];

  // Resolve ref image IDs to thumbnail URLs, filter out stale
  const refImages: { id: string; src: string }[] = [];
  const staleIds: string[] = [];
  for (const id of refImageIds) {
    const imgShape = editor.getShape(id as TLShapeId);
    if (!imgShape || imgShape.type !== "image") {
      staleIds.push(id);
      continue;
    }
    const assetId = (imgShape.props as { assetId?: string }).assetId;
    if (!assetId) continue;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const asset = editor.getAsset(assetId as any);
    if (asset?.type === "image" && asset.props.src) {
      refImages.push({ id, src: asset.props.src });
    }
  }
  if (staleIds.length > 0) {
    const cleaned = refImageIds.filter((id) => !staleIds.includes(id));
    editor.updateShape<TLStoryboardTableShape>({
      id: shape.id,
      type: STORYBOARD_TABLE_TYPE,
      props: { refImageIds: cleaned },
    });
    requestCanvasSave();
  }

  const handleRemoveRefImage = (imageId: string) => {
    const updated = refImageIds.filter((id) => id !== imageId);
    editor.updateShape<TLStoryboardTableShape>({
      id: shape.id,
      type: STORYBOARD_TABLE_TYPE,
      props: { refImageIds: updated },
    });
    requestCanvasSave();
  };

  return (
    <div
      className="pointer-events-auto fixed z-50 flex flex-col gap-2 rounded-2xl border border-white/10 bg-surface px-4 py-2.5 shadow-2xl"
      style={{
        left: screenPosition.centerX,
        top: screenPosition.bottomY + 12,
        transform: "translateX(-50%)",
      }}
      onPointerDown={stopEventPropagation}
      onWheel={(e) => {
        if (Math.abs(e.deltaX) > 0) e.preventDefault();
      }}
    >
      {/* Main controls row */}
      <div className="flex items-center gap-3">
        {/* Ref image thumbnails */}
        <div className="flex items-center gap-1.5">
          {refImages.map((img) => (
            <button
              key={img.id}
              type="button"
              onClick={() => handleRemoveRefImage(img.id)}
              title="点击移除参考图"
              className="group relative h-7 w-7 overflow-hidden rounded-md border border-border"
            >
              <img
                src={img.src}
                alt=""
                className="h-full w-full object-cover"
                draggable={false}
              />
              <div className="absolute inset-0 flex items-center justify-center bg-black/50 opacity-0 transition-opacity group-hover:opacity-100">
                <XIcon className="h-3 w-3 text-white" />
              </div>
            </button>
          ))}
          <button
            type="button"
            onClick={() => enterPickRefImageMode(shape.id)}
            title="添加参考图"
            className="flex h-7 w-7 items-center justify-center rounded-md border border-dashed border-border hover:border-ring hover:bg-muted"
          >
            <PlusIcon className="h-3 w-3 text-muted-foreground" />
          </button>
        </div>

        <div className="h-5 w-px bg-border" />

        {/* Mode toggle */}
        <div className="flex items-center rounded-lg bg-muted p-0.5">
          <button
            type="button"
            onClick={() => setMode("video")}
            className={`flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium transition-colors ${
              mode === "video"
                ? "bg-card text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <VideoCameraIcon className="h-3 w-3" />
            <span>视频</span>
          </button>
          <button
            type="button"
            onClick={() => setMode("grid")}
            className={`flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium transition-colors ${
              mode === "grid"
                ? "bg-card text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <GridFourIcon className="h-3 w-3" />
            <span>宫格</span>
          </button>
        </div>

        {/* Mode-specific controls */}
        {mode === "video" && <VideoMode shape={shape} refImages={refImages} />}
      </div>

      {/* Grid mode renders its controls + textarea below the main row */}
      {mode === "grid" && <GridMode shape={shape} refImages={refImages} />}
    </div>
  );
}
