import { type MutableRefObject, useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { type TLImageShape, type TLShapeId, useEditor } from "tldraw";
import { env } from "@/env";
import { useCostLabel } from "@/lib/billing-display";
import { requestCanvasSave } from "@/lib/canvas-events";
import { sanitizeSerializableMeta } from "@/lib/generation-binding";
import { readAnnotationDraft } from "./annotation-edit-draft";
import { type AnnotationScreenBounds, getEditingViewport } from "./annotation-edit-overlay-layout";
import type {
  AnnotationKind,
  AnnotationPromptNode,
  ImageAnnotation,
} from "./annotation-edit-types";
import {
  type AnnotationEditModelId,
  DEFAULT_ANNOTATION_EDIT_MODEL_ID,
  getAnnotationEditMicroUsd,
  hasAnnotationEditInstructions,
} from "./annotation-edit-utils";
import type { AnnotationPromptEditorHandle } from "./annotation-prompt-editor";
import {
  StudioAnnotateBottomBar,
  StudioAnnotateCanvasLayer,
  StudioAnnotateToolRail,
} from "./studio-annotate-canvas-layer";
import { useStudioAnnotateInteraction } from "./use-studio-annotate-interaction";
import { useSubmitAnnotationEdit } from "./use-submit-annotation-edit";

export interface StudioAnnotateTabActions {
  undo: () => void;
  deleteSelected: () => void;
}

interface StudioAnnotateTabProps {
  isActive: boolean;
  projectId: string;
  shapeId: TLShapeId;
  sourceShape: TLImageShape;
  originalImageUrl: string;
  naturalWidth: number;
  naturalHeight: number;
  screenBounds: AnnotationScreenBounds;
  actionsRef: MutableRefObject<StudioAnnotateTabActions | null>;
  onClose: (options?: { restoreView?: boolean }) => void;
}

const EMPTY_DOC: AnnotationPromptNode = { type: "doc", content: [{ type: "paragraph" }] };

export function StudioAnnotateTab({
  isActive,
  projectId,
  shapeId,
  sourceShape,
  originalImageUrl,
  naturalWidth,
  naturalHeight,
  screenBounds,
  actionsRef,
  onClose,
}: StudioAnnotateTabProps) {
  const editor = useEditor();
  const { t } = useTranslation("canvas");
  const costLabel = useCostLabel();
  const [initialDraft] = useState(() =>
    readAnnotationDraft(editor.getShape(shapeId)?.meta.annotationDraft),
  );
  const [tool, setTool] = useState<AnnotationKind | "erase">("stroke");
  const [annotations, setAnnotations] = useState<ImageAnnotation[]>(
    initialDraft?.annotations ?? [],
  );
  const [selectedId, setSelectedId] = useState<string | null>(
    initialDraft?.annotations.at(-1)?.id ?? null,
  );
  const [promptDoc, setPromptDoc] = useState<AnnotationPromptNode>(
    initialDraft?.promptDoc ?? EMPTY_DOC,
  );
  const [promptText, setPromptText] = useState("");
  const [modelId, setModelId] = useState<AnnotationEditModelId>(
    initialDraft?.modelId ?? DEFAULT_ANNOTATION_EDIT_MODEL_ID,
  );

  const promptEditorRef = useRef<AnnotationPromptEditorHandle>(null);
  const { submitAnnotationEdit, isSubmitting } = useSubmitAnnotationEdit(editor);
  const microUsd = getAnnotationEditMicroUsd(modelId, naturalWidth, naturalHeight);

  const interaction = useStudioAnnotateInteraction({
    isActive,
    isSubmitting,
    tool,
    screenBounds,
    annotations,
    setAnnotations,
    selectedId,
    setSelectedId,
    promptEditorRef,
  });

  useEffect(() => {
    const current = editor.getShape(shapeId);
    if (!current) return;
    editor.updateShape({
      id: current.id,
      type: current.type,
      meta: sanitizeSerializableMeta({
        ...current.meta,
        annotationDraft: { annotations, promptDoc, modelId },
      }),
    });
    requestCanvasSave();
  }, [editor, shapeId, annotations, promptDoc, modelId]);

  const removeAnnotation = useCallback((annotation: ImageAnnotation | undefined) => {
    if (!annotation) return;
    promptEditorRef.current?.removeAnnotation(annotation.id);
    setAnnotations((items) => items.filter((item) => item.id !== annotation.id));
    setSelectedId(null);
  }, []);

  const undoAnnotation = useCallback(() => {
    const last = annotations.at(-1);
    if (!last || isSubmitting) return;
    if (last.kind === "stroke" && last.paths.length > 1) {
      setAnnotations((items) =>
        items.map((item) =>
          item.id === last.id ? { ...last, paths: last.paths.slice(0, -1) } : item,
        ),
      );
    } else {
      removeAnnotation(last);
    }
  }, [annotations, isSubmitting, removeAnnotation]);

  const deleteSelectedAnnotation = useCallback(() => {
    if (!selectedId || isSubmitting) return;
    promptEditorRef.current?.removeAnnotation(selectedId);
    setAnnotations((items) => items.filter((item) => item.id !== selectedId));
    setSelectedId(null);
  }, [isSubmitting, selectedId]);

  useEffect(() => {
    actionsRef.current = { undo: undoAnnotation, deleteSelected: deleteSelectedAnnotation };
    return () => {
      actionsRef.current = null;
    };
  }, [actionsRef, deleteSelectedAnnotation, undoAnnotation]);

  const handleEraseStrokePath = (annotation: ImageAnnotation, pathIndex: number) => {
    if (annotation.kind !== "stroke") return;
    if (annotation.paths.length === 1) {
      removeAnnotation(annotation);
      return;
    }
    setAnnotations((items) =>
      items.map((item) =>
        item.id === annotation.id
          ? { ...annotation, paths: annotation.paths.filter((_, i) => i !== pathIndex) }
          : item,
      ),
    );
  };

  const handleSubmit = async () => {
    if (!hasAnnotationEditInstructions(promptDoc, annotations) || isSubmitting) return;
    try {
      const submitted = await submitAnnotationEdit({
        projectId,
        modelId,
        sourceShape,
        originalImageUrl,
        annotations,
        promptDoc,
      });
      if (submitted) onClose({ restoreView: false });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t("annotationEdit.failed"));
    }
  };

  const selectedAnnotation = annotations.find((item) => item.id === selectedId);
  const lastAnnotation = annotations.at(-1);
  const canSubmit = hasAnnotationEditInstructions(promptDoc, annotations) && !isSubmitting;
  const viewport = getEditingViewport(editor);
  const showCost = !env.VITE_SELF_HOST_MODE;

  return (
    <>
      <StudioAnnotateCanvasLayer
        screenBounds={screenBounds}
        tool={tool}
        annotations={annotations}
        selectedId={selectedId}
        draftStroke={interaction.draftStroke}
        draftRect={interaction.draftRect}
        isSubmitting={isSubmitting}
        onPointerDown={interaction.handlePointerDown}
        onPointerMove={interaction.handlePointerMove}
        onPointerUp={interaction.handlePointerUp}
        onPointerCancel={interaction.handlePointerCancel}
        onEraseStrokePath={handleEraseStrokePath}
        onBeginAnnotationDrag={interaction.beginAnnotationDrag}
      />

      <StudioAnnotateToolRail
        viewport={viewport}
        screenBounds={screenBounds}
        tool={tool}
        onSelectTool={setTool}
        canUndo={Boolean(lastAnnotation)}
        canDelete={Boolean(selectedAnnotation)}
        isSubmitting={isSubmitting}
        onUndo={undoAnnotation}
        onDelete={() => removeAnnotation(selectedAnnotation)}
      />

      <StudioAnnotateBottomBar
        viewport={viewport}
        promptEditorRef={promptEditorRef}
        initialContent={initialDraft?.promptDoc}
        annotationCount={annotations.length}
        modelId={modelId}
        onModelChange={setModelId}
        onPromptChange={(doc, text) => {
          setPromptDoc(doc);
          setPromptText(text);
        }}
        onSelectAnnotation={setSelectedId}
        canSubmit={canSubmit && Boolean(promptText.trim())}
        isSubmitting={isSubmitting}
        showCost={showCost}
        costText={costLabel(microUsd)}
        onSubmit={() => void handleSubmit()}
      />
    </>
  );
}
