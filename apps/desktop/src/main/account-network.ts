import type { ClientRequest, ProxyConfig } from "electron";
import type { DesktopConfig } from "../shared/types";
import type { AccountFetch } from "./account-client";

const MAX_BODY_BYTES = 1024 * 1024;

export interface AccountProxy {
  config: ProxyConfig;
  credentials?: { username: string; password: string };
}

export function resolveAccountProxy(
  config: Pick<DesktopConfig, "proxyMode" | "customProxyUrl">,
): AccountProxy {
  if (config.proxyMode === "system") return { config: { mode: "system" } };
  if (config.proxyMode === "direct" || !config.customProxyUrl)
    return { config: { mode: "direct" } };
  const url = new URL(config.customProxyUrl);
  const scheme = url.protocol === "socks5h:" ? "socks5:" : url.protocol;
  return {
    config: { mode: "fixed_servers", proxyRules: `${scheme}//${url.host}` },
    ...(url.username
      ? {
          credentials: {
            username: decodeURIComponent(url.username),
            password: decodeURIComponent(url.password),
          },
        }
      : {}),
  };
}

export function createAccountFetch(
  open: (options: {
    url: string;
    method: string;
    redirect: "error";
    cache: "no-store";
  }) => ClientRequest,
  credentials?: AccountProxy["credentials"],
): AccountFetch {
  return (url, init) =>
    new Promise((resolve, reject) => {
      if (init.signal.aborted) {
        reject(new Error("Request cancelled"));
        return;
      }
      const request = open({ url, method: init.method, redirect: "error", cache: "no-store" });
      const abort = () => {
        reject(new Error("Request cancelled"));
        request.abort();
      };
      const fail = () => {
        init.signal.removeEventListener("abort", abort);
        reject(new Error("Request failed"));
      };
      init.signal.addEventListener("abort", abort, { once: true });
      for (const [name, value] of Object.entries(init.headers)) request.setHeader(name, value);

      let offered = false;
      request.on("login", (auth, answer) => {
        if (!auth.isProxy || !credentials || offered) {
          answer();
          return;
        }
        offered = true;
        answer(credentials.username, credentials.password);
      });
      request.on("error", fail);
      request.on("response", (response) => {
        const chunks: Buffer[] = [];
        let size = 0;
        response.on("data", (chunk) => {
          size += chunk.length;
          if (size > MAX_BODY_BYTES) {
            fail();
            request.abort();
            return;
          }
          chunks.push(chunk);
        });
        response.on("error", fail);
        response.on("aborted", fail);
        response.on("end", () => {
          init.signal.removeEventListener("abort", abort);
          resolve({ status: response.statusCode, body: Buffer.concat(chunks).toString("utf8") });
        });
      });
      request.end(init.body);
    });
}
