import type { GenerationTaskSummary } from "@repo/shared";
import type { Editor } from "tldraw";
import { readGenerationBinding } from "./generation-binding";
import {
  buildPlaceholderOptionsFromTask,
  getTaskPlaceholderCount,
} from "./generation-task-canvas-meta";
import {
  createPlaceholderShape,
  findNonOverlappingPosition,
  getPlaceholderDimensions,
  getVideoPlaceholderDimensions,
} from "./image-assets";

/** Recreate the failed attempt's removed placeholders using the accepted task's real ID. */
export function restoreRetriedTaskToCanvas(editor: Editor, task: GenerationTaskSummary): string[] {
  const existing = new Set(
    editor.getCurrentPageShapes().flatMap((shape) => {
      const binding = readGenerationBinding(shape.meta);
      return binding?.taskId === task.id ? [binding.outputIndex] : [];
    }),
  );
  const created: string[] = [];
  for (let index = 0; index < getTaskPlaceholderCount(task); index++) {
    if (existing.has(index)) continue;
    const options = buildPlaceholderOptionsFromTask(task, index);
    const dimensions =
      options.mediaType === "video"
        ? getVideoPlaceholderDimensions(options.aspectRatio)
        : getPlaceholderDimensions(options.aspectRatio);
    const position = findNonOverlappingPosition(editor, [], dimensions.width, dimensions.height, {
      gap: 24,
    });
    created.push(
      createPlaceholderShape(editor, {
        ...options,
        position: { x: position.x, y: position.y + dimensions.height / 2, anchorLeft: true },
      }),
    );
  }
  return created;
}
