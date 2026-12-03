import { useTranslation } from "react-i18next";
import { readGenerationBinding } from "@/lib/generation-binding";
import type { ImageMeta } from "@/lib/image-assets";
import { useGenerationTaskStore } from "@/stores/use-generation-task-store";
import { MediaPlaceholder, type MediaPlaceholderProps } from "./media-placeholder";

export function ShapeMediaPlaceholder({
  meta,
  ...frame
}: Pick<MediaPlaceholderProps, "mediaType" | "frameWidth" | "frameHeight"> & { meta: ImageMeta }) {
  const { t } = useTranslation("canvas");
  const binding = readGenerationBinding(meta);
  const id = binding?.taskId;
  const task = useGenerationTaskStore((state) => (id ? state.tasks.get(id) : undefined));
  const state = meta.deliveryState;
  if (meta.deliverableId && (state === "pending" || state === "paused" || state === "blocked")) {
    return (
      <div className="grid h-full w-full place-items-center rounded-xl bg-muted text-xs text-muted-foreground">
        {t(`delivery.states.${state}`)}
      </div>
    );
  }
  let status: MediaPlaceholderProps["status"] = "loading";
  if (meta.source === "draft") status = "draft";
  if (
    binding?.status === "pending" ||
    meta.source === "generating" ||
    meta.source === "decomposing"
  ) {
    status = task?.status === "queued" ? "queued" : "generating";
  }
  return <MediaPlaceholder {...frame} status={status} queuePosition={task?.queuePosition} />;
}
