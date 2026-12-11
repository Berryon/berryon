import {
  ArrowCounterClockwiseIcon,
  EraserIcon,
  MapPinIcon,
  PencilSimpleIcon,
  RectangleDashedIcon,
  TrashIcon,
} from "@phosphor-icons/react";
import type { MutableRefObject } from "react";
import { useTranslation } from "react-i18next";
import { cn } from "@/lib/utils";
import { AnnotationEditModelSelect } from "./annotation-edit-model-select";
import { type AnnotationScreenBounds, AREA_HANDLES } from "./annotation-edit-overlay-layout";
import type {
  AnnotationDrag,
  AnnotationKind,
  AnnotationPromptNode,
  ImageAnnotation,
  NormalizedPoint,
  NormalizedRect,
} from "./annotation-edit-types";
import type { AnnotationEditModelId } from "./annotation-edit-utils";
import {
  AnnotationPromptEditor,
  type AnnotationPromptEditorHandle,
} from "./annotation-prompt-editor";
import {
  StudioBottomBar,
  StudioSubmitButton,
  StudioToolRail,
  type StudioViewport,
} from "./studio-shared-ui";

interface StudioAnnotateCanvasLayerProps {
  screenBounds: AnnotationScreenBounds;
  tool: AnnotationKind | "erase";
  annotations: ImageAnnotation[];
  selectedId: string | null;
  draftStroke: NormalizedPoint[];
  draftRect: NormalizedRect | null;
  isSubmitting: boolean;
  onPointerDown: (event: React.PointerEvent<HTMLDivElement>) => void;
  onPointerMove: (event: React.PointerEvent<HTMLDivElement>) => void;
  onPointerUp: (event: React.PointerEvent<HTMLDivElement>) => void;
  onPointerCancel: () => void;
  onEraseStrokePath: (annotation: ImageAnnotation, pathIndex: number) => void;
  onBeginAnnotationDrag: (
    event: React.PointerEvent,
    annotation: ImageAnnotation,
    mode: AnnotationDrag["mode"],
  ) => void;
}

export function StudioAnnotateCanvasLayer({
  screenBounds,
  tool,
  annotations,
  selectedId,
  draftStroke,
  draftRect,
  isSubmitting,
  onPointerDown,
  onPointerMove,
  onPointerUp,
  onPointerCancel,
  onEraseStrokePath,
  onBeginAnnotationDrag,
}: StudioAnnotateCanvasLayerProps) {
  const { t } = useTranslation("canvas");

  return (
    <div
      className="pointer-events-auto absolute touch-none overflow-hidden rounded-xl border border-border/80 shadow-[0_24px_70px_rgba(0,0,0,0.45)]"
      style={{
        left: screenBounds.x,
        top: screenBounds.y,
        width: screenBounds.w,
        height: screenBounds.h,
      }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerCancel}
    >
      <svg
        className="pointer-events-none absolute inset-0 h-full w-full overflow-visible"
        viewBox="0 0 1000 1000"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        {annotations
          .filter((item) => item.kind === "stroke")
          .map((annotation) =>
            annotation.paths.map((path, index) => (
              <polyline
                // biome-ignore lint/suspicious/noArrayIndexKey: Stateless SVG paths have no component state to preserve.
                key={`${annotation.id}-${index}`}
                points={path.map((p) => `${p.x * 1000},${p.y * 1000}`).join(" ")}
                fill="none"
                stroke={annotation.color}
                strokeWidth={4}
                vectorEffect="non-scaling-stroke"
                strokeLinecap="round"
                strokeLinejoin="round"
                style={{
                  pointerEvents: tool === "erase" ? "stroke" : "none",
                  cursor: "crosshair",
                }}
                onPointerDown={(event) => {
                  event.preventDefault();
                  event.stopPropagation();
                  if (isSubmitting) return;
                  onEraseStrokePath(annotation, index);
                }}
              />
            )),
          )}
        <polyline
          points={draftStroke.map((p) => `${p.x * 1000},${p.y * 1000}`).join(" ")}
          fill="none"
          stroke={annotations.find((item) => item.id === selectedId)?.color ?? "#8b5cf6"}
          strokeWidth={4}
          vectorEffect="non-scaling-stroke"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>

      {annotations.map((annotation) => {
        if (annotation.kind === "stroke") return null;
        const selected = annotation.id === selectedId;
        if (annotation.kind === "point") {
          return (
            <button
              key={annotation.id}
              type="button"
              className="absolute z-20 h-7 w-7 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-background shadow-[0_4px_14px_rgba(0,0,0,0.5)] transition-transform hover:scale-110"
              style={{
                pointerEvents: tool === "stroke" ? "none" : "auto",
                left: `${annotation.point.x * 100}%`,
                top: `${annotation.point.y * 100}%`,
                backgroundColor: annotation.color,
                outline: selected ? `3px solid ${annotation.color}` : "none",
                outlineOffset: 3,
              }}
              title={annotation.label}
              onPointerDown={(event) => onBeginAnnotationDrag(event, annotation, "move")}
            >
              <span className="sr-only">{annotation.label}</span>
            </button>
          );
        }
        return (
          <div
            key={annotation.id}
            className="absolute z-10 cursor-move border-2"
            style={{
              pointerEvents: tool === "stroke" ? "none" : "auto",
              left: `${annotation.rect.x * 100}%`,
              top: `${annotation.rect.y * 100}%`,
              width: `${annotation.rect.w * 100}%`,
              height: `${annotation.rect.h * 100}%`,
              borderColor: annotation.color,
              backgroundColor: `${annotation.color}18`,
              boxShadow: selected ? `0 0 0 2px ${annotation.color}55` : "none",
            }}
            onPointerDown={(event) => onBeginAnnotationDrag(event, annotation, "move")}
          >
            <span
              className="pointer-events-none absolute -top-6 left-0 whitespace-nowrap rounded-[5px] bg-background/95 px-1.5 py-0.5 text-[11px] font-semibold shadow-xs"
              style={{ color: annotation.color }}
            >
              {annotation.label}
            </span>
            {selected
              ? AREA_HANDLES.map((handle) => (
                  <button
                    key={handle.corner}
                    type="button"
                    aria-label={t("annotationEdit.resizeHandle", { label: annotation.label })}
                    className={`absolute h-3 w-3 rounded-full border border-background shadow-xs ${handle.className}`}
                    style={{ backgroundColor: annotation.color, cursor: handle.cursor }}
                    onPointerDown={(event) =>
                      onBeginAnnotationDrag(event, annotation, handle.corner)
                    }
                  />
                ))
              : null}
          </div>
        );
      })}

      {draftRect ? (
        <div
          className="pointer-events-none absolute border-2 border-dashed border-primary bg-primary/8"
          style={{
            left: `${draftRect.x * 100}%`,
            top: `${draftRect.y * 100}%`,
            width: `${draftRect.w * 100}%`,
            height: `${draftRect.h * 100}%`,
          }}
        />
      ) : null}
    </div>
  );
}

interface StudioAnnotateToolRailProps {
  viewport: StudioViewport;
  screenBounds: AnnotationScreenBounds;
  tool: AnnotationKind | "erase";
  onSelectTool: (tool: AnnotationKind | "erase") => void;
  canUndo: boolean;
  canDelete: boolean;
  isSubmitting: boolean;
  onUndo: () => void;
  onDelete: () => void;
}

export function StudioAnnotateToolRail({
  viewport,
  screenBounds,
  tool,
  onSelectTool,
  canUndo,
  canDelete,
  isSubmitting,
  onUndo,
  onDelete,
}: StudioAnnotateToolRailProps) {
  const { t } = useTranslation("canvas");
  return (
    <StudioToolRail
      viewport={viewport}
      screenBounds={screenBounds}
      offset={62}
      className="gap-1 p-1.5"
    >
      {(
        [
          { id: "stroke", icon: PencilSimpleIcon, title: t("annotationEdit.drawTool") },
          { id: "erase", icon: EraserIcon, title: t("annotationEdit.eraseTool") },
          { id: "area", icon: RectangleDashedIcon, title: t("annotationEdit.areaTool") },
          { id: "point", icon: MapPinIcon, title: t("annotationEdit.pointTool") },
        ] as const
      ).map(({ id, icon: Icon, title }) => (
        <button
          key={id}
          type="button"
          aria-pressed={tool === id}
          title={title}
          onClick={() => onSelectTool(id)}
          className={cn(
            "flex h-8 w-8 items-center justify-center rounded-lg transition-colors",
            tool === id
              ? "bg-primary text-primary-foreground"
              : "text-muted-foreground hover:bg-accent hover:text-foreground",
          )}
        >
          <Icon className="h-4 w-4" />
        </button>
      ))}
      <div className="my-0.5 h-px w-6 bg-border" />
      <button
        type="button"
        disabled={!canUndo || isSubmitting}
        title={t("annotationEdit.undo")}
        onClick={onUndo}
        className="flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-accent hover:text-foreground disabled:opacity-35"
      >
        <ArrowCounterClockwiseIcon className="h-4 w-4" />
      </button>
      <button
        type="button"
        disabled={!canDelete || isSubmitting}
        title={t("annotationEdit.delete")}
        onClick={onDelete}
        className="flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-accent hover:text-foreground disabled:opacity-35"
      >
        <TrashIcon className="h-4 w-4" />
      </button>
    </StudioToolRail>
  );
}

interface StudioAnnotateBottomBarProps {
  viewport: StudioViewport;
  promptEditorRef: MutableRefObject<AnnotationPromptEditorHandle | null>;
  initialContent?: AnnotationPromptNode;
  annotationCount: number;
  modelId: AnnotationEditModelId;
  onModelChange: (modelId: AnnotationEditModelId) => void;
  onPromptChange: (doc: AnnotationPromptNode, text: string) => void;
  onSelectAnnotation: (id: string) => void;
  canSubmit: boolean;
  isSubmitting: boolean;
  showCost: boolean;
  costText: string;
  onSubmit: () => void;
}

export function StudioAnnotateBottomBar({
  viewport,
  promptEditorRef,
  initialContent,
  annotationCount,
  modelId,
  onModelChange,
  onPromptChange,
  onSelectAnnotation,
  canSubmit,
  isSubmitting,
  showCost,
  costText,
  onSubmit,
}: StudioAnnotateBottomBarProps) {
  const { t } = useTranslation("canvas");
  return (
    <StudioBottomBar viewport={viewport}>
      <div className="rounded-[10px] bg-muted/60 px-3.5 py-2.5 shadow-[inset_0_0_0_1px_hsl(var(--border)/0.7)]">
        <AnnotationPromptEditor
          ref={promptEditorRef}
          initialContent={initialContent}
          placeholder={t("annotationEdit.placeholder")}
          onChange={onPromptChange}
          onSelectAnnotation={onSelectAnnotation}
          onSubmit={onSubmit}
        />
      </div>
      <div className="mt-2 flex items-center justify-between gap-3 pl-1 pr-1">
        <span className="truncate text-xs text-muted-foreground">
          {annotationCount > 0
            ? t("annotationEdit.annotationCount", { count: annotationCount })
            : t("annotationEdit.emptyHint")}
        </span>
        <div className="flex shrink-0 items-center gap-2">
          <AnnotationEditModelSelect
            value={modelId}
            disabled={isSubmitting}
            onChange={onModelChange}
          />
          <StudioSubmitButton
            disabled={!canSubmit}
            isSubmitting={isSubmitting}
            showCost={showCost}
            costText={costText}
            label={t("annotationEdit.submit")}
            pendingLabel={t("annotationEdit.submitting")}
            onClick={onSubmit}
          />
        </div>
      </div>
    </StudioBottomBar>
  );
}
