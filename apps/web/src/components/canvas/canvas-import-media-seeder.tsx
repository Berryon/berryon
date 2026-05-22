import { requestCanvasSave } from "@/lib/canvas-events";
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
  onImported,
}: {
  media: InitialCanvasImportMedia | null;
  onImported: () => void;
}) {
  const editor = useEditor();
  const importedMediaIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (!media?.r2Url || importedMediaIdRef.current === media.id) return;

    const currentMedia = media;
    importedMediaIdRef.current = currentMedia.id;
    let cancelled = false;

    async function importMedia() {
      try {
        const meta = toCanvasMeta(currentMedia);
        if (currentMedia.mediaType === "video") {
          await addVideoFromUrl(editor, currentMedia.r2Url, meta);
        } else {
          await addImageFromUrl(editor, currentMedia.r2Url, meta);
        }
        requestCanvasSave();
        if (!cancelled) onImported();
      } catch (error) {
        importedMediaIdRef.current = null;
        console.error("Failed to import media into canvas:", error);
      }
    }

    void importMedia();
    return () => {
      cancelled = true;
    };
  }, [editor, media, onImported]);

  return null;
}
