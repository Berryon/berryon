import { readGenerationBinding } from "@/lib/generation-binding";
import type { ImageMeta } from "@/lib/image-assets";
import { useGenerationTaskStore } from "@/stores/use-generation-task-store";
import { MediaPlaceholder, type MediaPlaceholderProps } from "./media-placeholder";

export function ShapeMediaPlaceholder({
  meta,
  ...frame
}: Pick<MediaPlaceholderProps, "mediaType" | "frameWidth" | "frameHeight"> & { meta: ImageMeta }) {
  const id = readGenerationBinding(meta)?.taskId;
  const task = useGenerationTaskStore((state) => (id ? state.tasks.get(id) : undefined));
  let status: MediaPlaceholderProps["status"] = "loading";
  if (meta.source === "draft") status = "draft";
  if (meta.source === "generating" || meta.source === "decomposing") {
    status = task?.status === "queued" ? "queued" : "generating";
  }
  return <MediaPlaceholder {...frame} status={status} queuePosition={task?.queuePosition} />;
}
