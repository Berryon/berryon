/**
 * useGenerateStoryboardTable
 * Calls /api/agent/generate-storyboard-table to parse a script
 * into storyboard table rows, then creates a storyboard table shape on the canvas.
 */

import { env } from "@/env";
import { requestCanvasSave } from "@/lib/canvas-events";
import { STORYBOARD_TABLE_TYPE } from "@/lib/shapes/storyboard-table/storyboard-table-types";
import type { StoryboardRow } from "@/lib/shapes/storyboard-table/storyboard-table-types";
import { useAIStore } from "@/stores/use-ai-store";
import { useCallback, useState } from "react";
import { type TLShapeId, createShapeId, useEditor } from "tldraw";

interface GenerateParams {
  scriptShapeId?: string;
  scriptContent: string;
  scriptTitle?: string;
}

const TABLE_W = 900;
const TABLE_H = 400;
const GAP = 40;

export function useGenerateStoryboardTable() {
  const editor = useEditor();
  const projectId = useAIStore((s) => s.projectId);
  const [isGenerating, setIsGenerating] = useState(false);

  const generate = useCallback(
    async (params: GenerateParams) => {
      if (!projectId || isGenerating) return;
      setIsGenerating(true);

      try {
        const response = await fetch(`${env.VITE_API_URL}/api/agent/generate-storyboard-table`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({ projectId, ...params }),
        });

        if (!response.ok) {
          throw new Error(`HTTP ${response.status}`);
        }

        const json = await response.json();
        if (!json.success || !json.data?.rows) {
          throw new Error(json.error?.message || "Failed to generate storyboard table");
        }

        const rows: StoryboardRow[] = json.data.rows.map(
          (row: Omit<StoryboardRow, "id">, i: number) => ({
            ...row,
            id: `row-${i}-${Date.now()}`,
          }),
        );

        // Position table to the right of script shape, or at viewport center
        let tableX: number;
        let tableY: number;

        if (params.scriptShapeId) {
          const scriptShape = editor.getShape(params.scriptShapeId as TLShapeId);
          if (scriptShape) {
            const props = scriptShape.props as { w?: number };
            tableX = scriptShape.x + (props.w ?? 400) + GAP;
            tableY = scriptShape.y;
          } else {
            const viewport = editor.getViewportPageBounds();
            tableX = viewport.x + viewport.w / 2 - TABLE_W / 2;
            tableY = viewport.y + viewport.h / 2 - TABLE_H / 2;
          }
        } else {
          const viewport = editor.getViewportPageBounds();
          tableX = viewport.x + viewport.w / 2 - TABLE_W / 2;
          tableY = viewport.y + viewport.h / 2 - TABLE_H / 2;
        }

        const tableId = createShapeId();
        editor.createShape({
          id: tableId,
          type: STORYBOARD_TABLE_TYPE,
          x: tableX,
          y: tableY,
          props: {
            w: TABLE_W,
            h: TABLE_H,
            title: params.scriptTitle || "分镜表",
            rows,
            characters: [],
          },
        });

        editor.select(tableId);
        requestCanvasSave();
      } catch (err) {
        console.error("[useGenerateStoryboardTable] failed:", err);
      } finally {
        setIsGenerating(false);
      }
    },
    [editor, projectId, isGenerating],
  );

  return { generate, isGenerating };
}
