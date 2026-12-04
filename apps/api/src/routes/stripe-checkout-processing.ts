import { isPaidPlanTier, type SubscriptionBillingInterval } from "@repo/shared";
import { and, eq, isNull } from "drizzle-orm";
import type Stripe from "stripe";
import { db } from "../db";
import { orders, user } from "../db/schema";
import { addPermanentCredits } from "../lib/credits-service";
import {
  enqueueStripePaymentNotification,
  type PaymentNotificationAfterCommit,
  type StripePaymentNotificationContext,
} from "../lib/payment-notifications/enqueue";
import { getCheckoutSessionCustomerId } from "../lib/stripe-customer";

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

function isBillingInterval(value: string | undefined): value is SubscriptionBillingInterval {
  return value === "monthly" || value === "annual";
}

function hasSubscriptionEntitlement(status: string) {
  return status === "active" || status === "trialing";
}

export async function processPaidCheckoutSession(
  session: Stripe.Checkout.Session,
  notificationContext?: StripePaymentNotificationContext,
): Promise<CheckoutProcessResult> {
  if (session.mode !== "payment") {
    return { status: "skipped", reason: "not_payment_mode", stripeSessionId: session.id };
  }
  if (session.payment_status !== "paid") {
    return { status: "skipped", reason: "payment_not_paid", stripeSessionId: session.id };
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
  let dispatchNotification: PaymentNotificationAfterCommit | undefined;
  const result: CheckoutProcessResult = await db.transaction(async (tx) => {
    await tx.select({ id: user.id }).from(user).where(eq(user.id, userId)).for("update");
    if (stripeCustomerId) {
      await tx
        .update(user)
        .set({ stripeCustomerId, updatedAt: new Date() })
        .where(and(eq(user.id, userId), isNull(user.stripeCustomerId)));
    }

    const existingOrder = await tx.query.orders.findFirst({
      where: eq(orders.stripeSessionId, session.id),
    });
    if (existingOrder?.status === "completed") {
      console.log(`Order already processed for session ${session.id}`);
      return { status: "already_processed", stripeSessionId: session.id };
    }

    if (existingOrder) {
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
    } else {
      await tx.insert(orders).values({
        userId,
        packageId,
        amount: session.amount_total ?? 0,
        currency: session.currency ?? "usd",
        credits,
        status: "completed",
        stripeSessionId: session.id,
      });
    }

    const paidAmount = session.amount_total ?? existingOrder?.amount ?? 0;
    if (paidAmount > 0) {
      await tx
        .update(user)
        .set({ hasPurchasedCredits: true, updatedAt: new Date() })
        .where(and(eq(user.id, userId), eq(user.hasPurchasedCredits, false)));
    }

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

    if (notificationContext) {
      const enqueued = await enqueueStripePaymentNotification(tx, userId, notificationContext, {
        kind: "credit_purchase_succeeded",
        amount: session.amount_total,
        currency: session.currency,
        packageId,
        credits,
        stripeSessionId: session.id,
      });
      dispatchNotification = enqueued.afterCommit;
    }

    const prefix = existingOrder ? "Pending order completed" : "Order completed";
    console.log(`${prefix}: ${credits} credits added to user ${userId}`);
    return { status: "created", userId, credits, stripeSessionId: session.id };
  });
  await dispatchNotification?.();
  return result;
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
  if (
    !userId ||
    !tier ||
    !isPaidPlanTier(tier) ||
    !isBillingInterval(interval) ||
    !stripeSubscriptionId
  ) {
    return {
      status: "skipped",
      reason: "missing_subscription_metadata",
      stripeSubscriptionId: session.id,
    };
  }

  const stripeCustomerId = getCheckoutSessionCustomerId(session);
  const accepted = await db.transaction(async (tx) => {
    const [currentUser] = await tx
      .select({
        subscriptionStatus: user.subscriptionStatus,
        stripeSubscriptionId: user.stripeSubscriptionId,
      })
      .from(user)
      .where(eq(user.id, userId))
      .for("update");
    if (
      !currentUser ||
      (currentUser.stripeSubscriptionId &&
        currentUser.stripeSubscriptionId !== stripeSubscriptionId &&
        currentUser.subscriptionStatus !== "canceled")
    )
      return false;

    await tx
      .update(user)
      .set({
        ...(stripeCustomerId ? { stripeCustomerId } : {}),
        stripeSubscriptionId,
        planTier: tier,
        subscriptionStatus: hasSubscriptionEntitlement(currentUser.subscriptionStatus)
          ? currentUser.subscriptionStatus
          : "inactive",
        subscriptionBillingInterval: interval,
        updatedAt: new Date(),
      })
      .where(eq(user.id, userId));
    return true;
  });

  if (!accepted)
    return { status: "skipped", reason: "superseded_subscription", stripeSubscriptionId };
  return { status: "updated", userId, stripeSubscriptionId };
}
