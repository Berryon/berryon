import type { DesktopSettingsPatch, ProxyMode } from "../shared/types";

const DESKTOP_TOKEN_HEADER = "X-Berryon-Desktop-Token";
const VALID_PROXY_MODES = new Set<ProxyMode>(["system", "direct", "custom"]);
const VALID_PROXY_PROTOCOLS = new Set(["http:", "https:", "socks5:", "socks5h:"]);

export function isAllowedExternalUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === "https:" || parsed.protocol === "mailto:";
  } catch {
    return false;
  }
}

export function isSameDesktopOrigin(targetUrl: string, allowedOrigin: string): boolean {
  try {
    return new URL(targetUrl).origin === new URL(allowedOrigin).origin;
  } catch {
    return false;
  }
}

export function isTrustedIpcSender(
  event: {
    sender: { id: number };
    senderFrame?: { url?: string; parent?: unknown } | null;
  },
  expectedWebContentsId: number | null,
  allowedOrigin: string,
): boolean {
  if (expectedWebContentsId === null || event.sender.id !== expectedWebContentsId) {
    return false;
  }
  const frame = event.senderFrame;
  if (!frame || frame.parent) return false;
  if (!allowedOrigin) return false;
  return isSameDesktopOrigin(frame.url ?? "", allowedOrigin);
}

export function validateDesktopSettingsPatch(input: unknown): DesktopSettingsPatch {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new Error("Invalid desktop settings payload");
  }
  const raw = input as Record<string, unknown>;
  const patch: DesktopSettingsPatch = {};

  if (raw.allowLocalByokUrls !== undefined) {
    if (typeof raw.allowLocalByokUrls !== "boolean") {
      throw new Error("allowLocalByokUrls must be a boolean");
    }
    patch.allowLocalByokUrls = raw.allowLocalByokUrls;
  }

  if (raw.proxyMode !== undefined) {
    if (typeof raw.proxyMode !== "string" || !VALID_PROXY_MODES.has(raw.proxyMode as ProxyMode)) {
      throw new Error("Invalid proxyMode");
    }
    patch.proxyMode = raw.proxyMode as ProxyMode;
  }

  if (raw.customProxyUrl !== undefined) {
    if (typeof raw.customProxyUrl !== "string") {
      throw new Error("customProxyUrl must be a string");
    }
    const trimmed = raw.customProxyUrl.trim();
    if (trimmed) {
      let parsed: URL;
      try {
        parsed = new URL(trimmed);
      } catch {
        throw new Error("customProxyUrl must be a valid URL");
      }
      if (!VALID_PROXY_PROTOCOLS.has(parsed.protocol)) {
        throw new Error("Unsupported proxy protocol");
      }
    }
    patch.customProxyUrl = trimmed;
  }

  if (raw.customDataDir !== undefined) {
    if (typeof raw.customDataDir !== "string") {
      throw new Error("customDataDir must be a string");
    }
    patch.customDataDir = raw.customDataDir.trim();
  }

  return patch;
}

export interface WebRequestSessionLike {
  webRequest: {
    onBeforeSendHeaders(listener: null): void;
    onBeforeSendHeaders(
      filter: { urls: string[] },
      listener:
        | ((
            details: { url: string; requestHeaders: Record<string, string> },
            callback: (response: { requestHeaders?: Record<string, string> }) => void,
          ) => void)
        | null,
    ): void;
  };
}

export function attachDesktopTokenHook(
  session: WebRequestSessionLike,
  origin: string,
  token: string,
): () => void {
  const normalizedOrigin = new URL(origin).origin;
  session.webRequest.onBeforeSendHeaders(
    { urls: [`${normalizedOrigin}/*`] },
    (details, callback) => {
      const requestHeaders = { ...details.requestHeaders };
      if (isSameDesktopOrigin(details.url, normalizedOrigin)) {
        requestHeaders[DESKTOP_TOKEN_HEADER] = token;
      }
      callback({ requestHeaders });
    },
  );

  return () => {
    session.webRequest.onBeforeSendHeaders(null);
  };
}
