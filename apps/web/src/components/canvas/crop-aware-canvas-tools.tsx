import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { type TLShapeId, useEditor } from "tldraw";
import { useSelectionState } from "@/hooks/use-selection-state";
import { useAgentStore } from "@/stores/use-agent-store";
import { useComposerPins } from "@/stores/use-composer-pins";
import { focusAnnotationShape } from "./annotation-edit-overlay-layout";
import { useCanvasMediaPreview } from "./canvas-media-preview";
import { FloatingActionBar } from "./floating-action-bar";
import { getSelectionKey } from "./floating-action-bar-utils";
import { FloatingToolbar } from "./floating-toolbar";
import { ImageAdjustPopover } from "./image-adjust-popover";
import { ImageAnnotationEditOverlay, type StudioTab } from "./image-annotation-edit-overlay";
import { ImageCompressDialog } from "./image-compress-dialog";
import { ImageCropOverlay } from "./image-crop-overlay";
import { ImageEditTextPopover } from "./image-edit-text-popover";
import { ImageExpandOverlay } from "./image-expand-overlay";
import { ImagePinModeBar } from "./image-pin-mode-bar";
import { ImageVectorizeDialog } from "./image-vectorize-dialog";
import { convertImageShapeToMockup } from "./mockup/mockup-actions";
import { ShapeInfoButton } from "./shape-info-button";
import { SketchBoardPanel } from "./sketch-board-panel";
import { useCanvasRemixSession } from "./use-canvas-remix-session";

interface CropAwareCanvasToolsProps {
  projectId?: string;
}

export function CropAwareCanvasTools({ projectId }: CropAwareCanvasToolsProps) {
  const editor = useEditor();
  const [sketchEditing, setSketchEditing] = useState(false);
  const { selection, screenPosition, isDragging } = useSelectionState();
  const selectionKey = getSelectionKey(selection);
  const remixSession = useCanvasRemixSession(selection, selectionKey);
  const [cropMode, setCropMode] = useState<{
    shapeId: TLShapeId;
    restoreBounds: { x: number; y: number; w: number; h: number };
  } | null>(null);
  const [expandMode, setExpandMode] = useState<{
    shapeId: TLShapeId;
    restoreBounds: { x: number; y: number; w: number; h: number };
  } | null>(null);
  const [annotationEditMode, setAnnotationEditMode] = useState<{
    shapeId: TLShapeId;
    initialTab: StudioTab;
    restoreBounds: { x: number; y: number; w: number; h: number };
  } | null>(null);
  const [videoEditShapeId, setVideoEditShapeId] = useState<TLShapeId | null>(null);
  const [compressShapeId, setCompressShapeId] = useState<TLShapeId | null>(null);
  const [vectorizeShapeId, setVectorizeShapeId] = useState<TLShapeId | null>(null);
  const [editTextShapeId, setEditTextShapeId] = useState<TLShapeId | null>(null);
  const [adjustShapeId, setAdjustShapeId] = useState<TLShapeId | null>(null);

  useEffect(() => {
    if (selection.type === "single-video" && selection.shapeId === videoEditShapeId) return;
    setVideoEditShapeId(null);
  }, [selection, videoEditShapeId]);

  // Edit text and Adjust belong to one selected image; close them when the selection moves on.
  useEffect(() => {
    const selectedImageId = selection.type === "single-image" ? selection.shapeId : null;
    setEditTextShapeId((current) => (current === selectedImageId ? current : null));
    setAdjustShapeId((current) => (current === selectedImageId ? current : null));
  }, [selection]);

  const startEditText = useCallback((shapeId: TLShapeId) => {
    setAdjustShapeId(null);
    setEditTextShapeId(shapeId);
  }, []);
  const closeEditText = useCallback(() => setEditTextShapeId(null), []);
  const startAdjust = useCallback((shapeId: TLShapeId) => {
    setEditTextShapeId(null);
    setAdjustShapeId(shapeId);
  }, []);
  const closeAdjust = useCallback(() => setAdjustShapeId(null), []);

  const startImageCrop = useCallback(
    (shapeId: TLShapeId) => {
      const bounds = editor.getShapePageBounds(shapeId);
      if (!bounds) return;
      const viewport = editor.getViewportPageBounds();
      setCropMode({
        shapeId,
        restoreBounds: { x: viewport.x, y: viewport.y, w: viewport.w, h: viewport.h },
      });
      editor.select(shapeId);
      focusAnnotationShape(editor, shapeId, 220);
    },
    [editor],
  );

  const closeImageCrop = useCallback(
    (options?: { restoreView?: boolean }) => {
      if (options?.restoreView && cropMode) {
        editor.zoomToBounds(cropMode.restoreBounds, { animation: { duration: 180 } });
      }
      setCropMode(null);
    },
    [cropMode, editor],
  );

  const startImageExpand = useCallback(
    (shapeId: TLShapeId) => {
      const bounds = editor.getShapePageBounds(shapeId);
      if (!bounds) return;
      const viewport = editor.getViewportPageBounds();
      setExpandMode({
        shapeId,
        restoreBounds: { x: viewport.x, y: viewport.y, w: viewport.w, h: viewport.h },
      });
      editor.select(shapeId);
      const margin = Math.max(bounds.w, bounds.h) * 0.42;
      editor.zoomToBounds(
        {
          x: bounds.x - margin,
          y: bounds.y - margin,
          w: bounds.w + margin * 2.8,
          h: bounds.h + margin * 2,
        },
        { animation: { duration: 220 } },
      );
    },
    [editor],
  );

  const closeImageExpand = useCallback(
    (options?: { restoreView?: boolean }) => {
      if (options?.restoreView && expandMode) {
        editor.zoomToBounds(expandMode.restoreBounds, { animation: { duration: 180 } });
      }
      setExpandMode(null);
    },
    [editor, expandMode],
  );

  const startStudioEdit = useCallback(
    (shapeId: TLShapeId, initialTab: StudioTab = "object") => {
      const bounds = editor.getShapePageBounds(shapeId);
      if (!bounds) return;
      const viewport = editor.getViewportPageBounds();
      setEditTextShapeId(null);
      setAdjustShapeId(null);
      setAnnotationEditMode({
        shapeId,
        initialTab,
        restoreBounds: { x: viewport.x, y: viewport.y, w: viewport.w, h: viewport.h },
      });
      editor.select(shapeId);
      focusAnnotationShape(editor, shapeId, 220);
    },
    [editor],
  );

  const startAnnotationEdit = useCallback(
    (shapeId: TLShapeId) => {
      startStudioEdit(shapeId, "object");
    },
    [startStudioEdit],
  );

  const annotationEditModeRef = useRef(annotationEditMode);
  annotationEditModeRef.current = annotationEditMode;

  const closeAnnotationEdit = useCallback(
    (closingShapeId: TLShapeId, options?: { restoreView?: boolean }) => {
      const current = annotationEditModeRef.current;
      if (current?.shapeId !== closingShapeId) return;
      if (options?.restoreView) {
        editor.zoomToBounds(current.restoreBounds, { animation: { duration: 180 } });
      }
      setAnnotationEditMode((prev) => (prev?.shapeId === closingShapeId ? null : prev));
    },
    [editor],
  );

  const activeAnnotationShapeId = annotationEditMode?.shapeId ?? null;
  const closeActiveAnnotationEdit = useCallback(
    (options?: { restoreView?: boolean }) => {
      if (!activeAnnotationShapeId) return;
      closeAnnotationEdit(activeAnnotationShapeId, options);
    },
    [activeAnnotationShapeId, closeAnnotationEdit],
  );

  const startImageCompress = useCallback(
    (shapeId: TLShapeId) => {
      editor.select(shapeId);
      setCompressShapeId(shapeId);
    },
    [editor],
  );

  const closeImageCompress = useCallback(() => setCompressShapeId(null), []);
  const startImageVectorize = useCallback(
    (shapeId: TLShapeId) => {
      editor.select(shapeId);
      setVectorizeShapeId(shapeId);
    },
    [editor],
  );

  const closeImageVectorize = useCallback(() => setVectorizeShapeId(null), []);

  const pinModeShapeId = useComposerPins((state) => state.pinModeShapeId);
  const startPinMode = useCallback(
    (shapeId: TLShapeId) => {
      // Pins travel with an Agent message, so the composer switches to the Agent.
      const agent = useAgentStore.getState();
      if (agent.chatComposerMode !== "agent") agent.setChatComposerMode("agent", projectId ?? null);
      agent.openPanel();
      useComposerPins.getState().setPinMode(shapeId);
    },
    [projectId],
  );

  const startMockup = useCallback(
    (shapeId: TLShapeId) => {
      void convertImageShapeToMockup({ editor, shapeId, projectId: projectId ?? null });
    },
    [editor, projectId],
  );

  const isEditingImage =
    cropMode ||
    expandMode ||
    annotationEditMode ||
    compressShapeId ||
    vectorizeShapeId ||
    sketchEditing ||
    pinModeShapeId;
  const setMediaEditing = useCanvasMediaPreview()?.setEditing;
  useLayoutEffect(() => {
    setMediaEditing?.(Boolean(isEditingImage));
    return () => setMediaEditing?.(false);
  }, [isEditingImage, setMediaEditing]);

  return (
    <>
      {!cropMode && !expandMode && !annotationEditMode && projectId ? (
        <SketchBoardPanel
          key={projectId}
          projectId={projectId}
          onEditingChange={setSketchEditing}
        />
      ) : null}
      {!isEditingImage && <ShapeInfoButton />}
      {!isEditingImage && (
        <FloatingToolbar
          isDragging={isDragging}
          onStartCrop={startImageCrop}
          onStartExpand={startImageExpand}
          quickEditMode={remixSession.quickEditMode}
          onActivateQuickEdit={remixSession.activateQuickEdit}
          onStartEditText={startEditText}
          onStartAdjust={startAdjust}
          onStartAnnotationEdit={startAnnotationEdit}
          onStartStudioEdit={startStudioEdit}
          onStartPinMode={startPinMode}
          onStartMockup={startMockup}
          onStartCompress={startImageCompress}
          onStartVectorize={startImageVectorize}
          onStartVideoEdit={setVideoEditShapeId}
        />
      )}
      {!isEditingImage && (
        <FloatingActionBar
          key={selectionKey}
          selection={selection}
          screenPosition={screenPosition}
          isDragging={isDragging}
          remixSession={remixSession}
          videoEditShapeId={videoEditShapeId}
          onExitVideoEdit={() => setVideoEditShapeId(null)}
        />
      )}
      {projectId && cropMode ? (
        <ImageCropOverlay
          projectId={projectId}
          shapeId={cropMode.shapeId}
          onClose={closeImageCrop}
        />
      ) : null}
      {projectId && expandMode ? (
        <ImageExpandOverlay
          projectId={projectId}
          shapeId={expandMode.shapeId}
          onClose={closeImageExpand}
        />
      ) : null}
      {projectId && annotationEditMode ? (
        <ImageAnnotationEditOverlay
          key={annotationEditMode.shapeId}
          projectId={projectId}
          shapeId={annotationEditMode.shapeId}
          initialTab={annotationEditMode.initialTab}
          onClose={closeActiveAnnotationEdit}
          onSendToAgent={startPinMode}
        />
      ) : null}
      {!isEditingImage && editTextShapeId ? (
        <ImageEditTextPopover
          key={editTextShapeId}
          shapeId={editTextShapeId}
          onClose={closeEditText}
        />
      ) : null}
      {!isEditingImage && adjustShapeId ? (
        <ImageAdjustPopover key={adjustShapeId} shapeId={adjustShapeId} onClose={closeAdjust} />
      ) : null}
      {pinModeShapeId ? <ImagePinModeBar /> : null}
      {projectId && compressShapeId ? (
        <ImageCompressDialog
          projectId={projectId}
          shapeId={compressShapeId}
          onClose={closeImageCompress}
        />
      ) : null}
      {projectId && vectorizeShapeId ? (
        <ImageVectorizeDialog
          projectId={projectId}
          shapeId={vectorizeShapeId}
          onClose={closeImageVectorize}
        />
      ) : null}
    </>
  );
}
