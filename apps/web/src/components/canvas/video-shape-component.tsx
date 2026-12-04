import { useCallback, useLayoutEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { type TLVideoShape, useEditor, useImageOrVideoAsset, useValue } from "tldraw";
import type { ImageMeta } from "@/lib/image-assets";
import { useCanvasMediaPreview } from "./canvas-media-preview";
import type { CanvasPlayerHandle } from "./canvas-media-session";
import { CanvasMediaSurface } from "./canvas-media-surface";
import { getCanvasMediaTarget } from "./canvas-media-target";
import { CanvasVideoPlayer } from "./canvas-video-player";
import { ShapeMediaPlaceholder } from "./shape-media-placeholder";
import { useMediaControlsLayoutMode } from "./use-media-controls-layout";

export function BerryonVideoComponent({ shape }: { shape: TLVideoShape }) {
  const { t } = useTranslation("canvas");
  const editor = useEditor();
  const media = useCanvasMediaPreview();
  const [player, setPlayer] = useState<CanvasPlayerHandle | null>(null);
  const { url } = useImageOrVideoAsset({
    shapeId: shape.id,
    assetId: shape.props.assetId,
    width: shape.props.w,
  });
  const target = useValue("video media target", () => getCanvasMediaTarget(editor, shape.id), [
    editor,
    shape.id,
  ]);
  const selected = useValue(
    "selected video",
    () => editor.getSelectedShapeIds().includes(shape.id),
    [editor, shape.id],
  );
  const layout = useMediaControlsLayoutMode(shape.id);
  const session = media?.session;
  const assetId = target?.assetId;
  const src = target?.src;
  useLayoutEffect(() => {
    if (!src || !player || !session) return;
    const currentTarget = getCanvasMediaTarget(editor, shape.id);
    if (currentTarget && currentTarget.assetId === assetId && currentTarget.src === src)
      return session.register(currentTarget, player);
  }, [editor, shape.id, assetId, src, player, session]);
  const attachPlayer = useCallback((handle: CanvasPlayerHandle | null) => setPlayer(handle), []);
  const meta = shape.meta as ImageMeta;
  const generating = ["draft", "generating", "decomposing", "uploading"].includes(
    meta.source ?? "",
  );
  if (generating || !url)
    return (
      <div className="h-full w-full overflow-hidden rounded-xl">
        <ShapeMediaPlaceholder
          mediaType="video"
          meta={meta}
          frameWidth={shape.props.w}
          frameHeight={shape.props.h}
        />
      </div>
    );
  const openPreview = () => {
    if (target && !media?.editing) media?.openPreview(target);
  };
  const coverUrl = typeof meta.coverUrl === "string" ? meta.coverUrl : undefined;
  const posterUrl = coverUrl || target?.poster || undefined;
  return (
    <CanvasMediaSurface shapeId={shape.id} kind="video">
      <CanvasVideoPlayer
        src={url}
        poster={posterUrl === url ? undefined : posterUrl}
        label={meta.name || t("videoPreview.video")}
        durationHint={meta.duration}
        playerRef={attachPlayer}
        selected={selected}
        compact={layout !== "full"}
        hideControls={layout === "toolbar"}
        useCanvasZoomVar
        onOpenFullscreen={openPreview}
        onStartPlaying={() => {
          if (target) session?.pauseOthers(target);
        }}
      />
    </CanvasMediaSurface>
  );
}
