import type {
  MembershipStatus,
  PaidMembershipTier,
  SubscriptionBillingInterval,
} from "@repo/shared";
import { eq } from "drizzle-orm";
import { Hono } from "hono";
import type Stripe from "stripe";
import { db } from "../db";
import { orders, user } from "../db/schema";
import { addPermanentCredits } from "../lib/credits-service";
import { errors, ok } from "../lib/response";
import { getStripe } from "../lib/stripe";
import { getCheckoutSessionCustomerId } from "../lib/stripe-customer";
import { getSubscriptionPlanByStripePriceId } from "../lib/stripe-subscription-prices";

type CheckoutProcessResult =
  | { status: "created"; userId: string; credits: number; stripeSessionId: string }
  | { status: "already_processed"; stripeSessionId: string }
  | { status: "skipped"; reason: string; stripeSessionId: string };

type SubscriptionProcessResult =
  | { status: "updated"; userId: string; stripeSubscriptionId: string }
  | { status: "skipped"; reason: string; stripeSubscriptionId: string };

function getStripeId(value: string | { id: string } | null | undefined) {
  if (!value) return null;
  return typeof value === "string" ? value : value.id;
}

function toDateFromStripeSeconds(value: number | null | undefined) {
  return typeof value === "number" ? new Date(value * 1000) : null;
}

function toMembershipStatus(status: Stripe.Subscription.Status): MembershipStatus {
  switch (status) {
    case "active":
      return "active";
    case "trialing":
      return "trialing";
    case "past_due":
      return "past_due";
    case "canceled":
      return "canceled";
    case "unpaid":
      return "unpaid";
    default:
      return "inactive";
  }
}

function isPaidTier(value: string | undefined): value is PaidMembershipTier {
  return value === "starter" || value === "pro" || value === "studio";
}

function isBillingInterval(value: string | undefined): value is SubscriptionBillingInterval {
  return value === "monthly" || value === "annual";
}

function getPlanFromSubscription(subscription: Stripe.Subscription) {
  const priceId = subscription.items.data[0]?.price?.id;
  const mapped = getSubscriptionPlanByStripePriceId(priceId);
  if (mapped) return mapped;

  const tier = subscription.metadata?.membershipTier;
  const interval = subscription.metadata?.billingInterval;
  if (isPaidTier(tier) && isBillingInterval(interval)) {
    return { tier, interval };
  }

  return undefined;
}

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

export async function processSubscriptionCheckoutSession(
  session: Stripe.Checkout.Session,
): Promise<SubscriptionProcessResult> {
  if (session.mode !== "subscription") {
    return { status: "skipped", reason: "not_subscription_mode", stripeSubscriptionId: session.id };
  }

  const userId = session.metadata?.userId;
  const tier = session.metadata?.membershipTier;
  const interval = session.metadata?.billingInterval;
  const stripeSubscriptionId = getStripeId(session.subscription as Stripe.Subscription | string);
  if (!userId || !isPaidTier(tier) || !isBillingInterval(interval) || !stripeSubscriptionId) {
    return {
      status: "skipped",
      reason: "missing_subscription_metadata",
      stripeSubscriptionId: session.id,
    };
  }

  const stripeCustomerId = getCheckoutSessionCustomerId(session);
  await db
    .update(user)
    .set({
      ...(stripeCustomerId ? { stripeCustomerId } : {}),
      stripeSubscriptionId,
      membershipTier: tier,
      membershipStatus: "active",
      subscriptionBillingInterval: interval,
      updatedAt: new Date(),
    })
    .where(eq(user.id, userId));

  return { status: "updated", userId, stripeSubscriptionId };
}

export async function processStripeSubscription(
  subscription: Stripe.Subscription,
): Promise<SubscriptionProcessResult> {
  const stripeSubscriptionId = subscription.id;
  const userId = subscription.metadata?.userId;
  if (!userId) {
    return { status: "skipped", reason: "missing_user_id", stripeSubscriptionId };
  }

  const plan = getPlanFromSubscription(subscription);
  if (!plan) {
    return { status: "skipped", reason: "unknown_subscription_price", stripeSubscriptionId };
  }

  const membershipStatus = toMembershipStatus(subscription.status);
  const remainsEntitled = membershipStatus === "active" || membershipStatus === "trialing";
  const stripeCustomerId = getStripeId(subscription.customer);
  const subscriptionWithPeriod = subscription as Stripe.Subscription & {
    current_period_start?: number | null;
    current_period_end?: number | null;
  };
  const periodStart = toDateFromStripeSeconds(subscriptionWithPeriod.current_period_start);
  const periodEnd = toDateFromStripeSeconds(subscriptionWithPeriod.current_period_end);

  await db.transaction(async (tx) => {
    const [currentUser] = await tx
      .select({
        credits: user.credits,
        subscriptionBalance: user.subscriptionBalance,
      })
      .from(user)
      .where(eq(user.id, userId))
      .for("update");

    if (!currentUser) return;

    await tx
      .update(user)
      .set({
        ...(stripeCustomerId ? { stripeCustomerId } : {}),
        stripeSubscriptionId,
        membershipTier: plan.tier,
        membershipStatus,
        subscriptionBillingInterval: plan.interval,
        subscriptionCurrentPeriodStart: periodStart,
        subscriptionCurrentPeriodEnd: periodEnd,
        subscriptionCancelAtPeriodEnd: Boolean(subscription.cancel_at_period_end),
        subscriptionBalance: remainsEntitled ? currentUser.subscriptionBalance : 0,
        credits: remainsEntitled
          ? currentUser.credits
          : currentUser.credits - currentUser.subscriptionBalance,
        updatedAt: new Date(),
      })
      .where(eq(user.id, userId));
  });

  return { status: "updated", userId, stripeSubscriptionId };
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
          await processSubscriptionCheckoutSession(event.data.object as Stripe.Checkout.Session);
          break;
        case "customer.subscription.created":
        case "customer.subscription.updated":
        case "customer.subscription.deleted":
          await processStripeSubscription(event.data.object as Stripe.Subscription);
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
