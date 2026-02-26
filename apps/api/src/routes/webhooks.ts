import type { SubscriptionTier } from "@repo/shared";
import { eq } from "drizzle-orm";
import { Hono } from "hono";
import type Stripe from "stripe";
import { db } from "../db";
import { orders, user } from "../db/schema";
import { addCredits } from "../lib/credits-service";
import { errors, ok } from "../lib/response";
import { getStripe } from "../lib/stripe";

async function handleCheckoutCompleted(session: Stripe.Checkout.Session) {
  // Only handle one-time payment checkouts (not subscriptions)
  if (session.mode !== "payment") return;

  const userId = session.metadata?.userId;
  const packageId = session.metadata?.packageId;
  const creditsStr = session.metadata?.credits;

  if (!userId || !packageId || !creditsStr) {
    console.error("Missing required metadata in webhook:", session.metadata);
    return;
  }

  const credits = Number.parseInt(creditsStr, 10);
  if (Number.isNaN(credits)) return;

  await db.transaction(async (tx) => {
    // Idempotency check
    const existingOrder = await tx.query.orders.findFirst({
      where: eq(orders.stripeSessionId, session.id),
    });
    if (existingOrder) {
      console.log(`Order already processed for session ${session.id}`);
      return;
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

    await addCredits(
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
  });
}

async function handleSubscriptionCreatedOrUpdated(subscription: Stripe.Subscription) {
  const userId = subscription.metadata?.userId;
  const tier = subscription.metadata?.tier as SubscriptionTier | undefined;

  if (!userId || !tier) {
    console.error("Missing subscription metadata:", subscription.metadata);
    return;
  }

  const periodEnd = new Date(subscription.current_period_end * 1000);

  await db
    .update(user)
    .set({
      subscriptionTier: tier,
      subscriptionExpiresAt: periodEnd,
      stripeSubscriptionId: subscription.id,
      updatedAt: new Date(),
    })
    .where(eq(user.id, userId));

  console.log(
    `Subscription updated: user ${userId} → ${tier} (expires ${periodEnd.toISOString()})`,
  );
}

async function handleSubscriptionDeleted(subscription: Stripe.Subscription) {
  const userId = subscription.metadata?.userId;
  if (!userId) {
    console.error("Missing userId in subscription metadata");
    return;
  }

  await db
    .update(user)
    .set({
      subscriptionTier: "free",
      subscriptionExpiresAt: null,
      stripeSubscriptionId: null,
      updatedAt: new Date(),
    })
    .where(eq(user.id, userId));

  console.log(`Subscription cancelled: user ${userId} → free`);
}

async function handleInvoicePaid(invoice: Stripe.Invoice) {
  // Grant monthly credits when subscription invoice is paid
  if (!invoice.subscription) return;

  const stripe = getStripe();
  const subscription = await stripe.subscriptions.retrieve(invoice.subscription as string);
  const userId = subscription.metadata?.userId;
  const tier = subscription.metadata?.tier as SubscriptionTier | undefined;

  if (!userId || !tier) return;

  // Import dynamically to avoid circular deps
  const { getTierEntitlements } = await import("@repo/shared");
  const entitlements = getTierEntitlements(tier);

  if (entitlements.monthlyCredits > 0) {
    await addCredits(userId, entitlements.monthlyCredits, "purchase", {
      reason: "subscription_monthly_credits",
      tier,
      invoiceId: invoice.id,
    });
    console.log(`Monthly credits: +${entitlements.monthlyCredits} for user ${userId} (${tier})`);
  }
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
          await handleCheckoutCompleted(event.data.object as Stripe.Checkout.Session);
          break;
        case "customer.subscription.created":
        case "customer.subscription.updated":
          await handleSubscriptionCreatedOrUpdated(event.data.object as Stripe.Subscription);
          break;
        case "customer.subscription.deleted":
          await handleSubscriptionDeleted(event.data.object as Stripe.Subscription);
          break;
        case "invoice.paid":
          await handleInvoicePaid(event.data.object as Stripe.Invoice);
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
