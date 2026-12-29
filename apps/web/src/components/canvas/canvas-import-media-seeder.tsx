import type { GenerationTaskResult } from "@repo/shared";
import { useEffect, useRef } from "react";
import { toast } from "sonner";
import { useEditor } from "tldraw";
import { i18n } from "@/i18n";
import { requestCanvasSave, requestCanvasSaveAndWait } from "@/lib/canvas-events";
import {
  createCanvasImportSeedLifecycle,
  runCanvasImportSeed,
} from "@/lib/canvas-import-media-seed";
import { addImageFromUrl, addVideoFromUrl, type ImageMeta } from "@/lib/image-assets";
import { importDecomposedTask } from "@/lib/import-decomposed-task";
import { clearLayerizeDraft } from "@/lib/layerize-draft";

export interface InitialCanvasImportMedia {
  id: string;
  layers?: GenerationTaskResult[];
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
    ...(media.prompt?.trim() && { name: media.prompt.trim().slice(0, 80) }),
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
  ready = true,
  onSettled,
}: {
  media: InitialCanvasImportMedia | null;
  ready?: boolean;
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
    if (!ready || !media?.r2Url) return;

    const currentMedia = media;
    lifecycle.attach(currentMedia.id);
    const attempt = lifecycle.begin(currentMedia.id);

    if (attempt && currentMedia.layers) {
      const importLayers = async () => {
        if (!lifecycle.canCommit(currentMedia.id, attempt)) return;
        try {
          importDecomposedTask(editor, currentMedia.id, currentMedia.layers!);
          await requestCanvasSaveAndWait();
          if (!lifecycle.canCommit(currentMedia.id, attempt)) return;
          clearLayerizeDraft(currentMedia.id);
          lifecycle.complete(currentMedia.id, attempt);
          lifecycle.settle();
        } catch (error) {
          if (!lifecycle.canCommit(currentMedia.id, attempt)) return;
          console.error("Failed to import layer group:", error);
          toast.error(i18n.t("canvas:page.importLayersFailed"), {
            action: {
              label: i18n.t("canvas:page.retryImport"),
              onClick: () => {
                void importLayers();
              },
            },
          });
        }
      };
      void importLayers();
    } else if (attempt) {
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
      if (currentMedia.layers && attempt) lifecycle.cancel(currentMedia.id, attempt);
    };
  }, [editor, lifecycle, media, ready]);

  return null;
}
