import type { PaidPlanTier, SubscriptionBillingInterval, SubscriptionStatus } from "@repo/shared";
import { eq } from "drizzle-orm";
import type Stripe from "stripe";
import { db } from "../db";
import { orders, user } from "../db/schema";
import { addPermanentCredits, ensureSubscriptionAllowance } from "../lib/credits-service";
import { getStripe } from "../lib/stripe";
import { getCheckoutSessionCustomerId } from "../lib/stripe-customer";
import { getSubscriptionPlanByStripePriceId } from "../lib/stripe-subscription-prices";
import {
  type StripeSubscriptionRetriever,
  getInvoiceSubscriptionReference,
  resolveInvoiceSubscription,
} from "./stripe-invoice-subscriptions";

type CheckoutProcessResult =
  | { status: "created"; userId: string; credits: number; stripeSessionId: string }
  | { status: "already_processed"; stripeSessionId: string }
  | { status: "skipped"; reason: string; stripeSessionId: string };

type SubscriptionProcessResult =
  | { status: "updated"; userId: string; stripeSubscriptionId: string }
  | { status: "skipped"; reason: string; stripeSubscriptionId: string };

type InvoiceProcessResult =
  | { status: "granted"; userId: string; stripeSubscriptionId: string }
  | { status: "updated"; userId: string; stripeSubscriptionId: string }
  | { status: "skipped"; reason: string; stripeSubscriptionId: string };

function getStripeId(value: string | { id: string } | null | undefined) {
  if (!value) return null;
  return typeof value === "string" ? value : value.id;
}

function toDateFromStripeSeconds(value: number | null | undefined) {
  return typeof value === "number" ? new Date(value * 1000) : null;
}

function getSubscriptionPeriod(subscription: Stripe.Subscription) {
  const subscriptionWithPeriod = subscription as Stripe.Subscription & {
    current_period_start?: number | null;
    current_period_end?: number | null;
    items?: {
      data?: Array<{
        current_period_start?: number | null;
        current_period_end?: number | null;
      }>;
    };
  };
  const firstItem = subscriptionWithPeriod.items?.data?.[0];
  return {
    periodStart: toDateFromStripeSeconds(
      subscriptionWithPeriod.current_period_start ?? firstItem?.current_period_start,
    ),
    periodEnd: toDateFromStripeSeconds(
      subscriptionWithPeriod.current_period_end ?? firstItem?.current_period_end,
    ),
  };
}

function toSubscriptionStatus(status: Stripe.Subscription.Status): SubscriptionStatus {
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

function isPaidTier(value: string | undefined): value is PaidPlanTier {
  return value === "starter" || value === "pro" || value === "studio";
}

function isBillingInterval(value: string | undefined): value is SubscriptionBillingInterval {
  return value === "monthly" || value === "annual";
}

function isEntitledSubscriptionStatus(status: SubscriptionStatus) {
  return status === "active" || status === "trialing";
}

function getPlanFromSubscription(subscription: Stripe.Subscription) {
  const priceId = subscription.items.data[0]?.price?.id;
  const mapped = getSubscriptionPlanByStripePriceId(priceId);
  if (mapped) return mapped;

  const tier = subscription.metadata?.planTier;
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
  const tier = session.metadata?.planTier;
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
  await db.transaction(async (tx) => {
    const [currentUser] = await tx
      .select({ subscriptionStatus: user.subscriptionStatus })
      .from(user)
      .where(eq(user.id, userId))
      .for("update");

    if (!currentUser) return;

    await tx
      .update(user)
      .set({
        ...(stripeCustomerId ? { stripeCustomerId } : {}),
        stripeSubscriptionId,
        planTier: tier,
        subscriptionStatus: isEntitledSubscriptionStatus(currentUser.subscriptionStatus)
          ? currentUser.subscriptionStatus
          : "inactive",
        subscriptionBillingInterval: interval,
        updatedAt: new Date(),
      })
      .where(eq(user.id, userId));
  });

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

  const subscriptionStatus = toSubscriptionStatus(subscription.status);
  const remainsEntitled = subscriptionStatus === "active" || subscriptionStatus === "trialing";
  const stripeCustomerId = getStripeId(subscription.customer);
  const { periodStart, periodEnd } = getSubscriptionPeriod(subscription);

  await db.transaction(async (tx) => {
    const [currentUser] = await tx
      .select({
        subscriptionCurrentPeriodStart: user.subscriptionCurrentPeriodStart,
        subscriptionStatus: user.subscriptionStatus,
      })
      .from(user)
      .where(eq(user.id, userId))
      .for("update");

    if (!currentUser) return;

    const alreadyHasPaidPeriod = currentUser.subscriptionCurrentPeriodStart !== null;
    const nextSubscriptionStatus =
      remainsEntitled &&
      !alreadyHasPaidPeriod &&
      !isEntitledSubscriptionStatus(currentUser.subscriptionStatus)
        ? "inactive"
        : subscriptionStatus;
    const keepsEntitlement = isEntitledSubscriptionStatus(nextSubscriptionStatus);
    const shouldSyncPaidPeriod = Boolean(periodStart && periodEnd) && !keepsEntitlement;

    await tx
      .update(user)
      .set({
        ...(stripeCustomerId ? { stripeCustomerId } : {}),
        stripeSubscriptionId,
        planTier: plan.tier,
        subscriptionStatus: nextSubscriptionStatus,
        subscriptionBillingInterval: plan.interval,
        ...(shouldSyncPaidPeriod
          ? {
              subscriptionCurrentPeriodStart: periodStart,
              subscriptionCurrentPeriodEnd: periodEnd,
            }
          : {}),
        subscriptionCancelAtPeriodEnd: Boolean(subscription.cancel_at_period_end),
        updatedAt: new Date(),
      })
      .where(eq(user.id, userId));

    if (!keepsEntitlement) {
      await ensureSubscriptionAllowance(tx, userId);
    }
  });

  return { status: "updated", userId, stripeSubscriptionId };
}

export async function processPaidSubscriptionInvoice(
  invoice: Stripe.Invoice,
  stripe: StripeSubscriptionRetriever = getStripe(),
): Promise<InvoiceProcessResult> {
  if (invoice.status !== "paid") {
    return { status: "skipped", reason: "invoice_not_paid", stripeSubscriptionId: invoice.id };
  }

  const subscription = await resolveInvoiceSubscription(invoice, stripe);
  if (!subscription) {
    return { status: "skipped", reason: "missing_subscription", stripeSubscriptionId: invoice.id };
  }

  return processPaidSubscriptionEntitlement(subscription);
}

export async function processPaidSubscriptionEntitlement(
  subscription: Stripe.Subscription,
): Promise<InvoiceProcessResult> {
  const stripeSubscriptionId = subscription.id;
  const subscriptionResult = await processStripeSubscription(subscription);
  if (subscriptionResult.status === "skipped") return subscriptionResult;

  const plan = getPlanFromSubscription(subscription);
  if (!plan) {
    return { status: "skipped", reason: "unknown_subscription_price", stripeSubscriptionId };
  }

  const subscriptionStatus = toSubscriptionStatus(subscription.status);
  if (!isEntitledSubscriptionStatus(subscriptionStatus)) {
    return { status: "updated", userId: subscriptionResult.userId, stripeSubscriptionId };
  }

  const { periodStart, periodEnd } = getSubscriptionPeriod(subscription);
  if (!periodStart || !periodEnd) {
    return { status: "skipped", reason: "missing_period", stripeSubscriptionId };
  }

  await db.transaction(async (tx) => {
    await tx
      .update(user)
      .set({
        planTier: plan.tier,
        subscriptionStatus,
        subscriptionBillingInterval: plan.interval,
        subscriptionCurrentPeriodStart: periodStart,
        subscriptionCurrentPeriodEnd: periodEnd,
        subscriptionCancelAtPeriodEnd: Boolean(subscription.cancel_at_period_end),
        updatedAt: new Date(),
      })
      .where(eq(user.id, subscriptionResult.userId));

    await ensureSubscriptionAllowance(tx, subscriptionResult.userId);
  });

  return { status: "granted", userId: subscriptionResult.userId, stripeSubscriptionId };
}

export async function processSubscriptionPaymentProblem(
  invoice: Stripe.Invoice,
): Promise<InvoiceProcessResult> {
  const subscriptionReference = getInvoiceSubscriptionReference(invoice);
  const stripeSubscriptionId = getStripeId(subscriptionReference);
  if (!stripeSubscriptionId) {
    return { status: "skipped", reason: "missing_subscription", stripeSubscriptionId: invoice.id };
  }

  const [subscriptionUser] = await db
    .select({ id: user.id })
    .from(user)
    .where(eq(user.stripeSubscriptionId, stripeSubscriptionId))
    .limit(1);

  if (!subscriptionUser) {
    return { status: "skipped", reason: "missing_user", stripeSubscriptionId };
  }

  await db.transaction(async (tx) => {
    await tx
      .update(user)
      .set({ subscriptionStatus: "past_due", updatedAt: new Date() })
      .where(eq(user.id, subscriptionUser.id));

    await ensureSubscriptionAllowance(tx, subscriptionUser.id);
  });

  return { status: "updated", userId: subscriptionUser.id, stripeSubscriptionId };
}
