import type { RefImage } from "./reference-image-stack";

export function orderReferenceImages(refs: RefImage[], orderIds: string[]): RefImage[] {
  const byId = new Map(refs.map((ref) => [ref.id, ref]));
  const ordered = orderIds.flatMap((id) => {
    const ref = byId.get(id);
    return ref ? [ref] : [];
  });
  const orderedIds = new Set(ordered.map((ref) => ref.id));
  return [...ordered, ...refs.filter((ref) => !orderedIds.has(ref.id))];
}

export function getNextReferenceImageOrder(
  orderedRefs: readonly RefImage[],
  id: string,
  slotIndex?: number,
): string[] {
  const nextOrderIds = orderedRefs.map((ref) => ref.id).filter((refId) => refId !== id);
  if (slotIndex === undefined) nextOrderIds.push(id);
  else nextOrderIds.splice(slotIndex, 0, id);
  return nextOrderIds;
}

export function reorderReferenceImages<T extends { id: string }>(
  refs: readonly T[],
  activeId: string,
  overId: string,
): T[] {
  const activeIndex = refs.findIndex((ref) => ref.id === activeId);
  const overIndex = refs.findIndex((ref) => ref.id === overId);
  if (activeIndex === -1 || overIndex === -1 || activeIndex === overIndex) return [...refs];

  const reordered = [...refs];
  const [activeRef] = reordered.splice(activeIndex, 1);
  if (!activeRef) return [...refs];
  reordered.splice(overIndex, 0, activeRef);
  return reordered;
}
