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

  if (groups.every((g) => g === 0)) return true; // ::
  if (groups.slice(0, 7).every((g) => g === 0) && groups[7] === 1) return true; // ::1

  // IPv4-mapped (::ffff:0:0/96) and IPv4-compatible (::/96)
  const isIpv4Mapped = groups.slice(0, 5).every((g) => g === 0) && groups[5] === 0xffff;
  const isIpv4Compat = groups.slice(0, 6).every((g) => g === 0);
  if (isIpv4Mapped || isIpv4Compat) {
    const a = (groups[6]! >> 8) & 0xff;
    const b = groups[6]! & 0xff;
    const c = (groups[7]! >> 8) & 0xff;
    const d = groups[7]! & 0xff;
    return isPrivateOrReservedIpv4Octets(a, b, c, d);
  }

  const first = groups[0]!;
  if ((first & 0xfe00) === 0xfc00) return true; // fc00::/7 ULA
  if ((first & 0xffc0) === 0xfe80) return true; // fe80::/10 link-local
  if ((first & 0xff00) === 0xff00) return true; // ff00::/8 multicast
  return false;
}

export interface SafeByokUrlOptions {
  allowHttp?: boolean;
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

  const allowHttp = options.allowHttp === true;
  if (parsed.protocol !== "https:" && (!allowHttp || parsed.protocol !== "http:")) {
    return {
      valid: false,
      reason: allowHttp ? "URL must use http: or https:" : "URL must use https:",
    };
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
    .replace(/\.$/, "");
  if (!host) {
    return { valid: false, reason: "URL must include a hostname" };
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

const optionalTrimmedUrl = z
  .string()
  .trim()
  .refine(
    (value) => {
      if (!value) return true;
      return isSafeExternalByokUrl(value);
    },
    {
      message:
        "Must be a valid public https:// URL without private/internal addresses, credentials, query strings, or fragments",
    },
  )
  .optional();

/**
 * User-supplied provider keys for self-hosted BYOK execution.
 * Empty string clears a stored override; omitted fields stay unchanged.
 */
export const updateByokSettingsSchema = z.object({
  apimartApiKey: z.string().trim().max(512).optional(),
  apimartBaseUrl: optionalTrimmedUrl,
  falApiKey: z.string().trim().max(512).optional(),
  anthropicApiKey: z.string().trim().max(512).optional(),
  anthropicBaseUrl: optionalTrimmedUrl,
  anthropicModel: z.string().trim().max(128).optional(),
  deepseekApiKey: z.string().trim().max(512).optional(),
  deepseekBaseUrl: optionalTrimmedUrl,
  deepseekModel: z.string().trim().max(128).optional(),
  openaiApiKey: z.string().trim().max(512).optional(),
  openaiBaseUrl: optionalTrimmedUrl,
  openaiModel: z.string().trim().max(128).optional(),
});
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
  storageMode: z.enum(["r2", "s3-compatible", "unconfigured"]),
  providers: z.array(byokProviderStatusSchema),
});
export type ByokSettingsResponse = z.infer<typeof byokSettingsResponseSchema>;
