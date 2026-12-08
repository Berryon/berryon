import type { PaidPlanTier, SubscriptionBillingInterval } from "@repo/shared";
import { eq } from "drizzle-orm";
import { user } from "../../db/schema";
import { type PaymentNotificationDatabase, PaymentNotificationRepository } from "./repository";
import {
  dispatchPendingPaymentNotification,
  type PaymentNotificationDispatchOptions,
  type PaymentNotificationDispatchResult,
} from "./runtime-dispatch";
import { type PaymentNotificationKind, paymentNotificationPayloadSchema } from "./types";

export type StripePaymentNotificationContext = {
  stripeEventId: string;
  livemode: boolean;
  occurredAt: Date;
};

export type PaymentNotificationDetails = {
  kind: PaymentNotificationKind;
  amount?: number | null;
  currency?: string | null;
  packageId?: string | null;
  planTier?: PaidPlanTier | null;
  billingInterval?: SubscriptionBillingInterval | null;
  balanceMicroUsd?: number | null;
  stripeSessionId?: string | null;
  stripeInvoiceId?: string | null;
  stripeSubscriptionId?: string | null;
};

export type PaymentNotificationAfterCommit = (
  options?: PaymentNotificationDispatchOptions,
) => Promise<PaymentNotificationDispatchResult>;

export type EnqueuedPaymentNotification = Awaited<
  ReturnType<PaymentNotificationRepository["enqueue"]>
> & {
  /** Invoke only after the surrounding business transaction has committed. */
  afterCommit: PaymentNotificationAfterCommit;
};

export async function enqueueStripePaymentNotification(
  executor: PaymentNotificationDatabase,
  userId: string,
  context: StripePaymentNotificationContext,
  details: PaymentNotificationDetails,
): Promise<EnqueuedPaymentNotification> {
  const [account] = await executor
    .select({ email: user.email })
    .from(user)
    .where(eq(user.id, userId));
  if (!account) throw new Error("Payment notification user not found");

  const payload = paymentNotificationPayloadSchema.parse({
    version: 1,
    kind: details.kind,
    livemode: context.livemode,
    userId,
    userEmail: account.email,
    amount: details.amount ?? null,
    currency: details.currency ?? null,
    packageId: details.packageId ?? null,
    planTier: details.planTier ?? null,
    billingInterval: details.billingInterval ?? null,
    credits: null,
    balanceMicroUsd: details.balanceMicroUsd ?? null,
    occurredAt: context.occurredAt.toISOString(),
    stripeEventId: context.stripeEventId,
    stripeSessionId: details.stripeSessionId ?? null,
    stripeInvoiceId: details.stripeInvoiceId ?? null,
    stripeSubscriptionId: details.stripeSubscriptionId ?? null,
  });

  const result = await new PaymentNotificationRepository(executor).enqueue({
    dedupeKey: `stripe:${context.stripeEventId}:${details.kind}`,
    kind: details.kind,
    payload,
  });

  return {
    ...result,
    afterCommit: (options) => dispatchPendingPaymentNotification(result.notification.id, options),
  };
}
