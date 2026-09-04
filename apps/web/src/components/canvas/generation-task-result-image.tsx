import { OptimizedCdnImage } from "@/components/common/optimized-cdn-image";
import { requestComposerReference } from "@/lib/canvas-events";
import { selectAndFocusCanvasShape } from "@/lib/canvas-shape-focus";
import { useAgentStore } from "@/stores/use-agent-store";
import type { AgentMessageGenerationTaskSegment } from "@repo/shared";
import type { TLShapeId } from "tldraw";
import { findGenerationResultShapeId } from "./chat-direct-generation-history";

type GenerationResult = NonNullable<AgentMessageGenerationTaskSegment["results"]>[number];

export function GenerationTaskResultImage({
  alt,
  index,
  result,
  taskId,
}: {
  alt: string;
  index: number;
  result: GenerationResult;
  taskId: string;
}) {
  const editor = useAgentStore((state) => state.editorRef);

  const handleClick = () => {
    if (!editor) return;
    const shapeId = findGenerationResultShapeId(
      editor.getCurrentPageShapes(),
      taskId,
      result.mediaId,
      index,
    );
    if (!shapeId) return;
    requestComposerReference(shapeId);
    selectAndFocusCanvasShape(editor, shapeId as TLShapeId);
  };

  return (
    <button
      type="button"
      className="block h-full w-full cursor-pointer focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
      onClick={handleClick}
      aria-label={alt}
    >
      <OptimizedCdnImage
        src={result.url}
        preset="preview"
        alt={alt}
        className="h-full w-full bg-background object-contain"
        loading="lazy"
        decoding="async"
      />
    </button>
  );
}
