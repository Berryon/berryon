import { useTranslation } from "react-i18next";
import { ReferenceImageRow, type RefImage } from "@/components/canvas/reference-image-row";
import type { NodeFlowReference } from "@/lib/node-flow-references";

export function toReferenceImage(reference: NodeFlowReference): RefImage {
  return {
    id: reference.edgeId,
    src: reference.type === "image" ? (reference.media?.url ?? "") : "",
    name: reference.title,
    mediaType: reference.type === "video" || reference.type === "audio" ? reference.type : "image",
    locked: false,
  };
}

export interface NodeFlowReferenceStripProps {
  references: readonly NodeFlowReference[];
  disabled: boolean;
  maxRefs?: number;
  onAdd: () => void;
  onUpload?: () => void;
  onRemove: (edgeId: string) => void;
  onReorder: (activeEdgeId: string, overEdgeId: string) => void;
}

export function NodeFlowReferenceStrip({
  references,
  disabled,
  maxRefs,
  onAdd,
  onUpload,
  onRemove,
  onReorder,
}: NodeFlowReferenceStripProps) {
  const { t } = useTranslation("nodeFlow");
  const media = references.filter((reference) => reference.type !== "text");
  const images = media.filter((reference) => reference.type === "image");
  const find = (id: string | number | undefined) =>
    media.find((reference) => reference.edgeId === id);
  const label = (reference: NodeFlowReference) =>
    reference.title || t("p2.referenceLabel", { number: reference.number });
  const announcePosition = (activeId: string | number, overId: string | number | undefined) => {
    const source = find(activeId);
    const target = find(overId);
    if (disabled || source?.type !== "image" || target?.type !== "image") return;
    return t("p2.referenceMoved", {
      name: label(source),
      position: target.number,
      count: images.length,
    });
  };
  return (
    <ReferenceImageRow
      empty
      refs={media.map(toReferenceImage)}
      disabled={disabled}
      maxRefs={maxRefs}
      hideAddWhenFull
      onUpload={onUpload}
      onPickFromCanvas={onAdd}
      onRemove={onRemove}
      onReorder={(activeId, overId) => {
        if (find(activeId)?.type === "image" && find(overId)?.type === "image")
          onReorder(activeId, overId);
      }}
      itemLabel={({ id }) => {
        const reference = find(id);
        const name = reference ? label(reference) : "";
        return {
          title: name,
          reorder: t("p2.reorderReference", { name }),
          remove: t("p2.removeReference", { name }),
        };
      }}
      accessibility={{
        screenReaderInstructions: { draggable: t("p2.reorderInstructions") },
        announcements: {
          onDragStart: ({ active }) => {
            const reference = find(active.id);
            return reference ? t("p2.reorderStarted", { name: label(reference) }) : undefined;
          },
          onDragOver: ({ active, over }) => announcePosition(active.id, over?.id),
          onDragEnd: ({ active, over }) => announcePosition(active.id, over?.id),
          onDragCancel: ({ active }) => {
            const reference = find(active.id);
            return reference ? t("p2.reorderCancelled", { name: label(reference) }) : undefined;
          },
        },
      }}
    />
  );
}
