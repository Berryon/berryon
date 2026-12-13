import {
  CheckIcon,
  CursorClickIcon,
  PaintBrushIcon,
  PencilSimpleIcon,
  TextAaIcon,
} from "@phosphor-icons/react";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { type TLImageShape, type TLShapeId, useEditor } from "tldraw";
import { isComposingKey } from "@/lib/ime-keyboard";
import { hasOpenRadixOverlay } from "@/lib/overlay-keyboard";
import { cn } from "@/lib/utils";
import {
  type AnnotationScreenBounds,
  getAnnotationScreenBounds,
  getEditingViewport,
} from "./annotation-edit-overlay-layout";
import { StudioAnnotateTab, type StudioAnnotateTabActions } from "./studio-annotate-tab";
import { StudioMaskTab } from "./studio-mask-tab";
import {
  getStudioMaskCapability,
  resolveShapeNaturalDimensions,
  type StudioTab,
} from "./studio-mask-utils";
import { StudioObjectTab } from "./studio-object-tab";
import { isEditableKeyboardTarget } from "./studio-shared-ui";
import { StudioTextTab } from "./studio-text-tab";
import { useResponsiveAnnotationFocus } from "./use-responsive-annotation-focus";

export type { StudioTab } from "./studio-mask-utils";

export interface ImageAnnotationEditOverlayProps {
  projectId: string;
  shapeId: TLShapeId;
  initialTab?: StudioTab;
  onClose: (options?: { restoreView?: boolean }) => void;
  onSendToAgent?: (shapeId: TLShapeId) => void;
}

const STUDIO_TABS: Array<{ id: StudioTab; icon: typeof CursorClickIcon }> = [
  { id: "object", icon: CursorClickIcon },
  { id: "mask", icon: PaintBrushIcon },
  { id: "annotate", icon: PencilSimpleIcon },
  { id: "text", icon: TextAaIcon },
];

export function ImageAnnotationEditOverlay({
  projectId,
  shapeId,
  initialTab = "object",
  onClose,
  onSendToAgent,
}: ImageAnnotationEditOverlayProps) {
  const editor = useEditor();
  const { t } = useTranslation("canvas");
  const [activeTab, setActiveTab] = useState<StudioTab>(initialTab);
  const [screenBounds, setScreenBounds] = useState<AnnotationScreenBounds | null>(() =>
    getAnnotationScreenBounds(editor, shapeId),
  );
  const activeTabRef = useRef<StudioTab>(activeTab);
  activeTabRef.current = activeTab;
  const maskUndoRef = useRef<(() => void) | null>(null);
  const annotateActionsRef = useRef<StudioAnnotateTabActions | null>(null);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    const refreshBounds = () => {
      const next = getAnnotationScreenBounds(editor, shapeId);
      setScreenBounds(next);
      if (!next || !editor.getShape(shapeId)) onClose();
    };
    refreshBounds();
    const dispose = editor.store.listen(refreshBounds);
    window.addEventListener("resize", refreshBounds);
    return () => {
      dispose();
      window.removeEventListener("resize", refreshBounds);
    };
  }, [editor, onClose, shapeId]);

  useResponsiveAnnotationFocus(editor, shapeId);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || isComposingKey(event)) return;
      const target = event.target as HTMLElement | null;
      const activeElement = typeof document !== "undefined" ? document.activeElement : null;
      if (
        target?.closest("[data-radix-popper-content-wrapper]") ||
        (activeElement instanceof Element &&
          Boolean(activeElement.closest("[data-radix-popper-content-wrapper]"))) ||
        hasOpenRadixOverlay()
      ) {
        return;
      }
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        onClose({ restoreView: true });
        return;
      }
      if (isEditableKeyboardTarget(target)) return;

      const lower = event.key.toLowerCase();
      if (event.key === "Backspace" || event.key === "Delete") {
        event.preventDefault();
        event.stopPropagation();
        if (activeTabRef.current === "annotate") {
          annotateActionsRef.current?.deleteSelected();
        }
        return;
      }

      if ((event.metaKey || event.ctrlKey) && (lower === "z" || lower === "y")) {
        event.preventDefault();
        event.stopPropagation();
        if (lower === "z" && !event.shiftKey) {
          if (activeTabRef.current === "mask") {
            maskUndoRef.current?.();
          } else if (activeTabRef.current === "annotate") {
            annotateActionsRef.current?.undo();
          }
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown, { capture: true });
    return () => window.removeEventListener("keydown", handleKeyDown, { capture: true });
  }, [onClose]);

  const shape = editor.getShape(shapeId);
  const sourceShape = shape?.type === "image" ? (shape as TLImageShape) : null;
  const asset = sourceShape?.props.assetId ? editor.getAsset(sourceShape.props.assetId) : null;
  const originalImageUrl = asset?.type === "image" ? asset.props.src : null;
  const { width: naturalWidth, height: naturalHeight } = resolveShapeNaturalDimensions(
    editor,
    sourceShape,
  );
  const capability = getStudioMaskCapability(naturalWidth, naturalHeight);

  if (!screenBounds || !sourceShape || !originalImageUrl) return null;

  const viewport = getEditingViewport(editor);
  const crop = sourceShape.props.crop;

  return (
    <div
      data-studio-focus-overlay
      style={{ overscrollBehavior: "contain" }}
      onPointerDown={(event) => event.stopPropagation()}
      className="pointer-events-none fixed inset-0 z-250 overflow-hidden"
      onWheel={(event) => {
        if (Math.abs(event.deltaX) > 0) event.preventDefault();
      }}
    >
      {/* Calm focus backdrop around the target image */}
      <div
        className="pointer-events-auto absolute inset-x-0 top-0 bg-background/80 backdrop-blur-[2px]"
        style={{ height: Math.max(0, screenBounds.y) }}
      />
      <div
        className="pointer-events-auto absolute inset-x-0 bottom-0 bg-background/80 backdrop-blur-[2px]"
        style={{ top: screenBounds.y + screenBounds.h }}
      />
      <div
        className="pointer-events-auto absolute left-0 bg-background/80 backdrop-blur-[2px]"
        style={{
          top: screenBounds.y,
          width: Math.max(0, screenBounds.x),
          height: screenBounds.h,
        }}
      />
      <div
        className="pointer-events-auto absolute right-0 bg-background/80 backdrop-blur-[2px]"
        style={{
          top: screenBounds.y,
          left: screenBounds.x + screenBounds.w,
          height: screenBounds.h,
        }}
      />

      {/* Unified top pill switcher */}
      <div
        role="tablist"
        aria-label={t("studio.title")}
        className="pointer-events-auto absolute flex max-w-[calc(100vw-16px)] -translate-x-1/2 items-center gap-1 overflow-x-auto rounded-full border border-border/80 bg-popover/95 p-1.5 shadow-[0_16px_40px_rgba(0,0,0,0.38)] backdrop-blur-xl"
        style={{
          top: Math.max(12, screenBounds.y - 56),
          left: viewport.x + viewport.w / 2,
          maxWidth: Math.max(240, viewport.w - 16),
        }}
      >
        {STUDIO_TABS.map(({ id, icon: TabIcon }) => {
          const selected = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={selected}
              data-studio-tab={id}
              onClick={() => setActiveTab(id)}
              className={cn(
                "flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3 text-xs font-medium transition-colors",
                selected
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:bg-accent hover:text-foreground",
              )}
            >
              <TabIcon className="h-3.5 w-3.5" />
              <span>{t(`studio.tabs.${id}`)}</span>
            </button>
          );
        })}

        <div className="mx-1 h-5 w-px shrink-0 bg-border" />

        <button
          type="button"
          title={t("studio.done")}
          aria-label={t("studio.done")}
          onClick={() => onClose({ restoreView: true })}
          className="flex h-8 shrink-0 items-center gap-1 rounded-full px-2.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
        >
          <CheckIcon className="h-4 w-4" />
          <span>{t("studio.done")}</span>
        </button>
      </div>

      {/* Keep tabs mounted (hidden + inert when inactive) so strokes, candidates, and OCR cache survive tab switches */}
      <div
        className={activeTab === "object" ? undefined : "hidden"}
        inert={activeTab === "object" ? undefined : true}
      >
        <StudioObjectTab
          isActive={activeTab === "object"}
          projectId={projectId}
          shapeId={shapeId}
          sourceShape={sourceShape}
          originalImageUrl={originalImageUrl}
          naturalWidth={naturalWidth}
          naturalHeight={naturalHeight}
          crop={crop}
          aspectRatioValid={capability.aspectRatioValid}
          isDownscaledTo2k={capability.isDownscaledTo2k}
          clampedDimensions={capability.clampedDimensions}
          screenBounds={screenBounds}
          onClose={onClose}
          onSendToAgent={onSendToAgent}
        />
      </div>

      <div
        className={activeTab === "mask" ? undefined : "hidden"}
        inert={activeTab === "mask" ? undefined : true}
      >
        <StudioMaskTab
          isActive={activeTab === "mask"}
          projectId={projectId}
          sourceShape={sourceShape}
          originalImageUrl={originalImageUrl}
          naturalWidth={naturalWidth}
          naturalHeight={naturalHeight}
          crop={crop}
          aspectRatioValid={capability.aspectRatioValid}
          isDownscaledTo2k={capability.isDownscaledTo2k}
          clampedDimensions={capability.clampedDimensions}
          screenBounds={screenBounds}
          undoRef={maskUndoRef}
          onClose={onClose}
        />
      </div>

      <div
        className={activeTab === "annotate" ? undefined : "hidden"}
        inert={activeTab === "annotate" ? undefined : true}
      >
        <StudioAnnotateTab
          isActive={activeTab === "annotate"}
          projectId={projectId}
          shapeId={shapeId}
          sourceShape={sourceShape}
          originalImageUrl={originalImageUrl}
          naturalWidth={naturalWidth}
          naturalHeight={naturalHeight}
          screenBounds={screenBounds}
          actionsRef={annotateActionsRef}
          onClose={onClose}
        />
      </div>

      <div
        className={activeTab === "text" ? undefined : "hidden"}
        inert={activeTab === "text" ? undefined : true}
      >
        <StudioTextTab
          isActive={activeTab === "text"}
          projectId={projectId}
          sourceShape={sourceShape}
          originalImageUrl={originalImageUrl}
          naturalWidth={naturalWidth}
          naturalHeight={naturalHeight}
          crop={crop}
          aspectRatioValid={capability.aspectRatioValid}
          isDownscaledTo2k={capability.isDownscaledTo2k}
          clampedDimensions={capability.clampedDimensions}
          screenBounds={screenBounds}
          onClose={onClose}
        />
      </div>
    </div>
  );
}
