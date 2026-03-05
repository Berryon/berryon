import { SCRIPT_SHAPE_TYPE, type TLScriptShape } from "@/lib/shapes/script/script-types";
import { Loader2, Sparkles } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { type TLShapeId, useEditor } from "tldraw";

export function ScriptToolbar() {
  const editor = useEditor();
  const [selectedScriptId, setSelectedScriptId] = useState<TLShapeId | null>(null);
  const [toolbarPosition, setToolbarPosition] = useState<{ x: number; y: number } | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  // Track dragging
  useEffect(() => {
    const interval = setInterval(() => {
      setIsDragging(editor.inputs.isDragging);
    }, 50);
    return () => clearInterval(interval);
  }, [editor]);

  // Track selection
  const updateSelection = useCallback(() => {
    const shapes = editor.getSelectedShapes();
    const shape = shapes[0];
    if (shapes.length === 1 && shape.type === SCRIPT_SHAPE_TYPE) {
      setSelectedScriptId(shape.id);
      const bounds = editor.getShapePageBounds(shape.id);
      if (bounds) {
        const screenPoint = editor.pageToScreen({ x: bounds.x + bounds.w / 2, y: bounds.y });
        setToolbarPosition({ x: screenPoint.x, y: screenPoint.y - 48 });
      }
    } else {
      setSelectedScriptId(null);
      setToolbarPosition(null);
    }
  }, [editor]);

  useEffect(() => {
    updateSelection();
    const dispose = editor.store.listen(() => updateSelection());
    return () => dispose();
  }, [editor, updateSelection]);

  const handleGenerateStoryboard = useCallback(() => {
    if (!selectedScriptId) return;
    const shape = editor.getShape<TLScriptShape>(selectedScriptId);
    if (!shape) return;

    // Set isGenerating = true
    editor.updateShape<TLScriptShape>({
      id: shape.id,
      type: shape.type,
      props: { isGenerating: true },
    });

    // Dispatch custom event — chat panel listens for this
    const event = new CustomEvent("script:generateStoryboard", {
      detail: { shapeId: selectedScriptId, content: shape.props.content, title: shape.props.title },
    });
    window.dispatchEvent(event);
  }, [editor, selectedScriptId]);

  const isGenerating = (() => {
    if (!selectedScriptId) return false;
    const shape = editor.getShape<TLScriptShape>(selectedScriptId);
    return shape?.props.isGenerating ?? false;
  })();

  if (!selectedScriptId || !toolbarPosition || isDragging) return null;

  return (
    <div
      className="pointer-events-auto fixed z-50 flex items-center gap-1 whitespace-nowrap rounded-full border border-gray-200 bg-white px-2 py-1.5 shadow-lg"
      style={{
        left: toolbarPosition.x,
        top: toolbarPosition.y,
        transform: "translateX(-50%)",
      }}
    >
      <button
        onClick={handleGenerateStoryboard}
        disabled={isGenerating}
        className="flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-medium text-blue-600 transition-colors hover:bg-blue-50 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {isGenerating ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : (
          <Sparkles className="h-4 w-4" />
        )}
        <span>{isGenerating ? "生成中..." : "生成分镜"}</span>
      </button>
    </div>
  );
}
