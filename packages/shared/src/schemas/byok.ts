import { z } from "zod";

export const BYOK_PROVIDER_IDS = ["apimart", "fal", "anthropic", "deepseek", "openai"] as const;
export const byokProviderIdSchema = z.enum(BYOK_PROVIDER_IDS);
export type ByokProviderId = z.infer<typeof byokProviderIdSchema>;

const INTERNAL_HOSTNAMES = new Set([
  "localhost",
  "s3",
  "minio",
  "postgres",
  "postgresql",
  "api",
  "worker",
  "web",
  "redis",
  "caddy",
]);

function isPrivateOrReservedIpv4Octets(a: number, b: number, c: number, d: number): boolean {
  if ([a, b, c, d].some((octet) => !Number.isInteger(octet) || octet < 0 || octet > 255)) {
    return true;
  }
  if (a === 0 || a === 10 || a === 127 || a >= 224) return true;
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT 100.64.0.0/10
  if (a === 169 && b === 254) return true; // Link-local / cloud metadata 169.254.0.0/16
  if (a === 172 && b >= 16 && b <= 31) return true; // RFC1918 172.16.0.0/12
  if (a === 192 && b === 168) return true; // RFC1918 192.168.0.0/16
  return false;
}

function parseIpv4(host: string): [number, number, number, number] | null {
  if (!/^\d{1,3}(\.\d{1,3}){3}$/.test(host)) return null;
  const parts = host.split(".").map(Number);
  if (parts.length !== 4 || parts.some((octet) => octet < 0 || octet > 255)) return null;
  return [parts[0]!, parts[1]!, parts[2]!, parts[3]!];
}

function parseIpv6Groups(host: string): number[] | null {
  let working = host;
  const ipv4TailMatch = working.match(/:(\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})$/);
  let tailGroups: number[] = [];
  if (ipv4TailMatch) {
    const octets = parseIpv4(ipv4TailMatch[1]!);
    if (!octets) return null;
    tailGroups = [(octets[0] << 8) | octets[1], (octets[2] << 8) | octets[3]];
    working = working.slice(0, working.length - ipv4TailMatch[1]!.length);
    if (working.endsWith(":") && !working.endsWith("::")) {
      working = working.slice(0, -1);
    }
  }

  const doubleColonParts = working.split("::");
  if (doubleColonParts.length > 2) return null;

  const parseSegment = (segment: string): number[] | null => {
    if (!segment) return [];
    const items = segment.split(":");
    const out: number[] = [];
    for (const item of items) {
      if (!/^[0-9a-f]{1,4}$/i.test(item)) return null;
      out.push(Number.parseInt(item, 16));
    }
    return out;
  };

  if (doubleColonParts.length === 1) {
    const groups = parseSegment(doubleColonParts[0]!);
    if (!groups) return null;
    const combined = [...groups, ...tailGroups];
    return combined.length === 8 ? combined : null;
  }

  const head = parseSegment(doubleColonParts[0]!);
  const tail = parseSegment(doubleColonParts[1]!);
  if (!head || !tail) return null;
  const missing = 8 - (head.length + tail.length + tailGroups.length);
  if (missing < 1) return null;
  return [...head, ...new Array<number>(missing).fill(0), ...tail, ...tailGroups];
}

function isPrivateOrReservedIpv6(host: string): boolean {
  const groups = parseIpv6Groups(host);
  if (!groups) return true;

  // ::/96 (covers ::, ::1, and IPv4-compatible IPv6)
  if (groups.slice(0, 6).every((g) => g === 0)) return true;

  // ::ffff:0:0/96 (IPv4-mapped IPv6 — block unconditionally, matching server SSRF rules)
  if (groups.slice(0, 5).every((g) => g === 0) && groups[5] === 0xffff) return true;

  // ::ffff:0:0:0/96 (RFC 2765 IPv4-translated SIIT)
  if (groups.slice(0, 4).every((g) => g === 0) && groups[4] === 0xffff && groups[5] === 0) {
    return true;
  }

  // 64:ff9b::/96 (RFC 6052 well-known NAT64) and 64:ff9b:1::/48 (RFC 8215 local-use NAT64)
  if (groups[0] === 0x0064 && groups[1] === 0xff9b) {
    if (groups.slice(2, 6).every((g) => g === 0)) return true;
    if (groups[2] === 1) return true;
  }

  // 100::/64 (RFC 6666 Discard-Only)
  if (groups[0] === 0x0100 && groups.slice(1, 4).every((g) => g === 0)) return true;

  // 2001::/32 (RFC 4380 Teredo) and 2001:db8::/32 (RFC 3849 Documentation)
  if (groups[0] === 0x2001 && (groups[1] === 0x0000 || groups[1] === 0x0db8)) return true;

  // 2002::/16 (RFC 3056 6to4)
  if (groups[0] === 0x2002) return true;

  const first = groups[0]!;
  if ((first & 0xfe00) === 0xfc00) return true; // fc00::/7 ULA
  if ((first & 0xffc0) === 0xfe80) return true; // fe80::/10 link-local
  if ((first & 0xffc0) === 0xfec0) return true; // fec0::/10 RFC 3879 site-local
  if ((first & 0xff00) === 0xff00) return true; // ff00::/8 multicast
  return false;
}

export interface SafeByokUrlOptions {
  allowHttp?: boolean;
  allowLoopback?: boolean;
}

const LOOPBACK_ONLY_HOSTS = new Set(["localhost", "127.0.0.1", "::1"]);

function isLoopbackOnlyHost(host: string): boolean {
  if (LOOPBACK_ONLY_HOSTS.has(host)) return true;
  const ipv4 = parseIpv4(host);
  return Boolean(ipv4 && ipv4[0] === 127);
}

export type SafeByokUrlValidation = { valid: true; url: string } | { valid: false; reason: string };

/**
 * Validates that a user-supplied BYOK base URL targets a public external host
 * and cannot probe loopback, RFC1918 private networks, cloud metadata, or Docker internal services.
 */
export function validateSafeByokUrl(
  rawUrl: string,
  options: SafeByokUrlOptions = {},
): SafeByokUrlValidation {
  const trimmed = rawUrl.trim();
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { valid: false, reason: "Must be a valid URL" };
  }

  if (parsed.username || parsed.password) {
    return { valid: false, reason: "URL must not include credentials" };
  }
  if (parsed.search || parsed.hash) {
    return { valid: false, reason: "URL must not include query parameters or hash fragments" };
  }

  const host = parsed.hostname
    .toLowerCase()
    .replace(/^\[|\]$/g, "")
    .replace(/\.+$/, "");
  if (!host) {
    return { valid: false, reason: "URL must include a hostname" };
  }

  const allowHttp = options.allowHttp === true;
  const allowLoopback = options.allowLoopback === true;
  const isLoopback = isLoopbackOnlyHost(host);

  if (parsed.protocol === "http:") {
    if (!allowHttp || !allowLoopback || !isLoopback) {
      return {
        valid: false,
        reason: "URL must use https: (http: is only permitted for allowed loopback addresses)",
      };
    }
    return { valid: true, url: trimmed };
  }

  if (parsed.protocol !== "https:") {
    return { valid: false, reason: "URL must use https:" };
  }

  if (allowLoopback && isLoopback) {
    return { valid: true, url: trimmed };
  }

  if (
    INTERNAL_HOSTNAMES.has(host) ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    host.endsWith(".localdomain") ||
    host.endsWith(".arpa")
  ) {
    return { valid: false, reason: "Internal or local hostnames are not allowed" };
  }

  if (host.includes(":")) {
    if (isPrivateOrReservedIpv6(host)) {
      return { valid: false, reason: "Private or reserved IPv6 addresses are not allowed" };
    }
    return { valid: true, url: trimmed };
  }

  const ipv4 = parseIpv4(host);
  if (ipv4) {
    if (isPrivateOrReservedIpv4Octets(...ipv4)) {
      return {
        valid: false,
        reason: "Private, loopback, or metadata IP addresses are not allowed",
      };
    }
    return { valid: true, url: trimmed };
  }

  if (!host.includes(".")) {
    return { valid: false, reason: "Single-label internal hostnames are not allowed" };
  }

  return { valid: true, url: trimmed };
}

export function isSafeExternalByokUrl(rawUrl: string, options: SafeByokUrlOptions = {}): boolean {
  return validateSafeByokUrl(rawUrl, options).valid;
}

export function createUpdateByokSettingsSchema(options: SafeByokUrlOptions = {}) {
  const urlField = z
    .string()
    .trim()
    .refine(
      (value) => {
        if (!value) return true;
        return isSafeExternalByokUrl(value, options);
      },
      {
        message:
          "Must be a valid public https:// URL without private/internal addresses, credentials, query strings, or fragments",
      },
    )
    .optional();

  return z.object({
    apimartApiKey: z.string().trim().max(512).optional(),
    apimartBaseUrl: urlField,
    falApiKey: z.string().trim().max(512).optional(),
    anthropicApiKey: z.string().trim().max(512).optional(),
    anthropicBaseUrl: urlField,
    anthropicModel: z.string().trim().max(128).optional(),
    deepseekApiKey: z.string().trim().max(512).optional(),
    deepseekBaseUrl: urlField,
    deepseekModel: z.string().trim().max(128).optional(),
    openaiApiKey: z.string().trim().max(512).optional(),
    openaiBaseUrl: urlField,
    openaiModel: z.string().trim().max(128).optional(),
  });
}

export const updateByokSettingsSchema = createUpdateByokSettingsSchema();
export type UpdateByokSettingsInput = z.infer<typeof updateByokSettingsSchema>;

export const byokProviderStatusSchema = z.object({
  provider: byokProviderIdSchema,
  configuredByUser: z.boolean(),
  configuredByServer: z.boolean(),
  keyPreview: z.string().nullable(),
  baseUrl: z.string().nullable(),
  model: z.string().nullable(),
  decryptFailed: z.boolean().optional(),
});
export type ByokProviderStatus = z.infer<typeof byokProviderStatusSchema>;

export const byokSettingsResponseSchema = z.object({
  selfHostMode: z.boolean(),
  byokEnabled: z.boolean(),
  storageMode: z.enum(["r2", "s3-compatible", "fs", "unconfigured"]),
  providers: z.array(byokProviderStatusSchema),
  mediaModelProviders: z.record(z.string(), z.array(z.enum(["apimart", "fal"]))),
});
export type ByokSettingsResponse = z.infer<typeof byokSettingsResponseSchema>;

export const LLM_KEY_REQUIRED_MESSAGE =
  "Add a chat model API key in Settings > API Keys to use Agent.";

export function mediaKeyRequiredMessage(provider?: "apimart" | "fal"): string {
  if (provider === "fal") return "This needs a fal API key. Add one in Settings > API Keys.";
  if (provider === "apimart")
    return "This needs an APIMart API key. Add one in Settings > API Keys.";
  return "Add an APIMart or fal API key in Settings > API Keys to make images and video.";
}
