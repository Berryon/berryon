import { useCallback, useEffect, useLayoutEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { type TLShapeId, useEditor, useValue } from "tldraw";
import { useSelectionState } from "@/hooks/use-selection-state";
import { getImageEditTargetStatus, type ImageEditTarget } from "@/lib/image-edit-target";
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

interface ImageEditMode extends ImageEditTarget {
  tool: "crop" | "expand" | "studio";
  initialTab?: StudioTab;
  restoreBounds: { x: number; y: number; w: number; h: number };
}

interface CropAwareCanvasToolsProps {
  projectId?: string;
}

export function CropAwareCanvasTools({ projectId }: CropAwareCanvasToolsProps) {
  const editor = useEditor();
  const { t } = useTranslation("canvas");
  const [sketchEditing, setSketchEditing] = useState(false);
  const { selection, screenPosition, isDragging } = useSelectionState();
  const selectionKey = getSelectionKey(selection);
  const remixSession = useCanvasRemixSession(selection, selectionKey);
  const [editMode, setEditMode] = useState<ImageEditMode | null>(null);
  const targetStatus = useValue(
    "image edit target",
    () => (editMode ? getImageEditTargetStatus(editor, editMode) : "inactive"),
    [editor, editMode],
  );
  const targetActive = targetStatus === "active";
  useLayoutEffect(() => {
    if (!editMode || targetStatus === "active") return;
    if (targetStatus === "rotated") toast.error(t("imageTools.rotationUnsupported"));
    setEditMode(null);
  }, [editMode, targetStatus, t]);
  const cropMode = targetActive && editMode?.tool === "crop" ? editMode : null;
  const expandMode = targetActive && editMode?.tool === "expand" ? editMode : null;
  const annotationEditMode = targetActive && editMode?.tool === "studio" ? editMode : null;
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

  const startImageEdit = useCallback(
    (shapeId: TLShapeId, tool: ImageEditMode["tool"], initialTab?: StudioTab) => {
      const target = { shapeId, pageId: editor.getCurrentPageId() };
      const status = getImageEditTargetStatus(editor, target);
      if (status === "rotated") toast.error(t("imageTools.rotationUnsupported"));
      if (status !== "active") return;
      const bounds = editor.getShapePageBounds(shapeId);
      if (!bounds) return;
      const viewport = editor.getViewportPageBounds();
      setEditTextShapeId(null);
      setAdjustShapeId(null);
      setEditMode({
        ...target,
        tool,
        initialTab,
        restoreBounds: { x: viewport.x, y: viewport.y, w: viewport.w, h: viewport.h },
      });
      editor.select(shapeId);
      if (tool !== "expand") {
        focusAnnotationShape(editor, shapeId, 220);
        return;
      }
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
    [editor, t],
  );

  const startImageCrop = useCallback(
    (shapeId: TLShapeId) => startImageEdit(shapeId, "crop"),
    [startImageEdit],
  );
  const startImageExpand = useCallback(
    (shapeId: TLShapeId) => startImageEdit(shapeId, "expand"),
    [startImageEdit],
  );
  const startStudioEdit = useCallback(
    (shapeId: TLShapeId, initialTab: StudioTab = "object") =>
      startImageEdit(shapeId, "studio", initialTab),
    [startImageEdit],
  );
  const startAnnotationEdit = useCallback(
    (shapeId: TLShapeId) => startStudioEdit(shapeId, "object"),
    [startStudioEdit],
  );

  const closeImageEdit = useCallback(
    (options?: { restoreView?: boolean }) => {
      if (
        options?.restoreView &&
        editMode &&
        getImageEditTargetStatus(editor, editMode) === "active"
      ) {
        editor.zoomToBounds(editMode.restoreBounds, { animation: { duration: 180 } });
      }
      // A delayed completion cannot dismiss a newer editing session.
      setEditMode((current) => (current === editMode ? null : current));
    },
    [editor, editMode],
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
          onClose={closeImageEdit}
        />
      ) : null}
      {projectId && expandMode ? (
        <ImageExpandOverlay
          projectId={projectId}
          shapeId={expandMode.shapeId}
          onClose={closeImageEdit}
        />
      ) : null}
      {projectId && annotationEditMode ? (
        <ImageAnnotationEditOverlay
          key={annotationEditMode.shapeId}
          projectId={projectId}
          shapeId={annotationEditMode.shapeId}
          initialTab={annotationEditMode.initialTab}
          onClose={closeImageEdit}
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
      {Boolean(cropMode || expandMode || annotationEditMode || pinModeShapeId) && (
        <span hidden data-canvas-shortcuts="off" />
      )}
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
