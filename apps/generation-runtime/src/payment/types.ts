import { z } from "zod";

export const PAYMENT_NOTIFICATION_KINDS = [
  "credit_purchase_succeeded",
  "subscription_started",
  "subscription_renewed",
  "subscription_payment_failed",
  "subscription_cancellation_scheduled",
  "subscription_ended",
] as const;

export type PaymentNotificationKind = (typeof PAYMENT_NOTIFICATION_KINDS)[number];

export const paymentNotificationPayloadSchema = z
  .object({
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
    credits: z.number().int().nonnegative().nullable(),
    occurredAt: z.string().datetime(),
    stripeEventId: z.string().min(1),
    stripeSessionId: z.string().min(1).nullable(),
    stripeInvoiceId: z.string().min(1).nullable(),
    stripeSubscriptionId: z.string().min(1).nullable(),
  })
  .strict();

export type PaymentNotificationPayload = z.infer<typeof paymentNotificationPayloadSchema>;

export const PAYMENT_NOTIFICATION_WORKFLOW_SCHEMA_VERSION = 1 as const;

export const paymentNotificationWorkflowParamsSchema = z
  .object({
    notificationId: z.guid(),
    schemaVersion: z.literal(PAYMENT_NOTIFICATION_WORKFLOW_SCHEMA_VERSION),
  })
  .strict();

export type PaymentNotificationWorkflowParams = z.infer<
  typeof paymentNotificationWorkflowParamsSchema
>;

export function parsePaymentNotificationWorkflowParams(
  input: unknown,
): PaymentNotificationWorkflowParams {
  return paymentNotificationWorkflowParamsSchema.parse(input);
}
