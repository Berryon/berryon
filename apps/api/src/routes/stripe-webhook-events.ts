import { eq } from "drizzle-orm";
import type Stripe from "stripe";
import { db } from "../db";
import { stripeWebhookEvents } from "../db/schema";

export type StripeWebhookEventReservation = "reserved" | "already_processed" | "already_processing";

function getEventObjectId(event: Stripe.Event) {
  const object = event.data.object as { id?: unknown };
  return typeof object.id === "string" ? object.id : null;
}

export async function reserveStripeWebhookEvent(
  event: Stripe.Event,
): Promise<StripeWebhookEventReservation> {
  const now = new Date();
  const staleProcessingBefore = new Date(now.getTime() - 5 * 60 * 1000);
  const [inserted] = await db
    .insert(stripeWebhookEvents)
    .values({
      stripeEventId: event.id,
      type: event.type,
      objectId: getEventObjectId(event),
      processingStatus: "processing",
      updatedAt: now,
    })
    .onConflictDoNothing({ target: stripeWebhookEvents.stripeEventId })
    .returning({ stripeEventId: stripeWebhookEvents.stripeEventId });

  if (inserted) return "reserved";

  const [existingEvent] = await db
    .select({
      processingStatus: stripeWebhookEvents.processingStatus,
      updatedAt: stripeWebhookEvents.updatedAt,
    })
    .from(stripeWebhookEvents)
    .where(eq(stripeWebhookEvents.stripeEventId, event.id));

  if (existingEvent?.processingStatus === "processed") return "already_processed";
  if (existingEvent?.updatedAt && existingEvent.updatedAt > staleProcessingBefore) {
    return "already_processing";
  }

  await db
    .update(stripeWebhookEvents)
    .set({
      type: event.type,
      objectId: getEventObjectId(event),
      processingStatus: "processing",
      errorMessage: null,
      updatedAt: now,
    })
    .where(eq(stripeWebhookEvents.stripeEventId, event.id));

  return "reserved";
}

export async function markStripeWebhookEventProcessed(stripeEventId: string) {
  await db
    .update(stripeWebhookEvents)
    .set({
      processingStatus: "processed",
      errorMessage: null,
      processedAt: new Date(),
      updatedAt: new Date(),
    })
    .where(eq(stripeWebhookEvents.stripeEventId, stripeEventId));
}

export async function markStripeWebhookEventFailed(stripeEventId: string, error: unknown) {
  const errorMessage = error instanceof Error ? error.message : String(error);
  await db
    .update(stripeWebhookEvents)
    .set({
      processingStatus: "failed",
      errorMessage,
      updatedAt: new Date(),
    })
    .where(eq(stripeWebhookEvents.stripeEventId, stripeEventId));
}
