import { describe, expect, it } from "vitest";
import { extractNetworkSignals, toNetworkAuditMetadata } from "./network-risk";

describe("extractNetworkSignals", () => {
  it("flags observed commercial VPN and datacenter ASNs without blocking", () => {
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
  });

  it("marks residential ASNs as non-hosting and handles missing ASN headers", () => {
    expect(
      extractNetworkSignals(
        new Headers({
          "cf-ipcountry": "GB",
          "cf-asn": "5089",
        }),
      ),
    ).toEqual({
      country: "GB",
      asn: 5089,
      isTor: false,
      hostingOrVpnAsn: false,
    });

    expect(extractNetworkSignals(new Headers({ "cf-ipcountry": "T1" }))).toEqual({
      country: "T1",
      asn: null,
      isTor: true,
      hostingOrVpnAsn: null,
    });
  });
});
