export type CheckoutReturnState =
  | "success"
  | "cancelled"
  | "membership_success"
  | "membership_cancelled";

const CHECKOUT_RETURN_PARAM_KEYS = ["recharge", "membership", "session_id", "success", "canceled"];

export function getCheckoutReturnState(search: string): CheckoutReturnState | null {
  const params = new URLSearchParams(search);
  const state = params.get("recharge");

  if (state === "success" || state === "cancelled") {
    return state;
  }

  const membershipState = params.get("membership");
  if (membershipState === "success" || membershipState === "cancelled") {
    return `membership_${membershipState}`;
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
