import { trackCheckoutEvent } from "../../marketing/lib/marketing-analytics";

export type ConfirmedCheckout = {
  confirmed: true;
  transactionId: string;
  kind: "balance" | "subscription";
  amount: number | null;
  currency: string | null;
};

export async function readCheckoutConfirmation(response: Response): Promise<ConfirmedCheckout> {
  const json = await response.json();
  if (
    !response.ok ||
    !json.success ||
    json.data?.confirmed !== true ||
    typeof json.data.transactionId !== "string" ||
    !json.data.transactionId
  ) {
    throw new Error("Checkout payment has not been confirmed");
  }
  return json.data;
}

const sentTransactions = new Set<string>();

export function trackConfirmedPurchase(checkout: ConfirmedCheckout) {
  if (typeof window === "undefined" || checkout.confirmed !== true || !checkout.transactionId)
    return false;
  const key = `berryon:purchase:${checkout.transactionId}`;
  if (sentTransactions.has(key)) return false;
  try {
    if (window.localStorage.getItem(key)) return false;
  } catch {
    /* In-memory deduplication still works when storage is disabled. */
  }
  const sent = trackCheckoutEvent("purchase", {
    transaction_id: checkout.transactionId,
    checkout_kind: checkout.kind,
    currency: checkout.currency?.toUpperCase(),
    // Current checkout prices are USD. Do not guess Stripe's minor units for other currencies.
    value:
      checkout.currency?.toLowerCase() === "usd" && typeof checkout.amount === "number"
        ? checkout.amount / 100
        : undefined,
  });
  if (sent) {
    sentTransactions.add(key);
    try {
      window.localStorage.setItem(key, "1");
    } catch {
      /* Optional reload deduplication. */
    }
  }
  return sent;
}
