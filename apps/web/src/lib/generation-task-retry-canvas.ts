import type { GenerationTaskSummary } from "@repo/shared";
import type { Editor, TLShapeId } from "tldraw";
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
  type PlaceholderOptions,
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

export interface RemovedPlaceholderGeometry {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Remember where a placeholder sat so a late result can return to the same slot. */
export function readPlaceholderGeometry(
  editor: Editor,
  shapeId: string,
): RemovedPlaceholderGeometry | undefined {
  const bounds = editor.getShapePageBounds(shapeId as TLShapeId);
  return bounds ? { x: bounds.x, y: bounds.y, width: bounds.w, height: bounds.h } : undefined;
}

/**
 * A task that timed out (and was refunded) later succeeded. Recreate one pending placeholder per
 * result that is not already on the canvas; the normal resolve pass then fills them in.
 * Outputs bound to a shape in any state are skipped, so reloads and other tabs never duplicate.
 */
export function restoreLateResultToCanvas(
  editor: Editor,
  task: GenerationTaskSummary,
  removed?: ReadonlyMap<number, RemovedPlaceholderGeometry>,
): string[] {
  const results = task.results ?? [];
  const existing = new Set(
    editor.getCurrentPageShapes().flatMap((shape) => {
      const binding = readGenerationBinding(shape.meta);
      return binding?.taskId === task.id ? [binding.outputIndex] : [];
    }),
  );
  const created: string[] = [];
  results.forEach((result, index) => {
    if (existing.has(index)) return;
    let options: PlaceholderOptions;
    try {
      options = buildPlaceholderOptionsFromTask(task, index);
    } catch {
      // Agent tasks can lack a parseable payload; the result itself is enough to place a card.
      const aspectRatio =
        result.width && result.height ? `${result.width}:${result.height}` : "1:1";
      options = {
        taskId: task.id,
        outputIndex: index,
        aspectRatio,
        modelId: task.providerModel || "agent",
        modelName: task.source === "agent" ? "Agent" : task.providerModel,
        prompt: "",
        imageSize: "1K",
        source: "generating",
      };
    }
    options = { ...options, mediaType: result.mediaType };

    const previous = removed?.get(index);
    if (previous) {
      created.push(
        createPlaceholderShape(editor, {
          ...options,
          displaySize: { width: previous.width, height: previous.height },
          position: { x: previous.x, y: previous.y + previous.height / 2, anchorLeft: true },
        }),
      );
      return;
    }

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
  });
  return created;
}
