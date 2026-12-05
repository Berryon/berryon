import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { type Editor, useEditor } from "tldraw";
import { requestCanvasSave } from "@/lib/canvas-events";
import { type CanvasStarterBlock, getCanvasStarterCase } from "@/lib/canvas-starter-cases";
import { SCRIPT_SHAPE_TYPE } from "@/lib/shapes/script/script-types";
import { STICKY_NOTE_SHAPE_TYPE } from "@/lib/shapes/sticky-note/sticky-note-types";
import { createSketchBoard } from "@/lib/sketch-board";
import { useAgentStore } from "@/stores/use-agent-store";

interface CanvasStarterCaseSeederProps {
  starterCaseId?: string | null;
  canSeed?: boolean;
  onSeeded?: () => void;
}

function shouldSeedStarterCase(editor: Editor) {
  return editor.getCurrentPageShapes().length === 0;
}

function createStarterPanel(
  editor: Editor,
  block: CanvasStarterBlock,
  title: string,
  body: string,
) {
  editor.createShape({
    type: SCRIPT_SHAPE_TYPE,
    x: block.x,
    y: block.y,
    props: {
      w: block.w,
      h: block.h,
      title,
      content: body,
    },
  });
}

function createStarterNote(editor: Editor, block: CanvasStarterBlock, title: string, body: string) {
  editor.createShape({
    type: STICKY_NOTE_SHAPE_TYPE,
    x: block.x,
    y: block.y,
    props: {
      w: block.w,
      h: block.h,
      color: block.color ?? "white",
      fontSize: 14,
      content: `**${title}**\n\n${body}`,
    },
  });
}

export function CanvasStarterCaseSeeder({
  starterCaseId,
  canSeed = true,
  onSeeded,
}: CanvasStarterCaseSeederProps) {
  const editor = useEditor();
  const { t } = useTranslation("starterCases");
  const seededRef = useRef(false);

  useEffect(() => {
    if (!canSeed) return;
    if (seededRef.current) return;
    if (starterCaseId === "sketch" && shouldSeedStarterCase(editor)) {
      seededRef.current = true;
      useAgentStore.getState().closePanel();
      createSketchBoard(editor);
      onSeeded?.();
      return;
    }
    const starterCase = getCanvasStarterCase(starterCaseId);
    if (!starterCase || !shouldSeedStarterCase(editor)) {
      onSeeded?.();
      return;
    }

    seededRef.current = true;
    for (const block of starterCase.blocks) {
      const title = t(block.titleKey);
      const body = t(block.bodyKey);
      if (block.surface === "note") {
        createStarterNote(editor, block, title, body);
      } else {
        createStarterPanel(editor, block, title, body);
      }
    }

    const bounds = editor.getCurrentPageBounds();
    if (bounds) {
      editor.zoomToBounds(bounds, { animation: { duration: 240 } });
    }
    requestCanvasSave();
    onSeeded?.();
  }, [canSeed, editor, onSeeded, starterCaseId, t]);

  return null;
}
