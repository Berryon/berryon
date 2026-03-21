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
import { useTranslation } from "react-i18next";
import { type TLShapeId, createShapeId, useEditor } from "tldraw";

interface GenerateParams {
  scriptShapeId?: string;
  scriptContent: string;
  scriptTitle?: string;
}

const TABLE_W = 900;
const TABLE_H = 400;
const GAP = 40;
const TABLE_GAP = 24;

export function useGenerateStoryboardTable() {
  const editor = useEditor();
  const projectId = useAIStore((s) => s.projectId);
  const { t } = useTranslation("canvas");
  const [isGenerating, setIsGenerating] = useState(false);

  const generate = useCallback(
    async (params: GenerateParams) => {
      if (!projectId || isGenerating) return;
      setIsGenerating(true);

      // Calculate origin position: right of script shape, or viewport center
      let originX: number;
      let originY: number;

      if (params.scriptShapeId) {
        const scriptShape = editor.getShape(params.scriptShapeId as TLShapeId);
        if (scriptShape) {
          const props = scriptShape.props as { w?: number };
          originX = scriptShape.x + (props.w ?? 400) + GAP;
          originY = scriptShape.y;
        } else {
          const viewport = editor.getViewportPageBounds();
          originX = viewport.x + viewport.w / 2 - TABLE_W / 2;
          originY = viewport.y + viewport.h / 2 - TABLE_H / 2;
        }
      } else {
        const viewport = editor.getViewportPageBounds();
        originX = viewport.x + viewport.w / 2 - TABLE_W / 2;
        originY = viewport.y + viewport.h / 2 - TABLE_H / 2;
      }

      // Create placeholder table immediately so user sees it on canvas
      const placeholderId = createShapeId();
      editor.createShape({
        id: placeholderId,
        type: STORYBOARD_TABLE_TYPE,
        x: originX,
        y: originY,
        props: {
          w: TABLE_W,
          h: TABLE_H,
          title: `${params.scriptTitle || t("defaults.storyboard")} · ${t("defaults.generatingSuffix")}`,
          rows: [],
          characters: [],
          refImageIds: [],
        },
      });
      editor.select(placeholderId);
      requestCanvasSave();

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
        if (!json.success || !json.data?.scenes) {
          throw new Error(json.error?.message || t("errors.generateStoryboardFailed"));
        }

        type SceneData = {
          name: string;
          rows: Omit<StoryboardRow, "id">[];
        };
        const scenes: SceneData[] = json.data.scenes;

        // Remove placeholder
        editor.deleteShape(placeholderId);

        // Create one table shape per scene, stacked vertically
        const tableIds: TLShapeId[] = [];
        const ts = Date.now();

        for (let si = 0; si < scenes.length; si++) {
          const scene = scenes[si];
          const rows: StoryboardRow[] = scene.rows.map((row, ri) => ({
            ...row,
            id: `s${si}-r${ri}-${ts}`,
          }));

          const tableId = createShapeId();
          editor.createShape({
            id: tableId,
            type: STORYBOARD_TABLE_TYPE,
            x: originX,
            y: originY + si * (TABLE_H + TABLE_GAP),
            props: {
              w: TABLE_W,
              h: TABLE_H,
              title: scene.name,
              rows,
              characters: [],
              refImageIds: [],
            },
          });
          tableIds.push(tableId);
        }

        editor.select(...tableIds);
        requestCanvasSave();
      } catch (err) {
        console.error("[useGenerateStoryboardTable] failed:", err);
        // Remove placeholder on error
        if (editor.getShape(placeholderId)) {
          editor.deleteShape(placeholderId);
        }
      } finally {
        setIsGenerating(false);
      }
    },
    [editor, projectId, isGenerating, t],
  );

  return { generate, isGenerating };
}
