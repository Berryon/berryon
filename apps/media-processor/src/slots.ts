// Only the real-R2 dev launcher defines a slot for its local Docker process.
declare const LOCAL_REAL_R2_CONTAINER_SLOT: string;
export const MEDIA_PROCESSOR_SLOT_NAME =
  typeof LOCAL_REAL_R2_CONTAINER_SLOT === "undefined"
    ? "media-pool:v1:1"
    : LOCAL_REAL_R2_CONTAINER_SLOT;

export function parseSlotCount(raw: string | undefined): number {
  const parsed = Number.parseInt(raw ?? "", 10);
  if (!Number.isInteger(parsed) || parsed < 1) return 1;
  return Math.min(parsed, 4);
}

export function mediaProcessorSlotNames(slotCountRaw?: string): string[] {
  if (typeof LOCAL_REAL_R2_CONTAINER_SLOT !== "undefined") {
    return [LOCAL_REAL_R2_CONTAINER_SLOT];
  }
  const count = parseSlotCount(slotCountRaw);
  return Array.from({ length: count }, (_, index) => `media-pool:v1:${index + 1}`);
}

export function selectMediaProcessorSlot(routingKey: string, slotCountRaw?: string): string {
  const slots = mediaProcessorSlotNames(slotCountRaw);
  if (slots.length <= 1) return slots[0] ?? MEDIA_PROCESSOR_SLOT_NAME;
  let hash = 2166136261;
  for (let index = 0; index < routingKey.length; index += 1) {
    hash ^= routingKey.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return slots[(hash >>> 0) % slots.length] ?? MEDIA_PROCESSOR_SLOT_NAME;
}
