import {
  SIGNUP_ATTRIBUTION_MAX_AGE_SECONDS,
  type SignupAttribution,
  type SignupAttributionCookie,
  signupAttributionCookieSchema,
} from "@repo/shared";
import { type CookieOptions, parseSigned } from "hono/utils/cookie";

export const SIGNUP_ATTRIBUTION_COOKIE = "berryon_signup_attribution";

export function getSignupAttributionCookieOptions(): CookieOptions {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "Lax",
    path: "/api",
    maxAge: SIGNUP_ATTRIBUTION_MAX_AGE_SECONDS,
  };
}

export async function readSignupAttributionCookie(
  headers: Headers | null | undefined,
  secret: string,
): Promise<SignupAttributionCookie | null> {
  const cookieHeader = headers?.get("cookie");
  if (!cookieHeader) return null;

  try {
    const signed = await parseSigned(cookieHeader, secret, SIGNUP_ATTRIBUTION_COOKIE);
    const value = signed[SIGNUP_ATTRIBUTION_COOKIE];
    if (!value) return null;
    const parsed = signupAttributionCookieSchema.safeParse(JSON.parse(value));
    if (!parsed.success) return null;
    const age = Date.now() - Date.parse(parsed.data.capturedAt);
    if (age < 0 || age >= SIGNUP_ATTRIBUTION_MAX_AGE_SECONDS * 1000) return null;
    return parsed.data;
  } catch {
    // Attribution is optional; a malformed cookie must never prevent signup.
    return null;
  }
}

export async function getSignupAttributionForCreation(
  context: {
    path?: string;
    body?: { provider?: unknown };
    headers?: Headers;
    request?: Request;
  } | null,
  secret: string,
): Promise<SignupAttribution | null> {
  let method: SignupAttribution["method"];
  switch (context?.path) {
    case "/callback/google":
      method = "google_oauth";
      break;
    case "/one-tap/callback":
      method = "google_one_tap";
      break;
    case "/sign-in/email-otp":
      method = "email_otp";
      break;
    case "/sign-in/social":
      method = context.body?.provider === "google" ? "google_oauth" : "unknown";
      break;
    default:
      return null;
  }

  const cookie = await readSignupAttributionCookie(
    context?.headers ?? context?.request?.headers,
    secret,
  );
  return {
    version: 1,
    firstTouch: cookie?.firstTouch ?? null,
    capturedAt: cookie?.capturedAt ?? null,
    method,
  };
}
