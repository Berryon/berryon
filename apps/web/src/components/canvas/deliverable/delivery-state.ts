import type { TFunction } from "i18next";
import type { Delivery, DeliverySlot, RedoQuote, SlotRedo } from "./ledger-adapter";

export function deliveryStateKey(state: DeliverySlot["state"]) {
  return `delivery.states.${state}` as const;
}

export function deliveryProgressText(
  pack: Delivery,
  languages: readonly string[],
  t: TFunction<"canvas">,
) {
  return [
    t("delivery.progress", {
      ready: pack.slots.filter(acceptedSlot).length,
      total: pack.slots.length,
    }),
    ...pack.slots.map(
      (slot) => `- ${slotLabel(pack, slot, languages)}: ${t(deliveryStateKey(slot.state))}`,
    ),
  ].join("\n");
}

// A redo can still be running while every slot retains an accepted artifact.
export function hasPendingDeliveryWork({ slots }: Delivery) {
  return (
    slots.some((slot) => slot.state === "running") ||
    (!slots.some((slot) => slot.state === "paused") &&
      slots.some((slot) => slot.state === "pending"))
  );
}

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
    delivery.slots.some((other) => other.state === "running") ||
    !Number.isSafeInteger(slot.microUsd) ||
    slot.microUsd < 0 ||
    !["ready", "failed", "paused"].includes(slot.state)
  )
    return null;
  return {
    projectId: delivery.projectId,
    deliverableId: delivery.deliverableId,
    slotKey: slot.slotKey,
    expectedAttempt: slot.attempt,
    listedMicroUsd: slot.microUsd,
  };
}

export function isCurrentQuote(delivery: Delivery, quote: SlotRedo) {
  const slot = delivery.slots.find((s) => s.slotKey === quote.slotKey);
  const current = slot && quoteSlotRedo(delivery, slot);
  return (
    current?.expectedAttempt === quote.expectedAttempt &&
    current.listedMicroUsd === quote.listedMicroUsd &&
    current.projectId === quote.projectId &&
    current.deliverableId === quote.deliverableId
  );
}

export function canConfirmRedo(delivery: Delivery, quote: RedoQuote, now: number) {
  return (
    isCurrentQuote(delivery, quote) &&
    Boolean(quote.quoteToken) &&
    Number.isSafeInteger(quote.microUsd) &&
    quote.microUsd >= 0 &&
    Date.parse(quote.expiresAt) > now
  );
}
