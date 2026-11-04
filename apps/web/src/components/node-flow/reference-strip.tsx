import {
  closestCenter,
  DndContext,
  type DragEndEvent,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import {
  horizontalListSortingStrategy,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { XIcon } from "@phosphor-icons/react";
import { useTranslation } from "react-i18next";
import { CdnImage } from "@/components/common/cdn-image";
import { Button } from "@/components/ui/button";
import type { NodeFlowReference } from "@/lib/node-flow-references";
import { isComposingKey } from "./ime-keyboard";
import { FlowIcon } from "./reference-icons";
import { nodeFlowWheelGuard } from "./wheel-guard";
import "./reference-strip.css";

export interface NodeFlowReferenceStripProps {
  references: readonly NodeFlowReference[];
  disabled: boolean;
  onAdd: () => void;
  onRemove: (edgeId: string) => void;
  onReorder: (activeEdgeId: string, overEdgeId: string) => void;
}

export function NodeFlowReferenceStrip({
  references,
  disabled,
  onAdd,
  onRemove,
  onReorder,
}: NodeFlowReferenceStripProps) {
  const { t } = useTranslation("nodeFlow");
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const label = (reference: NodeFlowReference) =>
    reference.title || t("p2.referenceLabel", { number: reference.number });
  const find = (id: string | number) => references.find((reference) => reference.edgeId === id);
  const imageCount = references.filter((reference) => reference.type === "image").length;
  const handleDragEnd = ({ active, over }: DragEndEvent) => {
    if (disabled || !over || active.id === over.id) return;
    const source = find(active.id);
    const target = find(over.id);
    if (source?.type === "image" && target?.type === "image")
      onReorder(source.edgeId, target.edgeId);
  };
  const announcePosition = (activeId: string | number, overId: string | number | undefined) => {
    const source = find(activeId);
    const target = overId === undefined ? undefined : find(overId);
    if (disabled || source?.type !== "image" || target?.type !== "image") return;
    return t("p2.referenceMoved", {
      name: label(source),
      position: target.number,
      count: imageCount,
    });
  };

  return (
    <section
      ref={nodeFlowWheelGuard}
      aria-label={t("composer.references")}
      className="nf-reference-strip nodrag nopan nowheel"
      onPointerDown={(event) => event.stopPropagation()}
      onKeyDownCapture={(event) => {
        if (isComposingKey(event.nativeEvent)) event.stopPropagation();
      }}
    >
      <div className="nf-reference-strip-main">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="nf-reference-strip-control nf-reference-strip-first"
          disabled
          title={t("p1.promptActions")}
          aria-label={t("p1.promptActions")}
        >
          <FlowIcon name="composer-first-action" />
        </Button>
        <span aria-hidden className="nf-reference-strip-divider" />
        {references.length > 0 && (
          <div className="nf-reference-strip-window">
            <DndContext
              sensors={sensors}
              collisionDetection={closestCenter}
              onDragEnd={handleDragEnd}
              accessibility={{
                screenReaderInstructions: { draggable: t("p2.reorderInstructions") },
                announcements: {
                  onDragStart: ({ active }) => {
                    const reference = find(active.id);
                    return reference
                      ? t("p2.reorderStarted", { name: label(reference) })
                      : undefined;
                  },
                  onDragOver: ({ active, over }) => announcePosition(active.id, over?.id),
                  onDragEnd: ({ active, over }) => announcePosition(active.id, over?.id),
                  onDragCancel: ({ active }) => {
                    const reference = find(active.id);
                    return reference
                      ? t("p2.reorderCancelled", { name: label(reference) })
                      : undefined;
                  },
                },
              }}
            >
              <SortableContext
                items={references.map((reference) => reference.edgeId)}
                strategy={horizontalListSortingStrategy}
              >
                <div className="nf-reference-strip-thumbnails">
                  {references.map((reference) => (
                    <ReferenceThumbnail
                      key={reference.edgeId}
                      reference={reference}
                      disabled={disabled}
                      onRemove={onRemove}
                    />
                  ))}
                </div>
              </SortableContext>
            </DndContext>
          </div>
        )}
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="nf-reference-strip-control"
          disabled={disabled}
          title={t("composer.references")}
          aria-label={t("composer.references")}
          onMouseDown={(event) => event.preventDefault()}
          onClick={(event) => {
            event.stopPropagation();
            if (!disabled) onAdd();
          }}
        >
          <FlowIcon name="composer-add-reference" />
        </Button>
      </div>
      {imageCount > 0 && (
        <span className="nf-reference-strip-count">
          {t("p2.referenceCount", { count: imageCount })}
        </span>
      )}
    </section>
  );
}

function ReferenceThumbnail({
  reference,
  disabled,
  onRemove,
}: {
  reference: NodeFlowReference;
  disabled: boolean;
  onRemove: (edgeId: string) => void;
}) {
  const { t } = useTranslation("nodeFlow");
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: reference.edgeId, disabled: disabled || reference.type !== "image" });
  const label = reference.title || t("p2.referenceLabel", { number: reference.number });
  return (
    <div
      ref={setNodeRef}
      className="nf-reference-strip-item"
      data-dragging={isDragging || undefined}
      style={{ transform: CSS.Transform.toString(transform), transition }}
    >
      <Button
        ref={setActivatorNodeRef}
        type="button"
        variant="ghost"
        size="icon"
        {...attributes}
        {...listeners}
        className="nf-reference-strip-thumbnail"
        disabled={disabled || reference.type !== "image"}
        aria-label={t("p2.reorderReference", { name: label })}
        title={label}
        onMouseDown={(event) => event.preventDefault()}
        onClick={(event) => event.stopPropagation()}
      >
        {reference.type === "image" && reference.media ? (
          <CdnImage src={reference.media.url} alt="" draggable={false} />
        ) : (
          <FlowIcon name="composer-add-reference" />
        )}
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="nf-reference-strip-remove"
        disabled={disabled}
        aria-label={t("p2.removeReference", { name: label })}
        title={t("p2.removeReference", { name: label })}
        onPointerDown={(event) => event.stopPropagation()}
        onMouseDown={(event) => event.preventDefault()}
        onClick={(event) => {
          event.stopPropagation();
          if (!disabled) onRemove(reference.edgeId);
        }}
      >
        <XIcon aria-hidden />
      </Button>
    </div>
  );
}
