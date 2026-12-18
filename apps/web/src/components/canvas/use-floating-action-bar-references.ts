import { useCallback, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import type { SelectionState } from "@/hooks/use-selection-state";
import { useAIStore } from "@/stores/use-ai-store";
import {
  getNextReferenceImageOrder,
  orderReferenceImages,
  reorderReferenceImages,
} from "./reference-image-order";
import type { RefImage } from "./reference-image-row";
import { createUploadingReferenceImage, uploadReferenceImageRefs } from "./reference-image-upload";

interface UseFloatingActionBarReferencesArgs {
  selection: SelectionState;
  projectId: string | null;
  referenceLimit: number;
  selectionLimit?: number;
  referenceOverride?: RefImage[] | null;
  klingLongImage?: boolean;
}

export function useFloatingActionBarReferences({
  selection,
  projectId,
  referenceLimit,
  selectionLimit = 5,
  referenceOverride,
  klingLongImage = false,
}: UseFloatingActionBarReferencesArgs) {
  const { t } = useTranslation("canvas");
  const enterPickRefImageModeForGeneration = useAIStore(
    (state) => state.enterPickRefImageModeForGeneration,
  );
  const [manualRefImages, setManualRefImages] = useState<RefImage[]>([]);
  const [refImageOrderIds, setRefImageOrderIds] = useState<string[]>([]);

  const selectedRefImages = useMemo<RefImage[]>(() => {
    const locked: RefImage[] = [];
    if (selection.type === "single-image") {
      locked.push({ id: selection.shapeId, src: selection.image.src, locked: true });
    } else if (selection.type === "multi-image") {
      for (const img of selection.images.slice(0, selectionLimit)) {
        locked.push({ id: img.id, src: img.src, locked: true });
      }
    }
    return locked;
  }, [selection, selectionLimit]);

  const refImages = useMemo(
    () =>
      referenceOverride
        ? referenceOverride.map((ref) => ({ ...ref }))
        : [...selectedRefImages, ...manualRefImages],
    [manualRefImages, referenceOverride, selectedRefImages],
  );
  const orderedRefImages = useMemo(
    () => orderReferenceImages(refImages, refImageOrderIds),
    [refImages, refImageOrderIds],
  );
  const visibleRefImages = orderedRefImages.slice(0, referenceLimit);

  const handleRemoveRef = useCallback((id: string) => {
    setManualRefImages((prev) => prev.filter((ref) => ref.id !== id));
  }, []);

  const placeRefInOrder = useCallback(
    (id: string, slotIndex?: number) => {
      setRefImageOrderIds(getNextReferenceImageOrder(orderedRefImages, id, slotIndex));
    },
    [orderedRefImages],
  );

  const handleUploadRef = useCallback(
    (slotIndex?: number) => {
      if (!projectId) {
        toast.error(t("errors.projectIdMissing"));
        return;
      }
      const availableSlots = Math.max(0, referenceLimit - orderedRefImages.length);
      if (availableSlots <= 0) {
        toast.info(t("actionBar.videoEdit.referenceLimit", { count: referenceLimit }));
        return;
      }
      const input = document.createElement("input");
      input.type = "file";
      input.accept = klingLongImage ? "image/jpeg,image/png,.jpg,.jpeg,.png" : "image/*";
      input.multiple = slotIndex === undefined;
      input.onchange = (event) => {
        const files = Array.from((event.target as HTMLInputElement).files ?? []);
        const acceptedFiles = files.slice(0, slotIndex === undefined ? availableSlots : 1);
        if (files.length > acceptedFiles.length) {
          toast.info(t("actionBar.videoEdit.referenceLimit", { count: referenceLimit }));
        }
        const newRefs = acceptedFiles.map(createUploadingReferenceImage);
        if (newRefs.length === 0) return;
        setManualRefImages((prev) => [...prev, ...newRefs]);
        if (slotIndex === undefined) {
          setRefImageOrderIds((prev) => [...prev, ...newRefs.map((ref) => ref.id)]);
        } else {
          placeRefInOrder(newRefs[0].id, slotIndex);
        }
        uploadReferenceImageRefs({
          projectId,
          klingLongImage,
          refs: newRefs,
          updateRefs: setManualRefImages,
          onError: (error) =>
            toast.error(error instanceof Error ? error.message : t("errors.uploadFailed")),
        });
      };
      input.click();
    },
    [klingLongImage, orderedRefImages.length, placeRefInOrder, projectId, referenceLimit, t],
  );

  const handlePickFromCanvas = useCallback(
    (slotIndex?: number) => {
      if (orderedRefImages.length >= referenceLimit) {
        toast.info(t("actionBar.videoEdit.referenceLimit", { count: referenceLimit }));
        return;
      }
      enterPickRefImageModeForGeneration((pickedShapeId: string, src: string) => {
        const id = `canvas-${pickedShapeId}`;
        setManualRefImages((prev) => {
          if (prev.some((ref) => ref.id === id)) return prev;
          return [...prev, { id, src, locked: false }];
        });
        placeRefInOrder(id, slotIndex);
      });
    },
    [
      enterPickRefImageModeForGeneration,
      orderedRefImages.length,
      placeRefInOrder,
      referenceLimit,
      t,
    ],
  );

  const handleSwapStartEndFrames = useCallback(() => {
    setRefImageOrderIds((prev) => {
      const orderedIds = orderReferenceImages(refImages, prev).map((ref) => ref.id);
      if (orderedIds.length < 2) return prev;
      return [orderedIds[1], orderedIds[0], ...orderedIds.slice(2)];
    });
  }, [refImages]);

  const handleReorderRefs = useCallback(
    (activeId: string, overId: string) => {
      setRefImageOrderIds(
        reorderReferenceImages(orderedRefImages, activeId, overId).map((ref) => ref.id),
      );
    },
    [orderedRefImages],
  );

  return {
    manualRefImages,
    orderedRefImages,
    visibleRefImages,
    handleRemoveRef,
    handleUploadRef,
    handlePickFromCanvas,
    handleSwapStartEndFrames,
    handleReorderRefs,
  };
}
