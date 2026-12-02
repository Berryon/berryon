import { hcWithType } from "@repo/api/client";
import {
  SIGNUP_ATTRIBUTION_MAX_AGE_SECONDS,
  SIGNUP_FIRST_TOUCH_HEADER,
  type SignupFirstTouch,
  signupFirstTouchSchema,
} from "@repo/shared";
import { stripLocaleFromPath } from "../../marketing/lib/i18n";

const STORAGE_KEY = "berryon:signup-first-touch";
const MAX_AGE_MS = SIGNUP_ATTRIBUTION_MAX_AGE_SECONDS * 1000;
const PRIVATE_PATH =
  /^\/(app\/.+|api|login|register|oauth-callback|review|projects?|canvas|brand-kits|brand-setup|assets|moodboards|admin|settings|dev|welcome|u|explore)(\/|$)/;
const AUTH_PATHS = new Set([
  "/api/auth/sign-in/social",
  "/api/auth/sign-in/email-otp",
  "/api/auth/one-tap/callback",
]);
const REFERRER_SOURCES: Record<string, SignupFirstTouch["source"]> = {
  "google.com": "google",
  "www.google.com": "google",
  "bing.com": "bing",
  "www.bing.com": "bing",
  "duckduckgo.com": "duckduckgo",
  "chatgpt.com": "chatgpt",
  "chat.openai.com": "chatgpt",
  "perplexity.ai": "perplexity",
  "www.perplexity.ai": "perplexity",
  "claude.ai": "claude",
  "gemini.google.com": "gemini",
  "copilot.microsoft.com": "copilot",
  "x.com": "x",
  "www.x.com": "x",
  "t.co": "x",
  "twitter.com": "x",
  "www.twitter.com": "x",
  "xiaohongshu.com": "xiaohongshu",
  "www.xiaohongshu.com": "xiaohongshu",
  "xhslink.com": "xiaohongshu",
  "xhslink.cn": "xiaohongshu",
};

let remembered: { firstTouch: SignupFirstTouch; observedAt: number } | null = null;
let captured: SignupFirstTouch | null = null;
let pendingCapture: Promise<void> | null = null;

function getStorage(): Storage | null {
  if (typeof window === "undefined") return null;
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

export function parseSignupFirstTouch({ url, referrer }: { url: string; referrer: string }) {
  let landing: URL;
  try {
    landing = new URL(url);
  } catch {
    return null;
  }
  const path = stripLocaleFromPath(landing.pathname);
  if (!/^https?:$/.test(landing.protocol) || PRIVATE_PATH.test(path)) return null;

  let source: SignupFirstTouch["source"] = "direct";
  let medium: SignupFirstTouch["medium"] = "direct";
  if (referrer) {
    try {
      const referred = new URL(referrer);
      if (!/^https?:$/.test(referred.protocol)) throw new Error("Invalid referrer protocol");
      const host = referred.hostname;
      if (host === landing.hostname || host === "berryon.ai" || host.endsWith(".berryon.ai")) {
        return null;
      }
      source = REFERRER_SOURCES[host] ?? "unknown";
      medium = "referral";
      if (["google", "bing", "duckduckgo"].includes(source)) medium = "organic";
      if (["x", "xiaohongshu"].includes(source)) medium = "organic_social";
    } catch {
      source = "unknown";
      medium = "unknown";
    }
  }

  const params = landing.searchParams;
  const utmSource = signupFirstTouchSchema.shape.utmSource.safeParse(params.get("utm_source"));
  const utmMedium = signupFirstTouchSchema.shape.utmMedium.safeParse(params.get("utm_medium"));
  const utmCampaign = signupFirstTouchSchema.shape.utmCampaign.safeParse(
    params.get("utm_campaign"),
  );
  const utmContent = signupFirstTouchSchema.shape.utmContent.safeParse(params.get("utm_content"));
  if ([...params.keys()].some((key) => key.startsWith("utm_"))) {
    source = "unknown";
    medium = "unknown";
    if (
      utmSource.success &&
      utmSource.data &&
      utmMedium.success &&
      utmMedium.data &&
      utmCampaign.success &&
      utmContent.success &&
      ![...params.keys()].some(
        (key) =>
          key.startsWith("utm_") &&
          !["utm_source", "utm_medium", "utm_campaign", "utm_content"].includes(key),
      )
    ) {
      source = utmSource.data;
      medium = utmMedium.data;
    }
  }

  const landingPath = signupFirstTouchSchema.shape.landingPath.safeParse(path);
  return {
    landingPath: landingPath.success ? landingPath.data : null,
    source,
    medium,
    utmSource: utmSource.success ? utmSource.data : "unknown",
    utmMedium: utmMedium.success ? utmMedium.data : "unknown",
    utmCampaign: utmCampaign.success ? utmCampaign.data : null,
    utmContent: utmContent.success ? utmContent.data : null,
  } satisfies SignupFirstTouch;
}

function getFirstTouch(storage = getStorage(), now = Date.now()): SignupFirstTouch | null {
  if (remembered && now - remembered.observedAt < MAX_AGE_MS && now >= remembered.observedAt) {
    return remembered.firstTouch;
  }
  remembered = null;
  captured = null;
  try {
    const stored = JSON.parse(storage?.getItem(STORAGE_KEY) ?? "null");
    const firstTouch = signupFirstTouchSchema.safeParse(stored?.firstTouch);
    if (
      firstTouch.success &&
      typeof stored.observedAt === "number" &&
      stored.observedAt <= now &&
      now - stored.observedAt < MAX_AGE_MS
    ) {
      remembered = { firstTouch: firstTouch.data, observedAt: stored.observedAt };
      return remembered.firstTouch;
    }
    storage?.removeItem(STORAGE_KEY);
  } catch {
    // Optional storage must not interrupt authentication.
  }
  return null;
}

export function rememberSignupFirstTouch(
  landing: { url: string; referrer: string },
  storage = getStorage(),
  now = Date.now(),
) {
  const first = getFirstTouch(storage, now);
  if (first) return first;
  const firstTouch = parseSignupFirstTouch(landing);
  if (!firstTouch) return null;
  remembered = { firstTouch, observedAt: now };
  try {
    storage?.setItem(STORAGE_KEY, JSON.stringify(remembered));
  } catch {
    // Memory keeps the first touch stable when persistence is blocked.
  }
  return firstTouch;
}

export async function captureSignupAttributionForAuthRequest(
  request: { url: string | URL; method: string; headers?: Headers },
  apiUrl: string,
) {
  const pathname = new URL(request.url, apiUrl || "http://localhost").pathname;
  if (request.method.toUpperCase() !== "POST" || !AUTH_PATHS.has(pathname)) return;
  const firstTouch = getFirstTouch();
  if (!firstTouch || captured === firstTouch) return;
  if (pathname === "/api/auth/sign-in/social") {
    request.headers?.set(SIGNUP_FIRST_TOUCH_HEADER, JSON.stringify(firstTouch));
    return;
  }
  if (!pendingCapture) {
    pendingCapture = (async () => {
      const controller = new AbortController();
      let timeout: ReturnType<typeof setTimeout> | undefined;
      try {
        const api = hcWithType(apiUrl, {
          fetch: (input: RequestInfo | URL, init?: RequestInit) =>
            fetch(input, { ...init, credentials: "include" }),
        });
        const success = await Promise.race([
          api.api["registration-attribution"].capture
            .$post({ json: { firstTouch } }, { init: { signal: controller.signal } })
            .then((response) => response.ok),
          new Promise<boolean>((resolve) => {
            timeout = setTimeout(() => {
              controller.abort();
              resolve(false);
            }, 2000);
          }),
        ]);
        if (success) captured = firstTouch;
      } catch {
        // Attribution failure is retried on a later auth attempt; login continues.
      } finally {
        clearTimeout(timeout);
      }
    })().finally(() => {
      pendingCapture = null;
    });
  }
  await pendingCapture;
}
