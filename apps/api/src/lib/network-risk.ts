import {
  getSecurityPolicyOverrides,
  type NetworkSignals,
  type SignupBonusNetworkBlockReason,
} from "./security-policy-registry";

export type { NetworkSignals, SignupBonusNetworkBlockReason };

const KNOWN_HOSTING_OR_VPN_ASNS = new Set<number>([
  30088, 63023, 212238, 60068, 30058, 51167, 141995, 16509, 14618, 15169, 396982, 8075, 14061,
  24940, 16276, 20473, 63949, 31898, 45102, 132203, 12876, 60781, 28753, 36352, 47583, 21859, 9009,
  136787, 62371, 198093, 49981,
]);

const COUNTRY_CODE_PATTERN = /^[A-Z0-9]{2}$/;
const ASN_HEADER_NAMES = ["x-berryon-asn", "cf-asn", "x-cf-asn", "cf-connecting-asn"] as const;

function parseCountry(headers: Headers): string | null {
  const raw = headers.get("cf-ipcountry")?.trim().toUpperCase();
  if (!raw || raw === "XX" || !COUNTRY_CODE_PATTERN.test(raw)) return null;
  return raw;
}

function parseAsn(headers: Headers): number | null {
  for (const name of ASN_HEADER_NAMES) {
    const raw = headers.get(name)?.trim();
    if (!raw) continue;
    const normalized = raw.replace(/^AS/i, "");
    if (!/^\d{1,10}$/.test(normalized)) continue;
    const value = Number.parseInt(normalized, 10);
    if (Number.isSafeInteger(value) && value > 0 && value <= 2_147_483_647) {
      return value;
    }
  }
  return null;
}

export function extractNetworkSignals(headers: Headers): NetworkSignals {
  const override = getSecurityPolicyOverrides().signupRisk?.extractNetworkSignals;
  if (override) return override(headers);

  const country = parseCountry(headers);
  const asn = parseAsn(headers);
  const isTor = country === "T1";
  const hostingOrVpnAsn = asn === null ? null : KNOWN_HOSTING_OR_VPN_ASNS.has(asn);

  return {
    country,
    asn,
    isTor,
    hostingOrVpnAsn,
  };
}

export function toNetworkAuditMetadata(signals: NetworkSignals): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  if (signals.country !== null) result.country = signals.country;
  if (signals.asn !== null) result.asn = signals.asn;
  if (signals.isTor) result.isTor = true;
  if (signals.hostingOrVpnAsn !== null) result.hostingOrVpnAsn = signals.hostingOrVpnAsn;
  return result;
}

function readRecordedNetworkFlags(metadata: unknown): {
  isTor: boolean;
  hostingOrVpnAsn: boolean;
} {
  if (!metadata || typeof metadata !== "object" || Array.isArray(metadata)) {
    return { isTor: false, hostingOrVpnAsn: false };
  }
  const network = (metadata as Record<string, unknown>).network;
  if (!network || typeof network !== "object" || Array.isArray(network)) {
    return { isTor: false, hostingOrVpnAsn: false };
  }
  const record = network as Record<string, unknown>;
  return {
    isTor: record.isTor === true,
    hostingOrVpnAsn: record.hostingOrVpnAsn === true,
  };
}

export function getSignupBonusNetworkBlockReason(
  signals: NetworkSignals,
  existingMetadata?: unknown,
): SignupBonusNetworkBlockReason | null {
  const override = getSecurityPolicyOverrides().signupRisk?.getSignupBonusNetworkBlockReason;
  if (override) return override(signals, existingMetadata);

  const recorded = readRecordedNetworkFlags(existingMetadata);
  if (signals.isTor || recorded.isTor) return "tor_exit_node";
  if (signals.hostingOrVpnAsn === true || recorded.hostingOrVpnAsn) return "hosting_or_vpn_asn";
  return null;
}
