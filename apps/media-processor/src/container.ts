import { Container, ContainerProxy } from "@cloudflare/containers";

import { matchesHostAllowlist, parseHostAllowlist } from "./policy.js";
import { handleR2BridgeRequest } from "./r2-bridge.js";

export class MediaProcessorContainer extends Container<Env> {
  defaultPort = 8080;
  sleepAfter = "10m";
  enableInternet = true;
  interceptHttps = true;
}

MediaProcessorContainer.outboundByHost = {
  "media.r2": async (request, env) => handleR2BridgeRequest(request, env),
};

MediaProcessorContainer.outbound = async (request, env) => {
  const url = new URL(request.url);
  const hosts = parseHostAllowlist(env.MEDIA_SOURCE_ALLOWLIST);
  if (
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    url.port ||
    !matchesHostAllowlist(url.hostname, hosts)
  ) {
    return new Response("source host is not allowlisted", { status: 403 });
  }
  return fetch(request);
};

export { ContainerProxy };
