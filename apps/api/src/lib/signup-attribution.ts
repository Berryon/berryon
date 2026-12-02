import {
  SIGNUP_ATTRIBUTION_MAX_AGE_SECONDS,
  SIGNUP_FIRST_TOUCH_HEADER,
  type SignupAttribution,
  type SignupAttributionCookie,
  signupAttributionCookieSchema,
  signupFirstTouchSchema,
} from "@repo/shared";
import { type CookieOptions, parseSigned, serializeSigned } from "hono/utils/cookie";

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

/** Capture first touch on the OAuth response that already sets the state cookie. */
export async function googleFirstTouchCookie(headers: Headers | undefined, secret: string) {
  const claim = headers?.get(SIGNUP_FIRST_TOUCH_HEADER);
  if (!claim || (await readSignupAttributionCookie(headers, secret))) return null;
  try {
    const firstTouch = signupFirstTouchSchema.parse(JSON.parse(claim));
    return await serializeSigned(
      SIGNUP_ATTRIBUTION_COOKIE,
      JSON.stringify({
        firstTouch,
        capturedAt: new Date().toISOString(),
      }),
      secret,
      getSignupAttributionCookieOptions(),
    );
  } catch {
    return null;
  }
}

export function resolveOAuthCallbackProvider(
  context: {
    path?: string;
    params?: Record<string, unknown>;
    request?: Request;
  } | null,
): string | null {
  if (!context?.path) return null;
  if (context.path === "/callback/:id") {
    const paramId = context.params?.id;
    if (typeof paramId === "string" && paramId) return paramId;
    if (context.request?.url) {
      const match = new URL(context.request.url).pathname.match(/\/callback\/([^/]+)$/);
      if (match?.[1]) return match[1];
    }
    return null;
  }
  const match = context.path.match(/^\/callback\/([^/]+)$/);
  return match?.[1] ?? null;
}

export async function getSignupAttributionForCreation(
  context: {
    path?: string;
    params?: Record<string, unknown>;
    body?: { provider?: unknown };
    headers?: Headers;
    request?: Request;
  } | null,
  secret: string,
): Promise<SignupAttribution | null> {
  let method: SignupAttribution["method"];
  const callbackProvider = resolveOAuthCallbackProvider(context);
  if (callbackProvider === "google") {
    method = "google_oauth";
  } else if (callbackProvider === "discord") {
    method = "discord_oauth";
  } else {
    switch (context?.path) {
      case "/one-tap/callback":
        method = "google_one_tap";
        break;
      case "/sign-in/email-otp":
        method = "email_otp";
        break;
      case "/sign-in/social": {
        const provider = context.body?.provider;
        if (provider === "google") {
          method = "google_oauth";
        } else if (provider === "discord") {
          method = "discord_oauth";
        } else {
          method = "unknown";
        }
        break;
      }
      default:
        return null;
    }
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
