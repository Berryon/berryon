import {
  getSecurityPolicyOverrides,
  type NetworkSignals,
  type SignupBonusNetworkBlockReason,
} from "./security-policy-registry";

export type { NetworkSignals, SignupBonusNetworkBlockReason };

const COUNTRY_CODE_PATTERN = /^[A-Z0-9]{2}$/;

export function parseCountry(headers: Headers): string | null {
  const raw = headers.get("cf-ipcountry")?.trim().toUpperCase();
  if (!raw || raw === "XX" || !COUNTRY_CODE_PATTERN.test(raw)) return null;
  return raw;
}

function parseAsn(headers: Headers): number | null {
  const raw = headers.get("cf-asn")?.trim();
  if (!raw) return null;
  const normalized = raw.replace(/^AS/i, "");
  if (!/^\d{1,10}$/.test(normalized)) return null;
  const value = Number.parseInt(normalized, 10);
  return Number.isSafeInteger(value) && value > 0 && value <= 2_147_483_647 ? value : null;
}

export function extractNetworkSignals(headers: Headers): NetworkSignals {
  const override = getSecurityPolicyOverrides().signupRisk?.extractNetworkSignals;
  if (override) return override(headers);

  const country = parseCountry(headers);
  const asn = parseAsn(headers);
  const isTor = country === "T1";

  return {
    country,
    asn,
    isTor,
    hostingOrVpnAsn: null,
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
