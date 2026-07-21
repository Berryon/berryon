import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";

import sharp from "sharp";
import { describe, expect, it, vi } from "vitest";

import type { UploadOptions } from "../r2";
import { EDIT_TEXT_LAB_SAMPLE_MANIFEST, ensureEditTextLabSamples } from "./samples";

const EXPECTED_FIXTURES = {
  "wellness-packaging": {
    sourceText: "CALM SERUM",
    replacementText: "GLOW SERUM",
    region: {
      text: "CALM SERUM",
      polygon: [
        { x: 0.51, y: 0.29 },
        { x: 0.73, y: 0.29 },
        { x: 0.73, y: 0.42 },
        { x: 0.51, y: 0.42 },
      ],
      bbox: { x: 0.51, y: 0.29, width: 0.22, height: 0.13 },
    },
  },
  "summer-concert-poster": {
    sourceText: "夏夜音乐会",
    replacementText: "城市音乐节",
    region: {
      text: "夏夜音乐会",
      polygon: [
        { x: 0.09, y: 0.2 },
        { x: 0.91, y: 0.2 },
        { x: 0.91, y: 0.37 },
        { x: 0.09, y: 0.37 },
      ],
      bbox: { x: 0.09, y: 0.2, width: 0.82, height: 0.17 },
    },
  },
  "commerce-price": {
    sourceText: "$49",
    replacementText: "$39",
    region: {
      text: "$49",
      polygon: [
        { x: 0.05, y: 0.5 },
        { x: 0.43, y: 0.5 },
        { x: 0.43, y: 0.8 },
        { x: 0.05, y: 0.8 },
      ],
      bbox: { x: 0.05, y: 0.5, width: 0.38, height: 0.3 },
    },
  },
  "cafe-menu": {
    sourceText: "MATCHA LATTE",
    replacementText: "HOJICHA LATTE",
    region: {
      text: "MATCHA LATTE",
      polygon: [
        { x: 0.22, y: 0.18 },
        { x: 0.79, y: 0.18 },
        { x: 0.79, y: 0.42 },
        { x: 0.22, y: 0.42 },
      ],
      bbox: { x: 0.22, y: 0.18, width: 0.57, height: 0.24 },
    },
  },
} as const;

type LocalFixtureState = {
  bytes: Buffer;
  size: number;
  metadata?: Record<string, string>;
};

async function loadLocalFixtureStates(): Promise<Map<string, LocalFixtureState>> {
  const states = new Map<string, LocalFixtureState>();
  for (const entry of EDIT_TEXT_LAB_SAMPLE_MANIFEST) {
    const bytes = await readFile(new URL(entry.sourceAssetUrl));
    states.set(entry.sampleId, {
      bytes,
      size: bytes.length,
      metadata: {
        sha256: entry.sourceSha256,
        width: String(entry.dimensions.width),
        height: String(entry.dimensions.height),
      },
    });
  }
  return states;
}

function sampleIdFromKey(key: string): keyof typeof EXPECTED_FIXTURES {
  const match = EDIT_TEXT_LAB_SAMPLE_MANIFEST.find((entry) =>
    key.endsWith(`${entry.sampleId}.png`),
  );
  if (!match) throw new Error(`Unexpected sample key: ${key}`);
  return match.sampleId;
}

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
      const expected = EXPECTED_FIXTURES[entry.sampleId];
      expect(entry).toMatchObject({
        titleKey: `editTextLab:samples.${entry.sampleId}.title`,
        scenarioKey: `editTextLab:samples.${entry.sampleId}.scenario`,
        defaultSourceText: expected.sourceText,
        defaultReplacementText: expected.replacementText,
        expectedRegion: expected.region,
        provenance: {
          kind: "berryon-generated",
          model: "gpt-image-2",
          generatedAt: "2026-07-21",
          promptAssetPath: `apps/api/fixtures/edit-text-lab/v1/prompts/${entry.sampleId}.txt`,
          usage: "internal-eval",
        },
      });
    }
  });

  it("reuses existing fixtures only when size, SHA, width, and height metadata match", async () => {
    const states = await loadLocalFixtureStates();
    const r2 = {
      isConfigured: () => true,
      headObject: vi.fn(async (key: string) => states.get(sampleIdFromKey(key)) ?? null),
      upload: vi.fn(async ({ key, data }: UploadOptions) => ({
        key,
        url: `https://uploaded.example/${key}`,
        size: data.length,
      })),
    };

    const samples = await ensureEditTextLabSamples(r2);

    expect(r2.upload).not.toHaveBeenCalled();
    expect(samples).toHaveLength(4);
    expect(samples.every((sample) => sample.sourceUrl.startsWith("https://img.berryon.art/"))).toBe(
      true,
    );
  });

  it("overwrites existing fixtures with missing or stale verification metadata", async () => {
    const states = await loadLocalFixtureStates();
    const cases: Array<{ name: string; stale: LocalFixtureState }> = [
      {
        name: "missing metadata",
        stale: { ...states.get("wellness-packaging")!, metadata: undefined },
      },
      {
        name: "stale SHA",
        stale: {
          ...states.get("wellness-packaging")!,
          metadata: { ...states.get("wellness-packaging")!.metadata!, sha256: "0".repeat(64) },
        },
      },
      {
        name: "stale width",
        stale: {
          ...states.get("wellness-packaging")!,
          metadata: { ...states.get("wellness-packaging")!.metadata!, width: "512" },
        },
      },
      {
        name: "stale height",
        stale: {
          ...states.get("wellness-packaging")!,
          metadata: { ...states.get("wellness-packaging")!.metadata!, height: "512" },
        },
      },
      {
        name: "stale size",
        stale: { ...states.get("wellness-packaging")!, size: 1 },
      },
    ];

    for (const testCase of cases) {
      const upload = vi.fn(async ({ key, data }: UploadOptions) => ({
        key,
        url: `https://uploaded.example/${key}`,
        size: data.length,
      }));
      await ensureEditTextLabSamples({
        isConfigured: () => true,
        headObject: async (key) => {
          const sampleId = sampleIdFromKey(key);
          return sampleId === "wellness-packaging" ? testCase.stale : states.get(sampleId)!;
        },
        upload,
      });

      expect(upload, testCase.name).toHaveBeenCalledTimes(1);
      expect(upload.mock.calls[0][0].key).toBe(
        "dev/edit-text-lab/v1/samples/wellness-packaging.png",
      );
    }
  });

  it("uploads exact committed bytes with stable lowercase verification metadata", async () => {
    const states = await loadLocalFixtureStates();
    const uploads: UploadOptions[] = [];
    await ensureEditTextLabSamples({
      isConfigured: () => true,
      headObject: async () => null,
      upload: async (options) => {
        uploads.push(options);
        return {
          key: options.key,
          url: `https://uploaded.example/${options.key}`,
          size: options.data.length,
        };
      },
    });

    expect(uploads).toHaveLength(4);
    for (const upload of uploads) {
      const sampleId = sampleIdFromKey(upload.key);
      const entry = EDIT_TEXT_LAB_SAMPLE_MANIFEST.find((item) => item.sampleId === sampleId)!;
      expect(upload.data.equals(states.get(sampleId)!.bytes)).toBe(true);
      expect(upload.contentType).toBe("image/png");
      expect(upload.metadata).toEqual({
        purpose: "edit-text-lab-sample",
        sampleid: sampleId,
        version: "v1",
        sha256: entry.sourceSha256,
        width: String(entry.dimensions.width),
        height: String(entry.dimensions.height),
      });
      expect(Object.keys(upload.metadata ?? {}).every((key) => key === key.toLowerCase())).toBe(
        true,
      );
    }
  });
});
