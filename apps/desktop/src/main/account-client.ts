import type { DesktopAccountError, DesktopAccountUser } from "../shared/types";
import { parseAccountUser } from "./config";

export interface AccountRequest {
  method: "GET" | "POST";
  headers: Record<string, string>;
  body?: string;
  signal: AbortSignal;
}

export type AccountFetch = (
  url: string,
  init: AccountRequest,
) => Promise<{ status: number; body: string }>;

export interface AccountGrant {
  token: string;
  user: DesktopAccountUser;
}

export type ExchangeResult =
  | { ok: true; value: AccountGrant }
  | { ok: false; error: DesktopAccountError | null };

export type CheckResult =
  | { ok: true; user: DesktopAccountUser; balanceMicroUsd: number | null }
  | { ok: false; reason: "rejected" | "outdated" | "unavailable" };

export interface AccountClient {
  exchange(
    grant: { code: string; verifier: string; deviceName: string; platform: string },
    signal: AbortSignal,
  ): Promise<ExchangeResult>;
  me(token: string): Promise<CheckResult>;
  signOut(token: string): Promise<void>;
}

const REQUEST_TIMEOUT_MS = 15_000;
const SIGN_OUT_TIMEOUT_MS = 5_000;
const RETRYABLE_CLIENT_ERRORS = new Set([408, 425, 429]);

interface Reply {
  status: number;
  code: string | null;
  data: Record<string, unknown> | null;
}

function parseReply(status: number, body: string): Reply {
  try {
    const { success, data, error } = JSON.parse(body) as {
      success?: unknown;
      data?: Record<string, unknown>;
      error?: { code?: unknown };
    };
    return {
      status,
      code: typeof error?.code === "string" ? error.code : null,
      data: status === 200 && success === true && data ? data : null,
    };
  } catch {
    return { status, code: null, data: null };
  }
}

export function createAccountClient(options: {
  apiOrigin: string;
  appVersion: string;
  fetch: AccountFetch;
  timeoutMs?: number;
}): AccountClient {
  const timeoutMs = options.timeoutMs ?? REQUEST_TIMEOUT_MS;

  async function call(
    route: string,
    request: { method: "GET" | "POST"; token?: string; json?: unknown; signal: AbortSignal },
  ): Promise<Reply | null> {
    try {
      const { status, body } = await options.fetch(
        `${options.apiOrigin}/api/_cloud/desktop${route}`,
        {
          method: request.method,
          headers: {
            Accept: "application/json",
            "X-Berryon-Desktop-Version": options.appVersion,
            ...(request.token ? { Authorization: `Bearer ${request.token}` } : {}),
            ...(request.json ? { "Content-Type": "application/json" } : {}),
          },
          ...(request.json ? { body: JSON.stringify(request.json) } : {}),
          signal: request.signal,
        },
      );
      return parseReply(status, body);
    } catch {
      return null;
    }
  }

  return {
    async exchange(grant, signal) {
      const reply = await call("/token", {
        method: "POST",
        json: grant,
        signal: AbortSignal.any([signal, AbortSignal.timeout(timeoutMs)]),
      });
      const token = reply?.data?.token;
      const user = parseAccountUser(reply?.data?.user);
      if (typeof token === "string" && /^[\x21-\x7e]+$/.test(token) && user)
        return { ok: true, value: { token, user } };
      if (reply?.status === 426) return { ok: false, error: "client_outdated" };
      const refused =
        reply &&
        reply.status >= 400 &&
        reply.status < 500 &&
        !RETRYABLE_CLIENT_ERRORS.has(reply.status);
      return { ok: false, error: refused ? "denied" : "network" };
    },
    async me(token) {
      const reply = await call("/me", {
        method: "GET",
        token,
        signal: AbortSignal.timeout(timeoutMs),
      });
      const user = parseAccountUser(reply?.data?.user);
      if (reply && user) {
        const balance = reply.data?.balanceMicroUsd;
        return {
          ok: true,
          user,
          balanceMicroUsd: Number.isFinite(balance) ? (balance as number) : null,
        };
      }
      if (
        (reply?.status === 401 && reply.code === "DESKTOP_TOKEN_INVALID") ||
        (reply?.status === 403 && reply.code === "ACCOUNT_BLOCKED")
      )
        return { ok: false, reason: "rejected" };
      return { ok: false, reason: reply?.status === 426 ? "outdated" : "unavailable" };
    },
    async signOut(token) {
      await call("/sign-out", {
        method: "POST",
        token,
        signal: AbortSignal.timeout(Math.min(timeoutMs, SIGN_OUT_TIMEOUT_MS)),
      });
    },
  };
}
