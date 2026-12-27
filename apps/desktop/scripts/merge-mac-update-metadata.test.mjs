import { describe, expect, it } from "vitest";
import { mergeMacUpdateMetadata } from "./merge-mac-update-metadata.mjs";

const metadata = (suffix, version = "1.0.0") =>
  `version: ${version}
files:
  - url: Berryon-${version}${suffix}-mac.zip
    sha512: hash${suffix}
    size: 1
  - url: Berryon-${version}${suffix}.dmg
    sha512: dmg${suffix}
    size: 2
path: Berryon-${version}${suffix}-mac.zip
sha512: hash${suffix}
releaseDate: '2026-12-27T00:00:00.000Z'
`;

describe("mergeMacUpdateMetadata", () => {
  it("lists both architectures and keeps the x64 defaults", () => {
    const merged = mergeMacUpdateMetadata(metadata(""), metadata("-arm64"));
    expect(merged.match(/ {2}- url: .*/g)).toEqual([
      "  - url: Berryon-1.0.0-mac.zip",
      "  - url: Berryon-1.0.0.dmg",
      "  - url: Berryon-1.0.0-arm64-mac.zip",
      "  - url: Berryon-1.0.0-arm64.dmg",
    ]);
    expect(merged).toContain("\npath: Berryon-1.0.0-mac.zip\n");
    expect(merged.match(/^version:/gm)).toHaveLength(1);
  });

  it("rejects mismatched versions, swapped inputs and unknown layouts", () => {
    expect(() => mergeMacUpdateMetadata(metadata(""), metadata("-arm64", "1.0.1"))).toThrow(
      /different versions/,
    );
    expect(() => mergeMacUpdateMetadata(metadata("-arm64"), metadata(""))).toThrow(/x64 metadata/);
    expect(() => mergeMacUpdateMetadata("files: []\n", metadata("-arm64"))).toThrow(/layout/);
  });
});
