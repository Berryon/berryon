import type { CookieOptions } from "hono/utils/cookie";

export const REFERRAL_ATTRIBUTION_COOKIE = "berryon_referral";
const REFERRAL_ATTRIBUTION_COOKIE_MAX_AGE_SECONDS = 7 * 24 * 60 * 60;

export function getReferralAttributionCookieOptions(): CookieOptions {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "Lax",
    path: "/api",
    maxAge: REFERRAL_ATTRIBUTION_COOKIE_MAX_AGE_SECONDS,
  };
}

export function getClearReferralAttributionCookieOptions(): CookieOptions {
  return {
    ...getReferralAttributionCookieOptions(),
    maxAge: 0,
  };
}

export function getClearLegacyReferralAttributionCookieOptions(): CookieOptions {
  return {
    ...getClearReferralAttributionCookieOptions(),
    path: "/api/auth",
  };
}

export function normalizeReferralAttributionCode(code: string): string {
  return code.trim().toUpperCase();
}

export function readReferralAttributionCookie(headers: Headers | null | undefined): string | null {
  const cookieHeader = headers?.get("cookie");
  if (!cookieHeader) return null;

  for (const part of cookieHeader.split(";")) {
    const [rawName, ...rawValueParts] = part.trim().split("=");
    if (rawName !== REFERRAL_ATTRIBUTION_COOKIE) continue;

    const rawValue = rawValueParts.join("=");
    if (!rawValue) return null;

    try {
      return normalizeReferralAttributionCode(decodeURIComponent(rawValue));
    } catch {
      return normalizeReferralAttributionCode(rawValue);
    }
  }

  return null;
}
