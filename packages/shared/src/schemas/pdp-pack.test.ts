import { describe, expect, it } from "vitest";
import {
  pdpCopyFieldSchema,
  pdpPackDefinitionSchema,
  pdpPackManifestSchema,
  serializePdpStyleLock,
} from "./pdp-pack";

const styleLock = {
  name: "Warm Sand",
  palette: {
    background: "#F7F4EF",
    surface: "#EDE7DC",
    ink: "#2D2D2D",
    accent: "#B08350",
    secondary: "#8A9B8E",
  },
  temperature: "warm" as const,
  typePair: {
    headlineFont: "playfair-display",
    bodyFont: "inter",
    headlineWeight: 600,
    tracking: "tight" as const,
  },
  background: { kind: "paper" as const, note: "warm off-white paper" },
  light: { direction: "left" as const, quality: "soft" as const, note: "window light" },
  radius: { cardPx: 20, imagePx: 28 },
  iconStroke: 1.5,
};

function slot(overrides: Record<string, unknown> = {}) {
  return {
    id: "hero-packshot",
    role: "hero-packshot",
    aspect: "1:1",
    promptFragment: "Place the product on white.",
    reference: "source",
    candidates: 2,
    textZone: "none",
    copyFields: [],
    ...overrides,
  };
}

function pack(slots: unknown[]) {
  return {
    version: 1,
    id: "test-pack",
    product: {
      name: "Test Dripper",
      category: "Coffee",
      audience: "Home brewers",
      differentiators: ["Ribs"],
      priceBand: "$30",
      channels: ["shopify"],
    },
    styleLock,
    slots,
  };
}

describe("pdpCopyFieldSchema", () => {
  it("requires evidence for every claim", () => {
    expect(() =>
      pdpCopyFieldSchema.parse({ key: "headline", label: "Headline", value: "Even extraction" }),
    ).toThrow();
  });

  it("accepts a backed claim", () => {
    expect(
      pdpCopyFieldSchema.parse({
        key: "headline",
        label: "Headline",
        value: "Even extraction",
        evidence: "spec sheet §2",
      }).evidence,
    ).toBe("spec sheet §2");
  });
});

describe("pdpPackDefinitionSchema", () => {
  it("requires three hero slots", () => {
    expect(() =>
      pdpPackDefinitionSchema.parse(
        pack([
          slot(),
          slot({ id: "detail-a", role: "detail-benefit", aspect: "2:3" }),
          slot({ id: "detail-b", role: "detail-scene", aspect: "2:3" }),
        ]),
      ),
    ).toThrow(/three hero slots/);
  });

  it("rejects a hero slot with a portrait aspect", () => {
    expect(() =>
      pdpPackDefinitionSchema.parse(
        pack([
          slot(),
          slot({ id: "hero-b", role: "hero-angle" }),
          slot({ id: "hero-c", role: "hero-scale" }),
          slot({ id: "detail-a", role: "detail-benefit", aspect: "1:1" }),
        ]),
      ),
    ).toThrow(/must be 2:3/);
  });

  it("rejects a reserved text zone without copy", () => {
    expect(() =>
      pdpPackDefinitionSchema.parse(
        pack([
          slot(),
          slot({ id: "hero-b", role: "hero-angle" }),
          slot({ id: "hero-c", role: "hero-scale" }),
          slot({ id: "detail-a", role: "detail-benefit", aspect: "2:3", textZone: "left" }),
        ]),
      ),
    ).toThrow(/text zone but has no copy/);
  });

  it("accepts a complete pack", () => {
    const parsed = pdpPackDefinitionSchema.parse(
      pack([
        slot(),
        slot({ id: "hero-b", role: "hero-angle" }),
        slot({
          id: "hero-c",
          role: "hero-scale",
          textZone: "bottom",
          copyFields: [{ key: "capacity", label: "Capacity", value: "300 ml", evidence: "specs" }],
        }),
        slot({
          id: "detail-a",
          role: "detail-benefit",
          aspect: "2:3",
          textZone: "left",
          copyFields: [{ key: "headline", label: "Headline", value: "Even", evidence: "brief" }],
        }),
      ]),
    );
    expect(parsed.slots).toHaveLength(4);
  });
});

describe("serializePdpStyleLock", () => {
  it("is stable and carries the palette into every prompt", () => {
    const first = serializePdpStyleLock(styleLock);
    expect(serializePdpStyleLock(styleLock)).toBe(first);
    expect(first).toContain("#F7F4EF");
    expect(first).toContain("Warm Sand");
    expect(first).toContain("playfair-display");
  });
});

describe("pdpPackManifestSchema", () => {
  it("round-trips a minimal manifest", () => {
    const manifest = pdpPackManifestSchema.parse({
      version: 1,
      packId: "test-pack",
      product: pack([]).product,
      styleLock,
      generatedAt: new Date("2026-11-27T00:00:00Z").toISOString(),
      source: { path: "source.webp", width: 1024, height: 1024 },
      assets: [
        {
          slotId: "hero-packshot",
          candidate: 1,
          path: "slots/hero-packshot/c1.webp",
          width: 1024,
          height: 1024,
          bytes: 1000,
        },
      ],
      checks: [
        { slotId: "hero-packshot", candidate: 1, fidelityScore: 92, verdict: "pass", notes: "ok" },
      ],
      slots: [slot()],
    });
    expect(manifest.assets[0]?.slotId).toBe("hero-packshot");
  });
});
