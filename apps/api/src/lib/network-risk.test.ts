import { describe, expect, it } from "vitest";
import {
  extractNetworkSignals,
  getSignupBonusNetworkBlockReason,
  toNetworkAuditMetadata,
} from "./network-risk";

describe("extractNetworkSignals", () => {
  it("flags commercial VPN and datacenter ASNs and blocks signup bonuses for them", () => {
    const signals = extractNetworkSignals(
      new Headers({
        "cf-ipcountry": "us",
        "x-berryon-asn": "AS63023",
      }),
    );
    expect(signals).toEqual({
      country: "US",
      asn: 63023,
      isTor: false,
      hostingOrVpnAsn: true,
    });
    expect(toNetworkAuditMetadata(signals)).toEqual({
      country: "US",
      asn: 63023,
      hostingOrVpnAsn: true,
    });
    expect(getSignupBonusNetworkBlockReason(signals)).toBe("hosting_or_vpn_asn");
  });

  it("marks residential ASNs as non-hosting and handles missing ASN headers", () => {
    const residential = extractNetworkSignals(
      new Headers({
        "cf-ipcountry": "GB",
        "cf-asn": "5089",
      }),
    );
    expect(residential).toEqual({
      country: "GB",
      asn: 5089,
      isTor: false,
      hostingOrVpnAsn: false,
    });
    expect(getSignupBonusNetworkBlockReason(residential)).toBeNull();
    expect(
      getSignupBonusNetworkBlockReason(residential, { network: { hostingOrVpnAsn: true } }),
    ).toBe("hosting_or_vpn_asn");

    const tor = extractNetworkSignals(new Headers({ "cf-ipcountry": "T1" }));
    expect(tor).toEqual({
      country: "T1",
      asn: null,
      isTor: true,
      hostingOrVpnAsn: null,
    });
    expect(getSignupBonusNetworkBlockReason(tor)).toBe("tor_exit_node");
  });
});
