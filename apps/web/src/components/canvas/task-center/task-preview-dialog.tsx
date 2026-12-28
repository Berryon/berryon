import { ImageIcon, VideoCameraIcon, WarningCircleIcon } from "@phosphor-icons/react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { useEditor } from "tldraw";
import { BerryonLoader } from "@/components/common/berryon-loader";
import type { PlacedBox } from "@/lib/image-assets";
import type { CanvasGenerationTask } from "@/stores/use-generation-task-store";
import {
  getGenerationTaskTitle,
  isGenerationTaskSubmissionUnknown,
} from "../generation-task-panel-utils";
import type { TaskPreviewState, TaskResult } from "./task-center-types";
import { getTaskResults } from "./task-center-utils";
import { downloadTaskResult, placeTaskResultOnCanvas } from "./task-media-actions";
import { TaskResultPreviewDialog } from "./task-result-preview-dialog";

function PreviewStatusMark({ task }: { task: CanvasGenerationTask }) {
  if (isGenerationTaskSubmissionUnknown(task)) {
    return <WarningCircleIcon className="h-10 w-10 text-destructive" />;
  }
  if (task.status === "failed") {
    return <WarningCircleIcon className="h-10 w-10 text-destructive" />;
  }
  if (task.status === "queued" || task.status === "running") {
    return <BerryonLoader size="region" />;
  }
  return task.type === "video_generate" ? (
    <VideoCameraIcon className="h-10 w-10 text-muted-foreground" />
  ) : (
    <ImageIcon className="h-10 w-10 text-muted-foreground" />
  );
}

export function TaskPreviewDialog({
  tasks,
  preview,
  onPreviewChange,
}: {
  tasks: CanvasGenerationTask[];
  preview: TaskPreviewState | null;
  onPreviewChange: (preview: TaskPreviewState | null) => void;
}) {
  const { t } = useTranslation("canvas");
  const editor = useEditor();
  const [lastPlacedBox, setLastPlacedBox] = useState<PlacedBox | null>(null);
  const [isPlacing, setIsPlacing] = useState(false);
  const task = preview
    ? (tasks.find((candidate) => candidate.id === preview.taskId) ?? null)
    : null;
  const results = task ? getTaskResults(task) : [];
  const title = task
    ? getGenerationTaskTitle(task, {
        upscale: (factor) => t("rail.taskDetail.labels.upscale", { factor }),
        angle: t("rail.taskDetail.labels.angle"),
        bgRemove: t("rail.taskDetail.labels.bgRemove"),
        vectorize: t("rail.taskDetail.labels.vectorize"),
        expand: t("rail.taskDetail.labels.expand"),
        untitled: t("rail.taskDetail.labels.untitled"),
      })
    : "";

  const handlePlace = async (result: TaskResult, resultIndex: number) => {
    if (!task || isPlacing) return;
    setIsPlacing(true);
    try {
      const placed = await placeTaskResultOnCanvas({
        editor,
        task,
        result,
        outputIndex: resultIndex,
        title,
        lastPlacedBox,
      });
      setLastPlacedBox(placed);
      toast.success(t("rail.taskActions.applySuccess"));
    } catch (error) {
      console.error("Failed to place task result on canvas", error);
      toast.error(t("rail.taskActions.applyFailed"));
    } finally {
      setIsPlacing(false);
    }
  };

  return (
    <TaskResultPreviewDialog
      open={Boolean(preview && task)}
      results={results}
      selectedMediaId={preview?.mediaId ?? null}
      onOpenChange={(open) => !open && onPreviewChange(null)}
      onSelectMedia={(mediaId) => task && onPreviewChange({ taskId: task.id, mediaId })}
      onDownload={(result, index) => void downloadTaskResult(result, index)}
      onPlace={(result, index) => void handlePlace(result, index)}
      isPlacing={isPlacing}
      emptyState={task ? <PreviewStatusMark task={task} /> : null}
    />
  );
}
