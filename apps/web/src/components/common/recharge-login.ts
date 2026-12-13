import { isValidTopUpAmountUsd } from "@repo/shared";
import { ROUTES } from "@/lib/routes";
import { stripLocaleFromPath } from "@/site/lib/i18n";

type ReturnLocation = Pick<Location, "pathname" | "search" | "hash">;
const DRAFT_PARAM = "topUpDraft";
const STORAGE_KEY = "berryon:pricing:login-draft";

export function rechargeLoginReturn(location: ReturnLocation, amountUsd: number): ReturnLocation {
  if (location.pathname === ROUTES.LOGIN) {
    return { pathname: ROUTES.HOME, search: "", hash: "" };
  }
  if (
    stripLocaleFromPath(location.pathname) !== ROUTES.PRICING ||
    !isValidTopUpAmountUsd(amountUsd)
  )
    return location;
  // Only a lookup token travels through the redirect. A shared URL cannot set the amount.
  const params = new URLSearchParams(location.search);
  try {
    const token = crypto.randomUUID();
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ token, amountUsd }));
    params.set(DRAFT_PARAM, token);
  } catch {
    return location;
  }
  return { pathname: location.pathname, search: `?${params}`, hash: location.hash };
}

export function readPricingDraft({ pathname, search, hash }: ReturnLocation) {
  if (stripLocaleFromPath(pathname) !== ROUTES.PRICING) return null;
  const params = new URLSearchParams(search);
  const tokens = params.getAll(DRAFT_PARAM);
  if (!tokens.length) return null;
  params.delete(DRAFT_PARAM);
  let amountText: string | null = null;
  try {
    const draft = JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? "null");
    if (tokens.length === 1 && tokens[0] && draft?.token === tokens[0]) {
      sessionStorage.removeItem(STORAGE_KEY);
      if (typeof draft.amountUsd === "number" && isValidTopUpAmountUsd(draft.amountUsd)) {
        amountText = String(draft.amountUsd);
      }
    }
  } catch {
    // Stale, corrupt or unavailable storage must never block login.
  }
  return { amountText, cleanLocation: { pathname, search: params.size ? `?${params}` : "", hash } };
}
