import { randomUUID } from "node:crypto";
import type { Context, MiddlewareHandler } from "hono";
import { setSignedCookie } from "hono/cookie";
import { type CookieOptions, parseSigned, serializeSigned } from "hono/utils/cookie";
import { env } from "../env";
import { requestContext } from "./request-context";
import { hashRewardIdentifier } from "./reward-event-service";

export const DEVICE_ID_COOKIE = "berryon_device_id";
export const DEVICE_ID_MAX_AGE_SECONDS = 365 * 24 * 60 * 60;

const UUID_V4_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export type DeviceIdentity = {
  deviceId: string;
  deviceHash: string;
  isNew: boolean;
};

export function getDeviceIdCookieOptions(): CookieOptions {
  return {
    httpOnly: true,
    sameSite: "Lax",
    secure: env.NODE_ENV === "production",
    maxAge: DEVICE_ID_MAX_AGE_SECONDS,
    path: "/",
  };
}

export async function readVerifiedDeviceId(
  headers: Headers | null | undefined,
  secret: string = env.BETTER_AUTH_SECRET,
): Promise<string | null> {
  const cookieHeader = headers?.get("cookie");
  if (!cookieHeader) return null;

  try {
    const signed = await parseSigned(cookieHeader, secret, DEVICE_ID_COOKIE);
    const value = signed[DEVICE_ID_COOKIE];
    if (typeof value !== "string" || !UUID_V4_PATTERN.test(value)) return null;
    return value;
  } catch {
    return null;
  }
}

async function resolveDeviceIdentity(c: Context): Promise<DeviceIdentity> {
  const cached = c.get("deviceIdentity");
  if (cached) return cached;

  const existing = await readVerifiedDeviceId(c.req.raw.headers);
  const deviceId = existing ?? randomUUID();
  const identity: DeviceIdentity = {
    deviceId,
    deviceHash: hashRewardIdentifier(deviceId),
    isNew: existing === null,
  };
  c.set("deviceIdentity", identity);

  const context = requestContext.getStore();
  if (context) {
    context.deviceHash = identity.deviceHash;
  }

  return identity;
}

export async function ensureDeviceIdentity(c: Context): Promise<DeviceIdentity> {
  const identity = await resolveDeviceIdentity(c);
  if (identity.isNew && !c.get("deviceIdentityDeferredCookie")) {
    c.set("deviceIdentityDeferredCookie", true);
    await setSignedCookie(
      c,
      DEVICE_ID_COOKIE,
      identity.deviceId,
      env.BETTER_AUTH_SECRET,
      getDeviceIdCookieOptions(),
    );
  }
  return identity;
}

function appendSetCookieToResponse(c: Context, cookieHeader: string): void {
  try {
    c.res.headers.append("set-cookie", cookieHeader);
  } catch {
    const headers = new Headers(c.res.headers);
    headers.append("set-cookie", cookieHeader);
    c.res = new Response(c.res.body, {
      status: c.res.status,
      statusText: c.res.statusText,
      headers,
    });
  }
}

export function deviceIdentityMiddleware(): MiddlewareHandler {
  return async (c, next) => {
    if (c.req.method === "OPTIONS" || c.req.path.startsWith("/api/webhooks/")) {
      return next();
    }
    c.set("deviceIdentityDeferredCookie", true);
    const identity = await resolveDeviceIdentity(c);
    await next();
    if (identity.isNew && c.res) {
      const serialized = await serializeSigned(
        DEVICE_ID_COOKIE,
        identity.deviceId,
        env.BETTER_AUTH_SECRET,
        getDeviceIdCookieOptions(),
      );
      appendSetCookieToResponse(c, serialized);
    }
  };
}

declare module "hono" {
  interface ContextVariableMap {
    deviceIdentity?: DeviceIdentity;
    deviceIdentityDeferredCookie?: boolean;
  }
}
