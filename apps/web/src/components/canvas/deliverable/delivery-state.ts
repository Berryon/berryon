import type { Delivery, DeliverySlot, RedoQuote, SlotRedo } from "./ledger-adapter";

export function acceptedSlot(slot: DeliverySlot) {
  return Boolean(slot.artifact?.assetId && slot.artifact.url);
}

export function completeManifest({ slots, manifest, complete }: Delivery) {
  return (
    complete &&
    slots.length > 0 &&
    manifest.length === slots.length &&
    new Set(slots.map((slot) => slot.slotKey)).size === slots.length &&
    slots.every((slot, index) => {
      const asset = manifest[index];
      return (
        acceptedSlot(slot) &&
        !!asset.url &&
        asset.assetId === slot.artifact?.assetId &&
        asset.filename.slice(0, asset.filename.lastIndexOf(".")) === slot.slotKey.replace(".", "-")
      );
    })
  );
}

export function slotLabel(pack: Delivery, slot: DeliverySlot, languages: readonly string[]) {
  const locale = languages.find((lang) => lang === "en" || lang === "zh-CN") ?? "en";
  const label = slot.name[locale];
  const [role, index] = slot.slotKey.split(".");
  return pack.slots.some((s) => s.slotKey !== slot.slotKey && s.slotKey.startsWith(`${role}.`))
    ? `${label} ${index}`
    : label;
}

export function quoteSlotRedo(delivery: Delivery, slot: DeliverySlot): SlotRedo | null {
  if (
    !Number.isSafeInteger(slot.credits) ||
    slot.credits < 0 ||
    !["ready", "failed", "paused"].includes(slot.state)
  )
    return null;
  return {
    projectId: delivery.projectId,
    deliverableId: delivery.deliverableId,
    slotKey: slot.slotKey,
    expectedAttempt: slot.attempt,
    listedCredits: slot.credits,
  };
}

export function isCurrentQuote(delivery: Delivery, quote: SlotRedo) {
  const slot = delivery.slots.find((s) => s.slotKey === quote.slotKey);
  const current = slot && quoteSlotRedo(delivery, slot);
  return (
    current?.expectedAttempt === quote.expectedAttempt &&
    current.listedCredits === quote.listedCredits &&
    current.projectId === quote.projectId &&
    current.deliverableId === quote.deliverableId
  );
}

export function canConfirmRedo(delivery: Delivery, quote: RedoQuote, now: number) {
  return (
    isCurrentQuote(delivery, quote) &&
    Boolean(quote.quoteToken) &&
    Number.isSafeInteger(quote.credits) &&
    quote.credits >= 0 &&
    Date.parse(quote.expiresAt) > now
  );
}
