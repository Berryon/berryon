import { z } from "zod";

export const PAYMENT_NOTIFICATION_KINDS = [
  // Balance top-up. The name predates the USD switch and is kept for the receiver's contract.
  "credit_purchase_succeeded",
  "subscription_started",
  "subscription_renewed",
  "subscription_payment_failed",
  "subscription_cancellation_scheduled",
  "subscription_ended",
] as const;

export type PaymentNotificationKind = (typeof PAYMENT_NOTIFICATION_KINDS)[number];

export const paymentNotificationPayloadSchema = z.object({
  version: z.literal(1),
  kind: z.enum(PAYMENT_NOTIFICATION_KINDS),
  livemode: z.boolean(),
  userId: z.string().min(1),
  userEmail: z.string().email(),
  amount: z.number().int().nonnegative().nullable(),
  currency: z.string().min(1).nullable(),
  packageId: z.string().min(1).nullable(),
  planTier: z.enum(["starter", "creator", "pro", "studio"]).nullable(),
  billingInterval: z.enum(["monthly", "annual"]).nullable(),
  /** Legacy credit amount. Always null since the USD switch. */
  credits: z.number().int().nonnegative().nullable(),
  /** Balance added by a top-up, in micro-USD. */
  balanceMicroUsd: z.number().int().nonnegative().nullable().optional(),
  occurredAt: z.string().datetime(),
  stripeEventId: z.string().min(1),
  stripeSessionId: z.string().min(1).nullable(),
  stripeInvoiceId: z.string().min(1).nullable(),
  stripeSubscriptionId: z.string().min(1).nullable(),
});

export type PaymentNotificationPayload = z.infer<typeof paymentNotificationPayloadSchema>;

export type PaymentNotificationInput = {
  dedupeKey: string;
  kind: PaymentNotificationKind;
  payload: PaymentNotificationPayload;
};
