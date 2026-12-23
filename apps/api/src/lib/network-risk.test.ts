import { afterEach, describe, expect, it } from "vitest";
import {
  extractNetworkSignals,
  getSignupBonusNetworkBlockReason,
  toNetworkAuditMetadata,
} from "./network-risk";
import {
  registerSecurityPolicyProvider,
  resetSecurityPolicyProvider,
} from "./security-policy-registry";

describe("extractNetworkSignals", () => {
  afterEach(() => {
    resetSecurityPolicyProvider();
  });

  it("parses standard Cloudflare country and ASN headers and blocks Tor exit nodes by default", () => {
    const standard = extractNetworkSignals(
      new Headers({
        "cf-ipcountry": "gb",
        "cf-asn": "AS64514",
      }),
    );
    expect(standard).toEqual({
      country: "GB",
      asn: 64514,
      isTor: false,
      hostingOrVpnAsn: null,
    });
    expect(toNetworkAuditMetadata(standard)).toEqual({
      country: "GB",
      asn: 64514,
    });
    expect(getSignupBonusNetworkBlockReason(standard)).toBeNull();
    expect(getSignupBonusNetworkBlockReason(standard, { network: { hostingOrVpnAsn: true } })).toBe(
      "hosting_or_vpn_asn",
    );

    const tor = extractNetworkSignals(new Headers({ "cf-ipcountry": "T1" }));
    expect(tor).toEqual({
      country: "T1",
      asn: null,
      isTor: true,
      hostingOrVpnAsn: null,
    });
    expect(getSignupBonusNetworkBlockReason(tor)).toBe("tor_exit_node");
  });

  it("delegates ASN classification to a registered security provider", () => {
    registerSecurityPolicyProvider({
      signupRisk: {
        extractNetworkSignals: (headers) => ({
          country: headers.get("cf-ipcountry")?.toUpperCase() ?? null,
          asn: 64512,
          isTor: false,
          hostingOrVpnAsn: true,
        }),
      },
    });

    const signals = extractNetworkSignals(new Headers({ "cf-ipcountry": "us" }));
    expect(signals.hostingOrVpnAsn).toBe(true);
    expect(getSignupBonusNetworkBlockReason(signals)).toBe("hosting_or_vpn_asn");
  });
});
