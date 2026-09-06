import type Stripe from "stripe";

export type StripeSubscriptionRetriever = Pick<Stripe, "subscriptions">;

type InvoiceWithSubscriptionReference = Stripe.Invoice & {
  subscription?: string | Stripe.Subscription | null;
  parent?: {
    subscription_details?: {
      subscription?: string | Stripe.Subscription | null;
    } | null;
  } | null;
  lines?: {
    data?: Array<{
      subscription?: string | Stripe.Subscription | null;
    }>;
  };
};

export function getInvoiceSubscriptionReference(invoice: Stripe.Invoice) {
  const invoiceWithReference = invoice as InvoiceWithSubscriptionReference;
  return (
    invoiceWithReference.parent?.subscription_details?.subscription ??
    invoiceWithReference.subscription ??
    invoiceWithReference.lines?.data?.find((line) => line.subscription)?.subscription ??
    null
  );
}

export async function resolveInvoiceSubscription(
  invoice: Stripe.Invoice,
  stripe: StripeSubscriptionRetriever,
) {
  const subscriptionReference = getInvoiceSubscriptionReference(invoice);
  if (!subscriptionReference) return null;
  const subscriptionId =
    typeof subscriptionReference === "string" ? subscriptionReference : subscriptionReference.id;
  return stripe.subscriptions.retrieve(subscriptionId);
}
