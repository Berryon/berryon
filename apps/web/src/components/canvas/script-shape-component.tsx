import { stopEventPropagation, useEditor, useIsEditing } from "tldraw";
import type { TLScriptShape } from "@/lib/shapes/script/script-types";
import { ScrollText } from "lucide-react";

interface ScriptShapeComponentProps {
  shape: TLScriptShape;
}

export function ScriptShapeComponent({ shape }: ScriptShapeComponentProps) {
  const editor = useEditor();
  const isEditing = useIsEditing(shape.id);
  const { w, h, title, content } = shape.props;

  const updateProps = (partial: Partial<TLScriptShape["props"]>) => {
    editor.updateShape<TLScriptShape>({
      id: shape.id,
      type: shape.type,
      props: partial,
    });
  };

  return (
    <div
      style={{ width: w, height: h, pointerEvents: "all" }}
      className="flex flex-col overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm"
      onPointerDown={isEditing ? stopEventPropagation : undefined}
    >
      {/* Header */}
      <div className="flex items-center gap-2 border-b border-gray-100 px-3 py-2">
        <ScrollText className="h-3.5 w-3.5 shrink-0 text-blue-500" />
        {isEditing ? (
          <input
            type="text"
            value={title}
            onChange={(e) => updateProps({ title: e.target.value })}
            placeholder="脚本标题"
            className="flex-1 text-xs font-semibold text-gray-900 outline-none placeholder:text-gray-400"
          />
        ) : (
          <span className="truncate text-xs font-semibold text-gray-900">
            {title || "未命名脚本"}
          </span>
        )}
      </div>

      {/* Content */}
      <div className="flex-1 overflow-hidden px-3 py-2">
        {isEditing ? (
          <textarea
            value={content}
            onChange={(e) => updateProps({ content: e.target.value })}
            placeholder="在这里输入脚本内容..."
            className="h-full w-full resize-none text-xs leading-relaxed text-gray-700 outline-none placeholder:text-gray-400"
          />
        ) : (
          <p className="whitespace-pre-wrap text-xs leading-relaxed text-gray-600">
            {content || <span className="text-gray-400">双击编辑脚本...</span>}
          </p>
        )}
      </div>
    </div>
  );
}
