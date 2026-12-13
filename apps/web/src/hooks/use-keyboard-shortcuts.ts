import { useEffect } from "react";
import { toast } from "sonner";
import { type Editor, GeoShapeGeoStyle } from "tldraw";
import { createDraftMediaCard } from "@/components/canvas/canvas-media-card";
import { i18n } from "@/i18n";
import {
  applyAlignToSelectedShapes,
  applyAutoLayoutToSelectedShapes,
  applyDistributeToSelectedShapes,
} from "@/lib/canvas-auto-layout";
import { duplicateShapesWithOffset } from "@/lib/canvas-duplicate";
import { requestCanvasSave } from "@/lib/canvas-events";
import {
  activateCanvasTextTool,
  reorderLayers,
  selectionRoots,
  toggleLayerHidden,
} from "@/lib/canvas-layer-actions";
import { runFlattenShapes } from "@/lib/flatten-shapes-handler";
import { sanitizeSerializableMeta } from "@/lib/generation-binding";
import { isComposingKey } from "@/lib/ime-keyboard";
import { useAgentStore } from "@/stores/use-agent-store";
import { useAIStore } from "@/stores/use-ai-store";
import { useCanvasRailStore } from "@/stores/use-canvas-rail-store";

export function toggleSelectedLayersHidden(editor: Editor) {
  if (editor.getIsReadonly()) return;
  const roots = selectionRoots(editor, editor.getSelectedShapeIds());
  if (roots.length === 0) return;
  for (const id of roots) {
    toggleLayerHidden(editor, id);
  }
}

export function toggleSelectedLayersLocked(editor: Editor) {
  if (editor.getIsReadonly()) return;
  const shapes = editor.getSelectedShapes();
  if (shapes.length === 0) return;
  const nextLocked = shapes.some((shape) => !shape.isLocked);
  editor.markHistoryStoppingPoint();
  editor.run(
    () =>
      editor.updateShapes(
        shapes.map((shape) => ({
          id: shape.id,
          type: shape.type,
          isLocked: nextLocked,
        })),
      ),
    { ignoreShapeLock: true },
  );
  requestCanvasSave();
}

export function flipSelectedImageShapes(editor: Editor, axis: "flipX" | "flipY") {
  if (editor.getIsReadonly()) return;
  const images = editor
    .getSelectedShapes()
    .filter((shape) => shape.type === "image" && !editor.isShapeOrAncestorLocked(shape));
  if (images.length === 0) return;
  editor.markHistoryStoppingPoint();
  editor.updateShapes(
    images.map((shape) => ({
      id: shape.id,
      type: shape.type,
      meta: sanitizeSerializableMeta({
        ...shape.meta,
        [axis]: shape.meta?.[axis] !== true,
      }),
    })),
  );
  requestCanvasSave();
}

export function mergeSelectedShapes(editor: Editor) {
  const selectedShapes = editor.getSelectedShapes();
  const projectId = useAIStore.getState().projectId;
  if (selectedShapes.length < 2 || !projectId) return false;
  void runFlattenShapes({ editor, shapes: selectedShapes, projectId }).catch((error) => {
    toast.error(
      error instanceof Error ? error.message : i18n.t("canvas:floatingToolbar.mergeFailed"),
    );
  });
  return true;
}

function isEditableTarget(el: unknown): boolean {
  if (!el || typeof el !== "object") return false;
  if (
    (typeof HTMLInputElement !== "undefined" && el instanceof HTMLInputElement) ||
    (typeof HTMLTextAreaElement !== "undefined" && el instanceof HTMLTextAreaElement) ||
    (typeof HTMLSelectElement !== "undefined" && el instanceof HTMLSelectElement)
  ) {
    return true;
  }
  const element = el as {
    tagName?: string;
    isContentEditable?: boolean;
    getAttribute?: (name: string) => string | null;
  };
  const tag = element.tagName?.toUpperCase();
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return true;
  if (element.isContentEditable) return true;
  const contentEditable = element.getAttribute?.("contenteditable");
  return (
    contentEditable === "true" || contentEditable === "" || contentEditable === "plaintext-only"
  );
}

function isMacPlatform(): boolean {
  return typeof navigator !== "undefined" && navigator.platform.toUpperCase().indexOf("MAC") >= 0;
}

function setCanvasTool(editor: Editor, tool: Parameters<Editor["setCurrentTool"]>[0]) {
  useCanvasRailStore.getState().setCommentToolActive(false);
  editor.setCurrentTool(tool);
}

function ownsKeyboard(target: EventTarget | null) {
  return (
    typeof Element !== "undefined" &&
    target instanceof Element &&
    target.closest(
      '[role="menu"], [role="dialog"], [role="alertdialog"], [role="listbox"], [aria-haspopup][aria-expanded="true"], [data-canvas-shortcuts="off"]',
    )
  );
}

export function handleCanvasKeyDown(editor: Editor, e: KeyboardEvent) {
  if (e.defaultPrevented || isComposingKey(e)) return;

  const isMac = isMacPlatform();
  const modifier = isMac ? e.metaKey : e.ctrlKey;
  const otherModifier = isMac ? e.ctrlKey : e.metaKey;

  const activeElement = typeof document !== "undefined" ? document.activeElement : null;
  // A portal can own the event even while its trigger retains focus.
  if ([e.target, activeElement].some(ownsKeyboard)) return;

  // Global shortcut: Cmd/Ctrl + / toggles Agent panel even while editing in chat composer.
  if (
    modifier &&
    !otherModifier &&
    !e.altKey &&
    !e.shiftKey &&
    (e.key === "/" || e.code === "Slash")
  ) {
    e.preventDefault();
    useAgentStore.getState().togglePanel();
    return;
  }

  const isInputFocused = isEditableTarget(activeElement) || isEditableTarget(e.target);

  if (isInputFocused || editor.getEditingShapeId() !== null || editor.menus.hasAnyOpenMenus()) {
    return;
  }

  const keyLower = e.key.toLowerCase();

  // Zoom & View
  if (modifier && !otherModifier && !e.altKey) {
    if (e.key === "+" || e.key === "=") {
      e.preventDefault();
      editor.zoomIn(editor.getViewportScreenCenter(), { animation: { duration: 220 } });
      return;
    }
    if (e.key === "-") {
      e.preventDefault();
      editor.zoomOut(editor.getViewportScreenCenter(), { animation: { duration: 220 } });
      return;
    }
    if (!e.shiftKey && e.key === "0") {
      e.preventDefault();
      editor.resetZoom(editor.getViewportScreenCenter(), { animation: { duration: 220 } });
      return;
    }
    if (!e.shiftKey && e.key === "1") {
      e.preventDefault();
      editor.zoomToFit({ animation: { duration: 220 } });
      return;
    }
    if (!e.shiftKey && keyLower === "a") {
      e.preventDefault();
      editor.selectAll();
      return;
    }
    if (!e.shiftKey && keyLower === "d") {
      e.preventDefault();
      const selectedShapeIds = editor.getSelectedShapeIds();
      if (selectedShapeIds.length > 0) {
        duplicateShapesWithOffset(editor, selectedShapeIds);
      }
      return;
    }
    if (!e.shiftKey && e.key === "]") {
      e.preventDefault();
      reorderLayers(editor, "forward");
      return;
    }
    if (!e.shiftKey && e.key === "[") {
      e.preventDefault();
      reorderLayers(editor, "backward");
      return;
    }
    if (e.shiftKey && (e.code === "KeyH" || keyLower === "h")) {
      e.preventDefault();
      toggleSelectedLayersHidden(editor);
      return;
    }
    if (e.shiftKey && (e.code === "KeyL" || keyLower === "l")) {
      e.preventDefault();
      toggleSelectedLayersLocked(editor);
      return;
    }
    if (!e.shiftKey && (e.code === "KeyE" || keyLower === "e")) {
      if (mergeSelectedShapes(editor)) {
        e.preventDefault();
      }
      return;
    }
    return;
  }

  // Delete / Escape
  if ((e.key === "Delete" || e.key === "Backspace") && !modifier && !otherModifier && !e.altKey) {
    // Focus may briefly fall back to body while a portal mounts or an input blurs.
    if (
      typeof document !== "undefined" &&
      document.querySelector(
        ':is([role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"])[data-state="open"], [data-canvas-shortcuts="off"]',
      )
    )
      return;
    const selectedShapes = editor.getSelectedShapes();
    if (selectedShapes.length > 0 && !e.repeat) {
      e.preventDefault();
      editor.deleteShapes(selectedShapes);
    }
    return;
  }

  if (e.key === "Escape") {
    editor.selectNone();
    if (useCanvasRailStore.getState().commentToolActive) {
      useCanvasRailStore.getState().setCommentToolActive(false);
    }
    return;
  }

  // Align & Distribute (Option/Alt + Key using e.code so macOS Option dead keys never break)
  if (e.altKey && !modifier && !otherModifier) {
    switch (e.code) {
      case "KeyA":
        if (!e.shiftKey) {
          e.preventDefault();
          applyAlignToSelectedShapes(editor, "left");
        }
        return;
      case "KeyD":
        if (!e.shiftKey) {
          e.preventDefault();
          applyAlignToSelectedShapes(editor, "right");
        }
        return;
      case "KeyW":
        if (!e.shiftKey) {
          e.preventDefault();
          applyAlignToSelectedShapes(editor, "top");
        }
        return;
      case "KeyS":
        if (!e.shiftKey) {
          e.preventDefault();
          applyAlignToSelectedShapes(editor, "bottom");
        }
        return;
      case "KeyH":
        e.preventDefault();
        if (e.shiftKey) applyDistributeToSelectedShapes(editor, "horizontal");
        else applyAlignToSelectedShapes(editor, "center-horizontal");
        return;
      case "KeyV":
        e.preventDefault();
        if (e.shiftKey) applyDistributeToSelectedShapes(editor, "vertical");
        else applyAlignToSelectedShapes(editor, "center-vertical");
        return;
      default:
        return;
    }
  }

  if (modifier || otherModifier || e.altKey) return;

  // Shortcuts modal (?)
  if (e.key === "?") {
    e.preventDefault();
    useCanvasRailStore.getState().toggleShortcutsModal();
    return;
  }

  // Shift + key shortcuts
  if (e.shiftKey) {
    if (e.code === "Digit1") {
      e.preventDefault();
      editor.zoomToFit({ animation: { duration: 200 } });
      return;
    }
    if (e.code === "Digit2") {
      e.preventDefault();
      editor.zoomToSelection({ animation: { duration: 200 } });
      return;
    }
    if (keyLower === "l") {
      e.preventDefault();
      setCanvasTool(editor, "arrow");
      return;
    }
    if (keyLower === "a") {
      if (editor.getSelectedShapeIds().length >= 2) {
        e.preventDefault();
        applyAutoLayoutToSelectedShapes(editor);
      }
      return;
    }
    if (e.code === "KeyH" || keyLower === "h") {
      e.preventDefault();
      flipSelectedImageShapes(editor, "flipX");
      return;
    }
    if (e.code === "KeyV" || keyLower === "v") {
      e.preventDefault();
      flipSelectedImageShapes(editor, "flipY");
      return;
    }
    return;
  }

  // Layer front/back
  if (e.key === "]") {
    e.preventDefault();
    reorderLayers(editor, "front");
    return;
  }
  if (e.key === "[") {
    e.preventDefault();
    reorderLayers(editor, "back");
    return;
  }

  // Single-key Tools
  switch (keyLower) {
    case "v":
      e.preventDefault();
      setCanvasTool(editor, "select");
      return;
    case "h":
      e.preventDefault();
      setCanvasTool(editor, "hand");
      return;
    case "f":
      e.preventDefault();
      setCanvasTool(editor, "frame");
      return;
    case "r":
      e.preventDefault();
      editor.setStyleForNextShapes?.(GeoShapeGeoStyle, "rectangle");
      setCanvasTool(editor, "geo");
      return;
    case "o":
      e.preventDefault();
      editor.setStyleForNextShapes?.(GeoShapeGeoStyle, "ellipse");
      setCanvasTool(editor, "geo");
      return;
    case "l":
      e.preventDefault();
      setCanvasTool(editor, "line");
      return;
    case "t":
      e.preventDefault();
      useCanvasRailStore.getState().setCommentToolActive(false);
      activateCanvasTextTool(editor);
      return;
    case "p":
      e.preventDefault();
      setCanvasTool(editor, "draw");
      return;
    case "a":
      e.preventDefault();
      useCanvasRailStore.getState().setCommentToolActive(false);
      createDraftMediaCard(editor, "image");
      return;
    case "s":
      e.preventDefault();
      useCanvasRailStore.getState().setCommentToolActive(false);
      createDraftMediaCard(editor, "video");
      return;
    case "c": {
      e.preventDefault();
      const rail = useCanvasRailStore.getState();
      rail.setCommentToolActive(!rail.commentToolActive);
      return;
    }
    default:
      return;
  }
}

export const useKeyboardShortcuts = (editor: Editor | null) => {
  useEffect(() => {
    if (!editor) return;

    const handleKeyDown = (e: KeyboardEvent) => handleCanvasKeyDown(editor, e);

    window.addEventListener("keydown", handleKeyDown);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [editor]);
};
