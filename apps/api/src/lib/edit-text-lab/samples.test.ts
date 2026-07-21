import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";

import sharp from "sharp";
import { describe, expect, it, vi } from "vitest";

import { EDIT_TEXT_LAB_SAMPLE_MANIFEST, ensureEditTextLabSamples } from "./samples";

describe("Edit Text Lab samples", () => {
  it("keeps four trusted fixtures at the exact provider-compatible dimensions and SHA", async () => {
    expect(EDIT_TEXT_LAB_SAMPLE_MANIFEST).toHaveLength(4);

    for (const entry of EDIT_TEXT_LAB_SAMPLE_MANIFEST) {
      const source = await readFile(new URL(entry.sourceAssetUrl));
      const metadata = await sharp(source).metadata();
      const sha256 = createHash("sha256").update(source).digest("hex");

      expect({ width: metadata.width, height: metadata.height }).toEqual(entry.dimensions);
      expect(sha256).toBe(entry.sourceSha256);
      expect(entry.sourceAssetUrl).toMatch(
        /\/apps\/api\/fixtures\/edit-text-lab\/v1\/images\/[^/]+\.png$/,
      );
      expect(entry.sourceAssetUrl).not.toMatch(/^https?:/);
    }
  });

  it("uploads only missing fixtures and still returns decoded dimensions and SHA for existing objects", async () => {
    const uploads: string[] = [];
    const r2 = {
      isConfigured: () => true,
      headObject: vi.fn(async (key: string) =>
        key.endsWith("wellness-packaging.png") ? { size: 1 } : null,
      ),
      upload: vi.fn(async ({ key }: { key: string }) => {
        uploads.push(key);
        return {
          key,
          url: `https://uploaded.example/${key}`,
          size: 1,
        };
      }),
    };

    const samples = await ensureEditTextLabSamples(r2);
    const existing = samples.find((sample) => sample.sampleId === "wellness-packaging");
    const uploaded = samples.find((sample) => sample.sampleId === "commerce-price");

    expect(existing).toMatchObject({
      sourceUrl: "https://img.berryon.art/dev/edit-text-lab/v1/samples/wellness-packaging.png",
      dimensions: { width: 1024, height: 1024 },
      sourceSha256: "b694ab1b3a1122ff148f6153ceaaf025d79b0f3c3b1fcd130ba9c9a8866ca736",
    });
    expect(uploaded?.sourceUrl).toBe(
      "https://uploaded.example/dev/edit-text-lab/v1/samples/commerce-price.png",
    );
    expect(uploads.sort()).toEqual([
      "dev/edit-text-lab/v1/samples/cafe-menu.png",
      "dev/edit-text-lab/v1/samples/commerce-price.png",
      "dev/edit-text-lab/v1/samples/summer-concert-poster.png",
    ]);
    expect(r2.upload).toHaveBeenCalledTimes(3);
    expect(samples[0]).toMatchObject({
      titleKey: "editTextLab.samples.wellness-packaging.title",
      scenarioKey: "editTextLab.samples.wellness-packaging.scenario",
      defaultSourceText: "CALM SERUM",
      defaultReplacementText: "GLOW SERUM",
      expectedRegion: expect.objectContaining({ text: "CALM SERUM" }),
      provenance: expect.objectContaining({ usage: "internal-eval" }),
    });
  });
});
