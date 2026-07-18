import { requestCanvasSave } from "@/lib/canvas-events";
import {
  createCanvasImportSeedLifecycle,
  runCanvasImportSeed,
} from "@/lib/canvas-import-media-seed";
import { type ImageMeta, addImageFromUrl, addVideoFromUrl } from "@/lib/image-assets";
import { useEffect, useRef } from "react";
import { useEditor } from "tldraw";

export interface InitialCanvasImportMedia {
  id: string;
  r2Url: string;
  mediaType: string;
  prompt?: string | null;
  model?: string | null;
  aspectRatio?: string | null;
  imageSize?: string | null;
  width?: number | null;
  height?: number | null;
}

function toCanvasMeta(media: InitialCanvasImportMedia): Partial<ImageMeta> {
  return {
    source: "ai-generated",
    mediaType: media.mediaType === "video" ? "video" : "image",
    imageId: media.id,
    name: "Marketing tool result",
    prompt: media.prompt ?? undefined,
    modelId: media.model ?? undefined,
    aspectRatio: media.aspectRatio ?? undefined,
    imageSize: media.imageSize ?? undefined,
    originalWidth: media.width ?? undefined,
    originalHeight: media.height ?? undefined,
    generatedAt: Date.now(),
  };
}

export function CanvasImportMediaSeeder({
  media,
  onSettled,
}: {
  media: InitialCanvasImportMedia | null;
  onSettled: () => void;
}) {
  const editor = useEditor();
  const onSettledRef = useRef(onSettled);
  onSettledRef.current = onSettled;
  const lifecycleRef = useRef<ReturnType<typeof createCanvasImportSeedLifecycle> | null>(null);
  if (!lifecycleRef.current) {
    lifecycleRef.current = createCanvasImportSeedLifecycle(onSettledRef);
  }
  const lifecycle = lifecycleRef.current;

  useEffect(() => {
    if (!media?.r2Url) return;

    const currentMedia = media;
    lifecycle.attach(currentMedia.id);
    const attempt = lifecycle.begin(currentMedia.id);

    if (attempt) {
      void runCanvasImportSeed({
        placeMedia: async () => {
          const meta = toCanvasMeta(currentMedia);
          if (currentMedia.mediaType === "video") {
            await addVideoFromUrl(editor, currentMedia.r2Url, meta);
          } else {
            await addImageFromUrl(editor, currentMedia.r2Url, meta);
          }
        },
        requestSave: requestCanvasSave,
        onSettled: lifecycle.settle,
        reportFailure: (error) => {
          lifecycle.fail(currentMedia.id, attempt);
          console.error("Failed to import media into canvas:", error);
        },
        onCancelled: () => lifecycle.cancel(currentMedia.id, attempt),
        onSucceeded: () => lifecycle.complete(currentMedia.id, attempt),
        isCancelled: () => !lifecycle.canCommit(currentMedia.id, attempt),
      });
    }

    return () => {
      lifecycle.detach(currentMedia.id);
    };
  }, [editor, lifecycle, media]);

  return null;
}
