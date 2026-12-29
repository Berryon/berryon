import crypto from "node:crypto";
import http from "node:http";
import type { AddressInfo } from "node:net";
import type { AccountGrant, ExchangeResult } from "./account-client";

export const SIGN_IN_TIMEOUT_MS = 10 * 60_000;

const LISTEN_ATTEMPTS = 5;
const CLOSE_GRACE_MS = 1000;
const CODE_PATTERN = /^[\w.~-]{1,512}$/;

type PageKind = "success" | "denied" | "failed" | "invalid";
export type SignInLocale = "en" | "zh";

const PAGE_TEXT: Record<SignInLocale, Record<PageKind, [title: string, detail: string]>> = {
  en: {
    success: ["You are signed in", "You can close this tab and return to Berryon."],
    denied: ["Sign-in was cancelled", "You can close this tab and return to Berryon."],
    failed: ["Sign-in did not finish", "Return to Berryon and try again."],
    invalid: ["This sign-in link is not valid", "Return to Berryon and try again."],
  },
  zh: {
    success: ["登录成功", "可以关闭此页面，返回 Berryon。"],
    denied: ["已取消登录", "可以关闭此页面，返回 Berryon。"],
    failed: ["登录未完成", "请返回 Berryon 重试。"],
    invalid: ["登录链接无效", "请返回 Berryon 重试。"],
  },
};

const PAGE_STATUS: Record<PageKind, number> = {
  success: 200,
  denied: 200,
  failed: 200,
  invalid: 400,
};

function renderPage(locale: SignInLocale, kind: PageKind): string {
  const [title, detail] = PAGE_TEXT[locale][kind];
  return `<!doctype html><html lang="${locale}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Berryon</title><style>:root{color-scheme:light dark}body{margin:0;min-height:100vh;display:grid;place-content:center;text-align:center;font:16px system-ui,sans-serif}h1{font-size:22px;margin:0 0 8px}p{margin:0;opacity:.7}</style></head><body><main><h1>${title}</h1><p>${detail}</p></main></body></html>`;
}

function sendPage(res: http.ServerResponse, locale: SignInLocale, kind: PageKind): void {
  res.writeHead(PAGE_STATUS[kind], {
    "Content-Type": "text/html; charset=utf-8",
    "Content-Security-Policy":
      "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
    "Cache-Control": "no-store",
    "Referrer-Policy": "no-referrer",
    "X-Content-Type-Options": "nosniff",
    Connection: "close",
  });
  res.end(renderPage(locale, kind));
}

async function listen(server: http.Server, pickPort: () => number): Promise<number> {
  for (let attempt = 1; ; attempt++) {
    try {
      await new Promise<void>((resolve, reject) => {
        server.once("error", reject);
        server.listen(pickPort(), "127.0.0.1", () => {
          server.off("error", reject);
          resolve();
        });
      });
      return (server.address() as AddressInfo).port;
    } catch (error) {
      if (attempt >= LISTEN_ATTEMPTS) throw error;
    }
  }
}

function randomValue(): string {
  return crypto.randomBytes(32).toString("base64url");
}

function matches(actual: string, expected: string): boolean {
  const a = Buffer.from(actual);
  const b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export async function connectAccount(options: {
  webOrigin: string;
  deviceName: string;
  platform: string;
  locale: SignInLocale;
  signal: AbortSignal;
  openExternal: (url: string) => Promise<void>;
  exchange: (
    grant: { code: string; verifier: string; deviceName: string; platform: string },
    signal: AbortSignal,
  ) => Promise<ExchangeResult>;
  discard: (grant: AccountGrant) => void;
  timeoutMs?: number;
  pickPort?: () => number;
}): Promise<ExchangeResult> {
  const { deviceName, platform, locale } = options;
  const state = randomValue();
  const verifier = randomValue();
  const stop = new AbortController();
  let host = "";
  let claimed = false;
  let settled = false;
  const outcome = Promise.withResolvers<ExchangeResult>();
  const settle = (result: ExchangeResult) => {
    settled = true;
    outcome.resolve(result);
  };

  async function handle(req: http.IncomingMessage, res: http.ServerResponse): Promise<void> {
    const url = URL.canParse(req.url ?? "", `http://${host}`)
      ? new URL(req.url ?? "", `http://${host}`)
      : null;
    if (req.method !== "GET" || req.headers.host !== host || url?.pathname !== "/callback") {
      res.writeHead(404, { Connection: "close" }).end();
      return;
    }
    const code = url.searchParams.get("code") ?? "";
    const denied = url.searchParams.has("error");
    if (
      claimed ||
      !matches(url.searchParams.get("state") ?? "", state) ||
      (!denied && !CODE_PATTERN.test(code))
    ) {
      sendPage(res, locale, "invalid");
      return;
    }
    claimed = true;
    if (denied) {
      sendPage(res, locale, "denied");
      settle({ ok: false, error: "denied" });
      return;
    }
    const result = await options.exchange({ code, verifier, deviceName, platform }, stop.signal);
    if (settled) {
      if (result.ok) options.discard(result.value);
      sendPage(res, locale, "failed");
      return;
    }
    sendPage(res, locale, result.ok ? "success" : "failed");
    settle(result);
  }

  const server = http.createServer((req, res) => {
    void handle(req, res).catch(() => {
      res.destroy();
      if (claimed) settle({ ok: false, error: "network" });
    });
  });
  const cancel = () => settle({ ok: false, error: null });
  options.signal.addEventListener("abort", cancel, { once: true });
  if (options.signal.aborted) cancel();
  const timer = setTimeout(
    () => settle({ ok: false, error: "timeout" }),
    options.timeoutMs ?? SIGN_IN_TIMEOUT_MS,
  );

  try {
    const port = await listen(server, options.pickPort ?? (() => 0));
    host = `127.0.0.1:${port}`;
    if (!settled) {
      const url = new URL("/desktop/connect", options.webOrigin);
      url.search = new URLSearchParams({
        port: String(port),
        state,
        challenge: crypto.createHash("sha256").update(verifier).digest("base64url"),
        device: deviceName,
        platform,
      }).toString();
      options.openExternal(url.href).catch(() => settle({ ok: false, error: "network" }));
    }
    return await outcome.promise;
  } catch {
    settle({ ok: false, error: "network" });
    return await outcome.promise;
  } finally {
    clearTimeout(timer);
    options.signal.removeEventListener("abort", cancel);
    stop.abort();
    server.close();
    setTimeout(() => server.closeAllConnections(), CLOSE_GRACE_MS).unref();
  }
}
