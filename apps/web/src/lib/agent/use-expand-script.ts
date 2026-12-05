/**
 * useExpandScript
 * Calls /api/agent/expand-script to expand a brief story outline
 * into a full screenplay, then updates the script shape content.
 */

import { useCallback, useState } from "react";
import { type TLShapeId, useEditor } from "tldraw";
import { scriptEditorMap } from "@/components/canvas/script-editor/script-editor-store";
import { env } from "@/env";
import type { TLScriptShape } from "@/lib/shapes/script/script-types";
import { useAIStore } from "@/stores/use-ai-store";

export function useExpandScript() {
  const editor = useEditor();
  const projectId = useAIStore((s) => s.projectId);
  const [isExpanding, setIsExpanding] = useState(false);

  const expandScript = useCallback(
    async (shapeId: TLShapeId) => {
      if (!projectId || isExpanding) return;

      const shape = editor.getShape<TLScriptShape>(shapeId);
      if (!shape) return;

      const { content, title } = shape.props;
      if (!content.trim()) return;

      setIsExpanding(true);

      try {
        const response = await fetch(`${env.VITE_API_URL}/api/agent/expand-script`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({
            projectId,
            scriptContent: content,
            scriptTitle: title || undefined,
          }),
        });

        if (!response.ok) {
          throw new Error(`HTTP ${response.status}`);
        }

        const json = await response.json();
        if (json.success && json.data?.expandedScript) {
          const expandedScript = json.data.expandedScript as string;

          // Update tiptap editor directly (if available) so content renders immediately
          const tiptap = scriptEditorMap.get(shapeId);
          if (tiptap) {
            tiptap.commands.setContent(expandedScript);
          }

          // Also update shape props for persistence
          editor.updateShape<TLScriptShape>({
            id: shapeId,
            type: "script",
            props: { content: expandedScript },
          });
        }
      } catch (err) {
        console.error("[useExpandScript] failed:", err);
      } finally {
        setIsExpanding(false);
      }
    },
    [editor, projectId, isExpanding],
  );

  return { expandScript, isExpanding };
}
