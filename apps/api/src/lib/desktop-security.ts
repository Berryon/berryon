import crypto from "node:crypto";
import type { MiddlewareHandler } from "hono";

export const DESKTOP_TOKEN_HEADER = "x-berryon-desktop-token";
export const MIN_DESKTOP_TOKEN_LENGTH = 16;

const LOOPBACK_HOSTS = new Set(["127.0.0.1", "localhost", "[::1]"]);

export function isDesktopMode(sourceEnv: NodeJS.ProcessEnv = process.env): boolean {
  const value = sourceEnv.DESKTOP_MODE?.trim().toLowerCase();
  return value === "true" || value === "1";
}

export function isLocalByokUrlsAllowed(sourceEnv: NodeJS.ProcessEnv = process.env): boolean {
  if (!isDesktopMode(sourceEnv)) return false;
  const value = sourceEnv.ALLOW_LOCAL_BYOK_URLS?.trim().toLowerCase();
  return value === "true" || value === "1";
}

export function isLoopbackHostHeader(hostHeader: string | undefined): boolean {
  if (!hostHeader) return false;
  try {
    const parsed = new URL(`http://${hostHeader.trim().toLowerCase()}`);
    return LOOPBACK_HOSTS.has(parsed.hostname);
  } catch {
    return false;
  }
}

function timingSafeEquals(actual: string, expected: string): boolean {
  const a = Buffer.from(actual);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function createDesktopSecurityMiddleware(
  sourceEnv: NodeJS.ProcessEnv = process.env,
): MiddlewareHandler {
  return async (c, next) => {
    const expectedToken = sourceEnv.DESKTOP_AUTH_TOKEN?.trim();
    if (!expectedToken) {
      if (isDesktopMode(sourceEnv)) {
        return c.json(
          {
            success: false,
            error: {
              message: "Desktop security token is not configured",
              code: "DESKTOP_TOKEN_REQUIRED",
            },
          },
          403,
        );
      }
      return next();
    }

    if (isDesktopMode(sourceEnv) && expectedToken.length < MIN_DESKTOP_TOKEN_LENGTH) {
      return c.json(
        {
          success: false,
          error: {
            message: "Desktop security token is too short",
            code: "DESKTOP_TOKEN_REQUIRED",
          },
        },
        403,
      );
    }

    const host = c.req.header("host");
    if (!isLoopbackHostHeader(host)) {
      return c.json(
        { success: false, error: { message: "Forbidden host", code: "FORBIDDEN_HOST" } },
        403,
      );
    }

    const provided = c.req.header(DESKTOP_TOKEN_HEADER)?.trim() ?? "";
    if (!provided || !timingSafeEquals(provided, expectedToken)) {
      return c.json(
        {
          success: false,
          error: { message: "Missing or invalid desktop token", code: "DESKTOP_TOKEN_REQUIRED" },
        },
        403,
      );
    }

    return next();
  };
}
