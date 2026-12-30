import { deliverableSlotStatusSchema } from "@repo/shared";
import { useTranslation } from "react-i18next";
import { readGenerationBinding } from "@/lib/generation-binding";
import type { ImageMeta } from "@/lib/image-assets";
import { useGenerationTaskStore } from "@/stores/use-generation-task-store";
import { deliveryStateKey } from "./deliverable/delivery-state";
import { MediaPlaceholder, type MediaPlaceholderProps } from "./media-placeholder";

export function ShapeMediaPlaceholder({
  meta,
  ...frame
}: Pick<MediaPlaceholderProps, "mediaType" | "frameWidth" | "frameHeight"> & { meta: ImageMeta }) {
  const { t } = useTranslation("canvas");
  if (meta.deliverableId) {
    const state = deliverableSlotStatusSchema.shape.state.safeParse(meta.deliveryState);
    if (state.success) {
      return (
        <div
          role="status"
          className="grid h-full w-full place-items-center rounded-xl bg-muted text-xs text-muted-foreground"
        >
          {t(deliveryStateKey(state.data))}
        </div>
      );
    }
  }
  return <TaskPlaceholder meta={meta} {...frame} />;
}

function TaskPlaceholder({ meta, ...frame }: Parameters<typeof ShapeMediaPlaceholder>[0]) {
  const binding = readGenerationBinding(meta);
  const id = binding?.taskId;
  const task = useGenerationTaskStore((state) => (id ? state.tasks.get(id) : undefined));
  let status: MediaPlaceholderProps["status"] = "loading";
  if (meta.source === "draft") status = "draft";
  if (
    binding?.status === "pending" ||
    meta.source === "generating" ||
    meta.source === "decomposing"
  ) {
    status = task?.status === "queued" ? "queued" : "generating";
    if (task?.inputUploadPercent != null) status = "uploading";
  }
  return (
    <MediaPlaceholder
      {...frame}
      status={status}
      queuePosition={task?.queuePosition}
      progressFraction={(task?.inputUploadPercent ?? Number.NaN) / 100}
    />
  );
}
