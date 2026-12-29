import { BlockList, isIP } from "node:net";
import { env } from "../../env";
import { providerKeysBlocked } from "../../lib/desktop-cloud-session";
import { appLogger } from "../../lib/logger";

const OFFICIAL_DEEPSEEK_WEB_RESEARCH_HOST = "api.deepseek.com";
const customBaseUrlWarning = { warned: false };

const privateAddresses = new BlockList();
for (const [address, prefix] of [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.0.2.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["198.51.100.0", 24],
  ["203.0.113.0", 24],
  ["224.0.0.0", 4],
  ["240.0.0.0", 4],
] as const) {
  privateAddresses.addSubnet(address, prefix, "ipv4");
}
for (const [address, prefix] of [
  ["::", 96],
  ["::1", 128],
  ["fc00::", 7],
  ["fe80::", 10],
  ["ff00::", 8],
  ["2001:db8::", 32],
  // NAT64 and 6to4 embed IPv4 destinations, including private addresses.
  ["64:ff9b::", 96],
  ["2002::", 16],
] as const) {
  privateAddresses.addSubnet(address, prefix, "ipv6");
}

export function isOfficialDeepSeekWebResearchHost(baseUrl: string | undefined): boolean {
  if (!baseUrl?.trim()) return true;
  try {
    return deepSeekHost(baseUrl) === OFFICIAL_DEEPSEEK_WEB_RESEARCH_HOST;
  } catch {
    return false;
  }
}

function deepSeekHost(baseUrl: string): string {
  return new URL(baseUrl).hostname.toLowerCase().replace(/\.$/, "");
}

/** Search and Fetch stay pinned to api.deepseek.com, so a custom model host cannot enable them. */
export function isAgentWebResearchEnabled(config: { apiKey?: string; baseUrl?: string }): boolean {
  return (
    !providerKeysBlocked() &&
    Boolean(config.apiKey) &&
    isOfficialDeepSeekWebResearchHost(config.baseUrl)
  );
}

export function includeAgentWebResearch(
  config: { apiKey?: string; baseUrl?: string } = {
    apiKey: providerKeysBlocked() ? undefined : env.DEEPSEEK_API_KEY,
    baseUrl: env.DEEPSEEK_BASE_URL,
  },
  warning: { warned: boolean } = customBaseUrlWarning,
): boolean {
  if (config.baseUrl && !isOfficialDeepSeekWebResearchHost(config.baseUrl) && !warning.warned) {
    warning.warned = true;
    let deepseekBaseHost = "invalid";
    try {
      deepseekBaseHost = deepSeekHost(config.baseUrl);
    } catch {
      deepseekBaseHost = "invalid";
    }
    appLogger.warn(
      { deepseekBaseHost },
      "Agent web research is disabled because DEEPSEEK_BASE_URL does not use the official api.deepseek.com host. " +
        "web_search and web_fetch call https://api.deepseek.com/v1/tools/ only.",
    );
  }
  return isAgentWebResearchEnabled(config);
}

// Startup warning: this module loads with the API agent route, before the first chat.
includeAgentWebResearch();

// These URLs are sent to DeepSeek, never fetched by the Berryon API itself.
export function isPublicWebUrl(value: string): boolean {
  try {
    const url = new URL(value);
    if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) return false;
    const host = url.hostname
      .toLowerCase()
      .replace(/\.$/, "")
      .replace(/^\[|\]$/g, "");
    const version = isIP(host);
    if (version) {
      if (privateAddresses.check(host, version === 6 ? "ipv6" : "ipv4")) return false;
    } else if (
      !host.includes(".") ||
      /(?:^|\.)(?:localhost|local|internal|lan|invalid|test|onion)$/.test(host) ||
      host.endsWith(".home.arpa")
    ) {
      return false;
    }
    return ![...url.searchParams.keys()].some((key) =>
      /^(?:x-amz-.+|x-goog-.+|awsaccesskeyid|access_token|token|api[_-]?key|authorization|auth|password|secret|signature|sig)$/i.test(
        key,
      ),
    );
  } catch {
    return false;
  }
}

export async function readWebResponseJson(response: Response): Promise<unknown> {
  if (!response.body) throw new Error("Missing web response");
  const chunks: Uint8Array[] = [];
  let bytes = 0;
  for await (const chunk of response.body) {
    bytes += chunk.byteLength;
    if (bytes > 1_000_000) throw new Error("Oversized web response");
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}
