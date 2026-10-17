import { BlockList, isIP } from "node:net";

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
] as const) {
  privateAddresses.addSubnet(address, prefix, "ipv6");
}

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
