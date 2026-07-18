import type { PaidPlanTier, SubscriptionBillingInterval } from "@repo/shared";
import { eq } from "drizzle-orm";
import { user } from "../../db/schema";
import { type PaymentNotificationDatabase, PaymentNotificationRepository } from "./repository";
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
  credits?: number | null;
  stripeSessionId?: string | null;
  stripeInvoiceId?: string | null;
  stripeSubscriptionId?: string | null;
};

export async function enqueueStripePaymentNotification(
  executor: PaymentNotificationDatabase,
  userId: string,
  context: StripePaymentNotificationContext,
  details: PaymentNotificationDetails,
) {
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
    credits: details.credits ?? null,
    occurredAt: context.occurredAt.toISOString(),
    stripeEventId: context.stripeEventId,
    stripeSessionId: details.stripeSessionId ?? null,
    stripeInvoiceId: details.stripeInvoiceId ?? null,
    stripeSubscriptionId: details.stripeSubscriptionId ?? null,
  });

  return new PaymentNotificationRepository(executor).enqueue({
    dedupeKey: `stripe:${context.stripeEventId}:${details.kind}`,
    kind: details.kind,
    payload,
  });
}
