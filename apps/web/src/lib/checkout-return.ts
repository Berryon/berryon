export type CheckoutReturnState =
  | "success"
  | "cancelled"
  | "subscription_success"
  | "subscription_cancelled";

const CHECKOUT_RETURN_PARAM_KEYS = [
  "recharge",
  "subscription",
  "session_id",
  "success",
  "canceled",
];

export function getCheckoutReturnState(search: string): CheckoutReturnState | null {
  const params = new URLSearchParams(search);
  const state = params.get("recharge");

  if (state === "success" || state === "cancelled") {
    return state;
  }

  const subscriptionState = params.get("subscription");
  if (subscriptionState === "success" || subscriptionState === "cancelled") {
    return `subscription_${subscriptionState}`;
  }

  return null;
}

export function getCheckoutReturnSessionId(search: string): string | null {
  const params = new URLSearchParams(search);
  return params.get("session_id");
}

export function cleanCheckoutReturnSearch(search: string): string {
  const params = new URLSearchParams(search);

  for (const key of CHECKOUT_RETURN_PARAM_KEYS) {
    params.delete(key);
  }

  return params.toString();
}
