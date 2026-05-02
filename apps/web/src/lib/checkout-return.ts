export type CheckoutReturnState = "success" | "cancelled";

const CHECKOUT_RETURN_PARAM_KEYS = ["recharge", "session_id", "success", "canceled"];

export function getCheckoutReturnState(search: string): CheckoutReturnState | null {
  const params = new URLSearchParams(search);
  const state = params.get("recharge");

  if (state === "success" || state === "cancelled") {
    return state;
  }

  return null;
}

export function cleanCheckoutReturnSearch(search: string): string {
  const params = new URLSearchParams(search);

  for (const key of CHECKOUT_RETURN_PARAM_KEYS) {
    params.delete(key);
  }

  return params.toString();
}
