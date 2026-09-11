import { randomUUID } from "node:crypto";
import { env } from "../env";

const TURNSTILE_SITEVERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";
const TURNSTILE_SITEVERIFY_TIMEOUT_MS = 3_000;
const TURNSTILE_SITEVERIFY_ATTEMPTS = 2;

type TurnstileFailureReason = "not_configured" | "hostname_mismatch" | "action_mismatch";

type TurnstileSiteverifyResponse = {
  success?: boolean;
  hostname?: string;
  action?: string;
  challenge_ts?: string;
  "error-codes"?: string[];
};

function getExpectedHostnames(): Set<string> {
  if (env.ALLOWED_ORIGINS) {
    return new Set(env.ALLOWED_ORIGINS.map((origin) => new URL(origin).hostname));
  }
  const hostnames = new Set(
    (env.TURNSTILE_EXPECTED_HOSTNAME ?? "")
      .split(",")
      .map((hostname) => hostname.trim().toLowerCase())
      .filter(Boolean),
  );
  hostnames.add(new URL(env.FRONTEND_URL).hostname.toLowerCase());
  hostnames.add(new URL(env.MARKETING_URL).hostname.toLowerCase());
  return hostnames;
}

export type VerifyTurnstileTokenInput = {
  token: string;
  remoteIp?: string;
  expectedAction?: string;
  forceEnabled?: true;
};

export type VerifyTurnstileTokenResult = {
  enabled: boolean;
  success: boolean;
  reason?: TurnstileFailureReason;
  hostname?: string;
  action?: string;
  challengeTs?: string;
  errorCodes?: string[];
};

function resultFromSiteverifyResponse(
  response: TurnstileSiteverifyResponse,
): VerifyTurnstileTokenResult {
  const result: VerifyTurnstileTokenResult = {
    enabled: true,
    success: response.success === true,
  };

  if (response.hostname) {
    result.hostname = response.hostname;
  }
  if (response.action) {
    result.action = response.action;
  }
  if (response.challenge_ts) {
    result.challengeTs = response.challenge_ts;
  }
  if (response["error-codes"]) {
    result.errorCodes = response["error-codes"];
  }

  return result;
}

async function requestSiteverify(body: FormData): Promise<TurnstileSiteverifyResponse | null> {
  for (let attempt = 0; attempt < TURNSTILE_SITEVERIFY_ATTEMPTS; attempt += 1) {
    try {
      const response = await fetch(TURNSTILE_SITEVERIFY_URL, {
        method: "POST",
        body,
        signal: AbortSignal.timeout(TURNSTILE_SITEVERIFY_TIMEOUT_MS),
      });
      if (response.ok) {
        const siteverify = (await response.json()) as TurnstileSiteverifyResponse;
        if (!siteverify["error-codes"]?.includes("internal-error")) {
          return siteverify;
        }
        if (attempt === TURNSTILE_SITEVERIFY_ATTEMPTS - 1) {
          return siteverify;
        }
      }
    } catch {
      // Retry transport errors and invalid JSON with the same idempotency key.
    }
  }

  return null;
}

export async function verifyTurnstileToken({
  token,
  remoteIp,
  expectedAction,
  forceEnabled,
}: VerifyTurnstileTokenInput): Promise<VerifyTurnstileTokenResult> {
  if (!env.TURNSTILE_SECRET_KEY) {
    if (forceEnabled && env.NODE_ENV === "production") {
      return {
        enabled: true,
        success: false,
        reason: "not_configured",
      };
    }

    return {
      enabled: false,
      success: true,
    };
  }

  const body = new FormData();
  body.set("secret", env.TURNSTILE_SECRET_KEY);
  body.set("response", token);
  body.set("idempotency_key", randomUUID());

  if (remoteIp) {
    body.set("remoteip", remoteIp);
  }

  const siteverify = await requestSiteverify(body);
  if (!siteverify) {
    return {
      enabled: true,
      success: false,
      errorCodes: ["internal-error"],
    };
  }

  const result = resultFromSiteverifyResponse(siteverify);
  if (!result.success) {
    return result;
  }

  if (!getExpectedHostnames().has(siteverify.hostname?.toLowerCase() ?? "")) {
    return {
      enabled: true,
      success: false,
      reason: "hostname_mismatch",
      ...(siteverify.hostname ? { hostname: siteverify.hostname } : {}),
    };
  }

  if (expectedAction && siteverify.action !== expectedAction) {
    return {
      enabled: true,
      success: false,
      reason: "action_mismatch",
      ...(siteverify.action ? { action: siteverify.action } : {}),
    };
  }

  return result;
}
