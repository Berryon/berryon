import {
  type SubscriptionBillingInterval,
  type SubscriptionStatus,
  getPlanEntitlements,
  isPaidPlanTier,
} from "@repo/shared";
import { eq } from "drizzle-orm";
import type Stripe from "stripe";
import { db } from "../db";
import { user } from "../db/schema";
import { ensureSubscriptionAllowance } from "../lib/credits-service";
import type { CreditExecutor } from "../lib/credits-service";
import {
  type PaymentNotificationAfterCommit,
  type StripePaymentNotificationContext,
  enqueueStripePaymentNotification,
} from "../lib/payment-notifications/enqueue";
import { getStripe } from "../lib/stripe";
import { getSubscriptionPlanByStripePriceId } from "../lib/stripe-subscription-prices";
export {
  processPaidCheckoutSession,
  processSubscriptionCheckoutSession,
} from "./stripe-checkout-processing";
import {
  type StripeSubscriptionRetriever,
  getInvoiceSubscriptionReference,
  resolveInvoiceSubscription,
} from "./stripe-invoice-subscriptions";

type SubscriptionProcessResult =
  | { status: "updated"; userId: string; stripeSubscriptionId: string }
  | { status: "skipped"; reason: string; stripeSubscriptionId: string };

type InvoiceProcessResult =
  | { status: "granted"; userId: string; stripeSubscriptionId: string }
  | { status: "updated"; userId: string; stripeSubscriptionId: string }
  | { status: "skipped"; reason: string; stripeSubscriptionId: string };

export type StripeSubscriptionNotificationContext = StripePaymentNotificationContext & {
  eventType:
    | "customer.subscription.created"
    | "customer.subscription.updated"
    | "customer.subscription.deleted";
  previousAttributes?: Partial<Stripe.Subscription>;
};

type StripeInvoiceNotificationContext = StripePaymentNotificationContext & {
  invoice: Stripe.Invoice;
};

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
  if (tier && isPaidPlanTier(tier) && isBillingInterval(interval)) {
    return { tier, interval };
  }

  return undefined;
}

async function syncStripeSubscription(
  executor: CreditExecutor,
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

  const [currentUser] = await executor
    .select({
      subscriptionCurrentPeriodStart: user.subscriptionCurrentPeriodStart,
      subscriptionStatus: user.subscriptionStatus,
    })
    .from(user)
    .where(eq(user.id, userId))
    .for("update");

  if (!currentUser) {
    return { status: "skipped", reason: "missing_user", stripeSubscriptionId };
  }

  const alreadyHasPaidPeriod = currentUser.subscriptionCurrentPeriodStart !== null;
  const nextSubscriptionStatus =
    remainsEntitled &&
    !alreadyHasPaidPeriod &&
    !isEntitledSubscriptionStatus(currentUser.subscriptionStatus)
      ? "inactive"
      : subscriptionStatus;
  const keepsEntitlement = isEntitledSubscriptionStatus(nextSubscriptionStatus);
  const shouldSyncPaidPeriod = Boolean(periodStart && periodEnd) && !keepsEntitlement;

  await executor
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
    await ensureSubscriptionAllowance(executor, userId);
  }

  return { status: "updated", userId, stripeSubscriptionId };
}

export async function processStripeSubscription(
  subscription: Stripe.Subscription,
  notificationContext?: StripeSubscriptionNotificationContext,
): Promise<SubscriptionProcessResult> {
  let dispatchNotification: PaymentNotificationAfterCommit | undefined;
  const result: SubscriptionProcessResult = await db.transaction(async (tx) => {
    const result = await syncStripeSubscription(tx, subscription);
    if (result.status === "skipped" || !notificationContext) return result;

    const plan = getPlanFromSubscription(subscription);
    if (!plan) return result;

    const wasCancellationScheduled =
      notificationContext.eventType === "customer.subscription.updated" &&
      notificationContext.previousAttributes?.cancel_at_period_end === false &&
      subscription.cancel_at_period_end === true;
    const subscriptionEnded = notificationContext.eventType === "customer.subscription.deleted";

    if (wasCancellationScheduled || subscriptionEnded) {
      const enqueued = await enqueueStripePaymentNotification(
        tx,
        result.userId,
        notificationContext,
        {
          kind: wasCancellationScheduled
            ? "subscription_cancellation_scheduled"
            : "subscription_ended",
          planTier: plan.tier,
          billingInterval: plan.interval,
          stripeSubscriptionId: subscription.id,
        },
      );
      dispatchNotification = enqueued.afterCommit;
    }

    return result;
  });
  await dispatchNotification?.();
  return result;
}

export async function processPaidSubscriptionInvoice(
  invoice: Stripe.Invoice,
  stripe: StripeSubscriptionRetriever = getStripe(),
  notificationContext?: StripePaymentNotificationContext,
): Promise<InvoiceProcessResult> {
  if (invoice.status !== "paid") {
    return { status: "skipped", reason: "invoice_not_paid", stripeSubscriptionId: invoice.id };
  }

  const subscription = await resolveInvoiceSubscription(invoice, stripe);
  if (!subscription) {
    return { status: "skipped", reason: "missing_subscription", stripeSubscriptionId: invoice.id };
  }

  const sendsPaymentNotification =
    invoice.billing_reason === "subscription_create" ||
    invoice.billing_reason === "subscription_cycle";
  return processPaidSubscriptionEntitlement(
    subscription,
    notificationContext && sendsPaymentNotification
      ? { ...notificationContext, invoice }
      : undefined,
  );
}

export async function processPaidSubscriptionEntitlement(
  subscription: Stripe.Subscription,
  notificationContext?: StripeInvoiceNotificationContext,
): Promise<InvoiceProcessResult> {
  const stripeSubscriptionId = subscription.id;
  const plan = getPlanFromSubscription(subscription);
  if (!plan) {
    return { status: "skipped", reason: "unknown_subscription_price", stripeSubscriptionId };
  }

  const { periodStart, periodEnd } = getSubscriptionPeriod(subscription);
  const subscriptionStatus = toSubscriptionStatus(subscription.status);

  let dispatchNotification: PaymentNotificationAfterCommit | undefined;
  const result: InvoiceProcessResult = await db.transaction(async (tx) => {
    const subscriptionResult = await syncStripeSubscription(tx, subscription);
    if (subscriptionResult.status === "skipped") return subscriptionResult;
    if (!isEntitledSubscriptionStatus(subscriptionStatus)) {
      return { status: "updated", userId: subscriptionResult.userId, stripeSubscriptionId };
    }
    if (!periodStart || !periodEnd) {
      return { status: "skipped", reason: "missing_period", stripeSubscriptionId };
    }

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

    if (notificationContext) {
      const notificationKind =
        notificationContext.invoice.billing_reason === "subscription_create"
          ? "subscription_started"
          : "subscription_renewed";
      const enqueued = await enqueueStripePaymentNotification(
        tx,
        subscriptionResult.userId,
        notificationContext,
        {
          kind: notificationKind,
          amount: notificationContext.invoice.amount_paid,
          currency: notificationContext.invoice.currency,
          planTier: plan.tier,
          billingInterval: plan.interval,
          credits: getPlanEntitlements(plan.tier).monthlyCredits,
          stripeInvoiceId: notificationContext.invoice.id,
          stripeSubscriptionId,
        },
      );
      dispatchNotification = enqueued.afterCommit;
    }

    return { status: "granted", userId: subscriptionResult.userId, stripeSubscriptionId };
  });
  await dispatchNotification?.();
  return result;
}

export async function processSubscriptionPaymentProblem(
  invoice: Stripe.Invoice,
  stripe?: StripeSubscriptionRetriever,
  notificationContext?: StripePaymentNotificationContext,
): Promise<InvoiceProcessResult> {
  const subscriptionReference = getInvoiceSubscriptionReference(invoice);
  const stripeSubscriptionId = getStripeId(subscriptionReference);
  if (!stripeSubscriptionId) {
    return { status: "skipped", reason: "missing_subscription", stripeSubscriptionId: invoice.id };
  }

  let [subscriptionUser] = await db
    .select({ id: user.id })
    .from(user)
    .where(eq(user.stripeSubscriptionId, stripeSubscriptionId))
    .limit(1);

  let retrievedSubscription: Stripe.Subscription | null = null;
  if (!subscriptionUser) {
    retrievedSubscription = await resolveInvoiceSubscription(invoice, stripe ?? getStripe());
    const metadataUserId = retrievedSubscription?.metadata?.userId;
    if (metadataUserId) {
      [subscriptionUser] = await db
        .select({ id: user.id })
        .from(user)
        .where(eq(user.id, metadataUserId))
        .limit(1);
    }
  }
  if (!subscriptionUser) {
    return { status: "skipped", reason: "missing_user", stripeSubscriptionId };
  }

  let dispatchNotification: PaymentNotificationAfterCommit | undefined;
  const result: InvoiceProcessResult = await db.transaction(async (tx) => {
    if (retrievedSubscription) {
      const syncResult = await syncStripeSubscription(tx, retrievedSubscription);
      if (syncResult.status === "skipped") return syncResult;
    }

    await tx
      .update(user)
      .set({ subscriptionStatus: "past_due", updatedAt: new Date() })
      .where(eq(user.id, subscriptionUser.id));

    await ensureSubscriptionAllowance(tx, subscriptionUser.id);

    if (notificationContext) {
      const [account] = await tx
        .select({
          planTier: user.planTier,
          billingInterval: user.subscriptionBillingInterval,
        })
        .from(user)
        .where(eq(user.id, subscriptionUser.id));
      const paidPlanTier = account && isPaidPlanTier(account.planTier) ? account.planTier : null;
      const enqueued = await enqueueStripePaymentNotification(
        tx,
        subscriptionUser.id,
        notificationContext,
        {
          kind: "subscription_payment_failed",
          amount: invoice.amount_due,
          currency: invoice.currency,
          planTier: paidPlanTier,
          billingInterval: account?.billingInterval ?? null,
          credits: paidPlanTier ? getPlanEntitlements(paidPlanTier).monthlyCredits : null,
          stripeInvoiceId: invoice.id,
          stripeSubscriptionId,
        },
      );
      dispatchNotification = enqueued.afterCommit;
    }

    return { status: "updated", userId: subscriptionUser.id, stripeSubscriptionId };
  });
  await dispatchNotification?.();
  return result;
}
