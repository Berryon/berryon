import { XIcon } from "@phosphor-icons/react";
import type { AgentQuestionCandidate } from "@repo/shared";
import { type PointerEvent, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { type Editor, type TLShapeId, useEditor } from "tldraw";
import { Button } from "@/components/ui/button";
import { useAgentQuestionCanvasPick } from "@/stores/use-agent-question-canvas-pick";
import { useAgentStore } from "@/stores/use-agent-store";
import { useAIStore } from "@/stores/use-ai-store";
import { getCanvasReferenceImage } from "./chat-composer-references";

export function matchesQuestionCanvasImage(editor: Editor, candidate: AgentQuestionCandidate) {
  if (!candidate.shapeId) return false;
  const shape = editor.getShape(candidate.shapeId as TLShapeId);
  return (
    shape?.type === "image" &&
    editor.isShapeInPage(shape) &&
    !editor.isShapeHidden(shape) &&
    getCanvasReferenceImage(editor, shape.id)?.src === candidate.url
  );
}

export function AgentQuestionCanvasPicker() {
  const editor = useEditor();
  const pick = useAgentQuestionCanvasPick((state) => state.pick);
  const projectId = useAIStore((state) => state.projectId);
  const activeProjectId = useAgentStore((state) => state.activeProjectId);
  if (
    !pick ||
    pick.editor !== editor ||
    projectId !== pick.projectId ||
    activeProjectId !== projectId
  )
    return null;

  return <ActiveCanvasPicker key={pick.ownerId} pick={pick} />;
}

function ActiveCanvasPicker({
  pick,
}: {
  pick: NonNullable<ReturnType<typeof useAgentQuestionCanvasPick.getState>["pick"]>;
}) {
  const { t } = useTranslation("canvas");
  const [missed, setMissed] = useState(false);
  const dismissButton = useRef<HTMLButtonElement>(null);
  const hitLayer = useRef<HTMLDivElement>(null);
  const { editor } = pick;

  useEffect(() => {
    dismissButton.current?.focus();
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      pick.onDismiss();
    };
    const stopHorizontalSwipe = (event: WheelEvent) => {
      if (event.deltaX > 0) event.preventDefault();
    };
    const layer = hitLayer.current;
    window.addEventListener("keydown", handleEscape, true);
    layer?.addEventListener("wheel", stopHorizontalSwipe, { passive: false });
    return () => {
      window.removeEventListener("keydown", handleEscape, true);
      layer?.removeEventListener("wheel", stopHorizontalSwipe);
    };
  }, [pick]);

  const handlePick = (event: PointerEvent<HTMLDivElement>) => {
    if (!event.isPrimary || event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();

    if (
      useAgentQuestionCanvasPick.getState().pick !== pick ||
      useAIStore.getState().projectId !== pick.projectId ||
      useAgentStore.getState().activeProjectId !== pick.projectId ||
      useAgentStore.getState().editorRef !== editor
    ) {
      return;
    }

    const point = editor.screenToPage({ x: event.clientX, y: event.clientY });
    // Resolve the top hit before checking eligibility to avoid selecting a covered image.
    const shape = editor.getShapeAtPoint(point, {
      renderingOnly: true,
      hitInside: true,
      hitLocked: true,
    });
    const candidate = shape && pick.candidates.find((item) => item.shapeId === shape.id);
    if (!candidate) {
      setMissed(true);
      return;
    }
    if (!matchesQuestionCanvasImage(editor, candidate)) {
      pick.onStale();
      return;
    }
    pick.onPick(candidate);
  };

  return (
    <>
      <div
        ref={hitLayer}
        aria-hidden="true"
        className="pointer-events-auto fixed inset-0 z-180 cursor-crosshair touch-none overscroll-contain bg-background/20"
        onPointerDown={handlePick}
      />
      <div className="pointer-events-auto fixed top-14 left-1/2 z-310 flex w-max max-w-[calc(100%-1.5rem)] -translate-x-1/2 items-center gap-2 rounded-xl border border-border bg-popover px-2.5 py-1.5 shadow-lg md:top-4">
        <p className="text-xs text-foreground" role="status">
          {t(missed ? "chat.question.canvasMiss" : "chat.question.canvasInstruction")}
        </p>
        <Button
          ref={dismissButton}
          type="button"
          size="sm"
          variant="ghost"
          className="shrink-0"
          onClick={pick.onDismiss}
        >
          <XIcon aria-hidden="true" />
          {t("chat.question.closePicker")}
        </Button>
      </div>
    </>
  );
}
