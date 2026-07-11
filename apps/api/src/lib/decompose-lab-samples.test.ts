import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { MockR2Service } from "../test/mocks";
import { ensureDecomposeLabSamples } from "./decompose-lab-samples";

async function fakeSourceImage() {
  return sharp({
    create: {
      width: 320,
      height: 220,
      channels: 3,
      background: "#d8c7a8",
    },
  })
    .jpeg()
    .toBuffer();
}

describe("ensureDecomposeLabSamples", () => {
  it("renders and uploads the fixed lab sample set", async () => {
    const r2Service = new MockR2Service();

    const samples = await ensureDecomposeLabSamples(r2Service, { fetchImage: fakeSourceImage });

    expect(samples).toHaveLength(4);
    expect(samples.map((sample) => sample.id)).toEqual([
      "skincare-product-packaging",
      "creator-workspace-flatlay",
      "cafe-menu-signage",
      "fashion-accessory-flatlay",
    ]);
    expect(r2Service.getUploadCalls()).toHaveLength(4);
    for (const upload of r2Service.getUploadCalls()) {
      expect(upload.key).toMatch(/^dev\/decompose-lab\/v2-real\/.+\.jpg$/);
      expect(upload.contentType).toBe("image/jpeg");
      expect(upload.data.length).toBeGreaterThan(256);
    }
  });

  it("fails clearly when R2 is not configured", async () => {
    const r2Service = new MockR2Service();
    r2Service.setConfigured(false);

    await expect(ensureDecomposeLabSamples(r2Service)).rejects.toThrow(
      "R2 storage is not configured",
    );
  });

  it("reuses deterministic sample objects that already exist", async () => {
    const r2Service = new MockR2Service();
    for (const id of [
      "skincare-product-packaging",
      "creator-workspace-flatlay",
      "cafe-menu-signage",
      "fashion-accessory-flatlay",
    ]) {
      r2Service.setHeadSize(`dev/decompose-lab/v2-real/${id}.jpg`, 2048);
    }

    const samples = await ensureDecomposeLabSamples(r2Service);

    expect(samples).toHaveLength(4);
    expect(r2Service.getUploadCalls()).toHaveLength(0);
    expect(samples[0].imageUrl).toBe(
      "https://img.berryon.art/dev/decompose-lab/v2-real/skincare-product-packaging.jpg",
    );
    expect(samples[0].sourceLabel).toBe("Unsplash / Mockup Free");
  });
});
