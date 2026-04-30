import { eq } from "drizzle-orm";
import { Hono } from "hono";
import type Stripe from "stripe";
import { db } from "../db";
import { orders, user } from "../db/schema";
import { addPermanentCredits } from "../lib/credits-service";
import { errors, ok } from "../lib/response";
import { getStripe } from "../lib/stripe";
import { getCheckoutSessionCustomerId } from "../lib/stripe-customer";

type CheckoutProcessResult =
  | { status: "created"; userId: string; credits: number; stripeSessionId: string }
  | { status: "already_processed"; stripeSessionId: string }
  | { status: "skipped"; reason: string; stripeSessionId: string };

export async function processPaidCheckoutSession(
  session: Stripe.Checkout.Session,
): Promise<CheckoutProcessResult> {
  // Only handle one-time payment checkouts (not subscriptions)
  if (session.mode !== "payment") {
    return { status: "skipped", reason: "not_payment_mode", stripeSessionId: session.id };
  }

  const userId = session.metadata?.userId;
  const packageId = session.metadata?.packageId;
  const creditsStr = session.metadata?.credits;

  if (!userId || !packageId || !creditsStr) {
    console.error("Missing required metadata in webhook:", session.metadata);
    return { status: "skipped", reason: "missing_metadata", stripeSessionId: session.id };
  }

  const credits = Number.parseInt(creditsStr, 10);
  if (Number.isNaN(credits)) {
    return { status: "skipped", reason: "invalid_credits", stripeSessionId: session.id };
  }

  const stripeCustomerId = getCheckoutSessionCustomerId(session);

  return db.transaction(async (tx) => {
    if (stripeCustomerId) {
      await tx
        .update(user)
        .set({ stripeCustomerId, updatedAt: new Date() })
        .where(eq(user.id, userId));
    }

    // Idempotency check
    const existingOrder = await tx.query.orders.findFirst({
      where: eq(orders.stripeSessionId, session.id),
    });
    if (existingOrder) {
      if (existingOrder.status !== "completed") {
        await tx
          .update(orders)
          .set({
            userId,
            packageId,
            amount: session.amount_total ?? existingOrder.amount,
            currency: session.currency ?? existingOrder.currency,
            credits,
            status: "completed",
            updatedAt: new Date(),
          })
          .where(eq(orders.stripeSessionId, session.id));

        await addPermanentCredits(
          userId,
          credits,
          "purchase",
          {
            packageId,
            stripeSessionId: session.id,
            amount: session.amount_total,
            currency: session.currency,
          },
          tx,
        );

        console.log(`Pending order completed: ${credits} credits added to user ${userId}`);
        return { status: "created", userId, credits, stripeSessionId: session.id };
      }

      console.log(`Order already processed for session ${session.id}`);
      return { status: "already_processed", stripeSessionId: session.id };
    }

    await tx.insert(orders).values({
      userId,
      packageId,
      amount: session.amount_total ?? 0,
      currency: session.currency ?? "usd",
      credits,
      status: "completed",
      stripeSessionId: session.id,
    });

    await addPermanentCredits(
      userId,
      credits,
      "purchase",
      {
        packageId,
        stripeSessionId: session.id,
        amount: session.amount_total,
        currency: session.currency,
      },
      tx,
    );

    console.log(`Order completed: ${credits} credits added to user ${userId}`);
    return { status: "created", userId, credits, stripeSessionId: session.id };
  });
}

const webhooksRoute = new Hono()
  /**
   * POST /webhooks/stripe
   * Handle Stripe webhook events
   */
  .post("/stripe", async (c) => {
    if (!process.env.STRIPE_SECRET_KEY || !process.env.STRIPE_WEBHOOK_SECRET) {
      console.error("Stripe webhook received but Stripe is not configured");
      return errors.serviceUnavailable(c, "Stripe is not configured.");
    }

    const stripe = getStripe();
    const signature = c.req.header("stripe-signature");
    if (!signature) {
      return errors.badRequest(c, "Missing stripe-signature header");
    }

    let event: Stripe.Event;
    try {
      const rawBody = await c.req.text();
      event = stripe.webhooks.constructEvent(rawBody, signature, process.env.STRIPE_WEBHOOK_SECRET);
    } catch (error) {
      console.error("Webhook signature verification failed:", error);
      return errors.badRequest(c, "Invalid signature");
    }

    try {
      switch (event.type) {
        case "checkout.session.completed":
          await processPaidCheckoutSession(event.data.object as Stripe.Checkout.Session);
          break;
        default:
          break;
      }
    } catch (error) {
      console.error(`Webhook handler error for ${event.type}:`, error);
      return errors.internal(c, "Failed to process webhook event");
    }

    return ok(c, { received: true });
  });

export default webhooksRoute;
