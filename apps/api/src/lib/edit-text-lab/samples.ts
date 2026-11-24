import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import {
  type EditTextLabDimensions,
  type EditTextLabSample,
  editTextLabDimensionsSchema,
  editTextLabSampleSchema,
  MEDIA_CANONICAL_CDN_HOST,
  type NormalizedBoundingBox,
  type NormalizedPolygon,
} from "@repo/shared";
import sharp from "sharp";
import type { IR2Service } from "../../services/types";

const SAMPLE_VERSION = "v1";
const FIXTURE_ROOT_URL = new URL("../../../fixtures/edit-text-lab/v1/", import.meta.url);

type SampleManifestEntry = {
  sampleId: EditTextLabSample["sampleId"];
  titleKey: string;
  scenarioKey: string;
  sourceAssetPath: string;
  sourceAssetUrl: string;
  promptAssetPath: string;
  dimensions: EditTextLabDimensions;
  sourceSha256: string;
  defaultSourceText: string;
  defaultReplacementText: string;
  expectedRegion: {
    text: string;
    polygon: NormalizedPolygon;
    bbox: NormalizedBoundingBox;
  };
  provenance: EditTextLabSample["provenance"];
};

const fixture = (sampleId: SampleManifestEntry["sampleId"]): string =>
  new URL(`images/${sampleId}.png`, FIXTURE_ROOT_URL).href;

const promptPath = (sampleId: SampleManifestEntry["sampleId"]): string =>
  `apps/api/fixtures/edit-text-lab/v1/prompts/${sampleId}.txt`;

const polygon = (
  x: number,
  y: number,
  width: number,
  height: number,
): { polygon: NormalizedPolygon; bbox: NormalizedBoundingBox } => {
  const right = Math.round((x + width) * 1_000_000) / 1_000_000;
  const bottom = Math.round((y + height) * 1_000_000) / 1_000_000;
  return {
    polygon: [
      { x, y },
      { x: right, y },
      { x: right, y: bottom },
      { x, y: bottom },
    ],
    bbox: { x, y, width, height },
  };
};

const wellnessRegion = polygon(0.51, 0.29, 0.22, 0.13);
const posterRegion = polygon(0.09, 0.2, 0.82, 0.17);
const commerceRegion = polygon(0.05, 0.5, 0.38, 0.3);
const cafeRegion = polygon(0.22, 0.18, 0.57, 0.24);

export const EDIT_TEXT_LAB_SAMPLE_MANIFEST: readonly SampleManifestEntry[] = [
  {
    sampleId: "wellness-packaging",
    titleKey: "editTextLab:samples.wellness-packaging.title",
    scenarioKey: "editTextLab:samples.wellness-packaging.scenario",
    sourceAssetPath: "apps/api/fixtures/edit-text-lab/v1/images/wellness-packaging.png",
    sourceAssetUrl: fixture("wellness-packaging"),
    promptAssetPath: promptPath("wellness-packaging"),
    dimensions: { width: 1024, height: 1024 },
    sourceSha256: "b694ab1b3a1122ff148f6153ceaaf025d79b0f3c3b1fcd130ba9c9a8866ca736",
    defaultSourceText: "CALM SERUM",
    defaultReplacementText: "GLOW SERUM",
    expectedRegion: { text: "CALM SERUM", ...wellnessRegion },
    provenance: {
      kind: "berryon-generated",
      model: "gpt-image-2",
      generatedAt: "2026-07-21",
      promptAssetPath: promptPath("wellness-packaging"),
      usage: "internal-eval",
    },
  },
  {
    sampleId: "summer-concert-poster",
    titleKey: "editTextLab:samples.summer-concert-poster.title",
    scenarioKey: "editTextLab:samples.summer-concert-poster.scenario",
    sourceAssetPath: "apps/api/fixtures/edit-text-lab/v1/images/summer-concert-poster.png",
    sourceAssetUrl: fixture("summer-concert-poster"),
    promptAssetPath: promptPath("summer-concert-poster"),
    dimensions: { width: 1024, height: 1536 },
    sourceSha256: "9d7db0568c1b037ee51781a7eb65fb9336e416b7d71b6c90cc028bba67df41ec",
    defaultSourceText: "夏夜音乐会",
    defaultReplacementText: "城市音乐节",
    expectedRegion: { text: "夏夜音乐会", ...posterRegion },
    provenance: {
      kind: "berryon-generated",
      model: "gpt-image-2",
      generatedAt: "2026-07-21",
      promptAssetPath: promptPath("summer-concert-poster"),
      usage: "internal-eval",
    },
  },
  {
    sampleId: "commerce-price",
    titleKey: "editTextLab:samples.commerce-price.title",
    scenarioKey: "editTextLab:samples.commerce-price.scenario",
    sourceAssetPath: "apps/api/fixtures/edit-text-lab/v1/images/commerce-price.png",
    sourceAssetUrl: fixture("commerce-price"),
    promptAssetPath: promptPath("commerce-price"),
    dimensions: { width: 1536, height: 1024 },
    sourceSha256: "422d577b590a1c9c8a7333e3246ebfbd396c93eee72775077a1e61d1effd5c02",
    defaultSourceText: "$49",
    defaultReplacementText: "$39",
    expectedRegion: { text: "$49", ...commerceRegion },
    provenance: {
      kind: "berryon-generated",
      model: "gpt-image-2",
      generatedAt: "2026-07-21",
      promptAssetPath: promptPath("commerce-price"),
      usage: "internal-eval",
    },
  },
  {
    sampleId: "cafe-menu",
    titleKey: "editTextLab:samples.cafe-menu.title",
    scenarioKey: "editTextLab:samples.cafe-menu.scenario",
    sourceAssetPath: "apps/api/fixtures/edit-text-lab/v1/images/cafe-menu.png",
    sourceAssetUrl: fixture("cafe-menu"),
    promptAssetPath: promptPath("cafe-menu"),
    dimensions: { width: 1024, height: 1536 },
    sourceSha256: "243098b5df90859311a6b11e99bcc7f4a0d493f6a98285cd490ce236a5f70adf",
    defaultSourceText: "MATCHA LATTE",
    defaultReplacementText: "HOJICHA LATTE",
    expectedRegion: { text: "MATCHA LATTE", ...cafeRegion },
    provenance: {
      kind: "berryon-generated",
      model: "gpt-image-2",
      generatedAt: "2026-07-21",
      promptAssetPath: promptPath("cafe-menu"),
      usage: "internal-eval",
    },
  },
];

export type EditTextLabSampleManifestEntry = SampleManifestEntry;

function sampleKey(sampleId: SampleManifestEntry["sampleId"]): string {
  return `dev/edit-text-lab/${SAMPLE_VERSION}/samples/${sampleId}.png`;
}

function cdnUrlForKey(key: string): string {
  const domain = process.env.R2_CDN_DOMAIN || MEDIA_CANONICAL_CDN_HOST;
  return `https://${domain}/${key}`;
}

type TrustedFixture = {
  bytes: Buffer;
  sourceSha256: string;
  dimensions: EditTextLabDimensions;
};

async function readTrustedFixture(entry: SampleManifestEntry): Promise<TrustedFixture> {
  const bytes = await readFile(new URL(entry.sourceAssetUrl));
  const metadata = await sharp(bytes).metadata();
  const dimensions = editTextLabDimensionsSchema.parse({
    width: metadata.width,
    height: metadata.height,
  });
  if (
    dimensions.width !== entry.dimensions.width ||
    dimensions.height !== entry.dimensions.height
  ) {
    throw new Error(`Fixture dimensions do not match manifest: ${entry.sampleId}`);
  }

  const sourceSha256 = createHash("sha256").update(bytes).digest("hex");
  if (sourceSha256 !== entry.sourceSha256) {
    throw new Error(`Fixture SHA-256 does not match manifest: ${entry.sampleId}`);
  }
  return { bytes, sourceSha256, dimensions };
}

export async function loadTrustedEditTextLabSource(
  sampleId: SampleManifestEntry["sampleId"],
): Promise<TrustedFixture> {
  const entry = EDIT_TEXT_LAB_SAMPLE_MANIFEST.find((sample) => sample.sampleId === sampleId);
  if (!entry) throw new Error(`Unknown Edit Text Lab sample: ${sampleId}`);
  return readTrustedFixture(entry);
}

function existingFixtureMatches(
  existing: Awaited<ReturnType<IR2Service["headObject"]>>,
  fixture: TrustedFixture,
): boolean {
  return Boolean(
    existing &&
      existing.size === fixture.bytes.length &&
      existing.metadata?.sha256 === fixture.sourceSha256 &&
      existing.metadata.width === String(fixture.dimensions.width) &&
      existing.metadata.height === String(fixture.dimensions.height),
  );
}

export async function ensureEditTextLabSamples(
  r2Service: Pick<IR2Service, "headObject" | "isConfigured" | "upload">,
): Promise<EditTextLabSample[]> {
  if (!r2Service.isConfigured()) {
    throw new Error("R2 storage is not configured");
  }

  return Promise.all(
    EDIT_TEXT_LAB_SAMPLE_MANIFEST.map(async (entry) => {
      const fixture = await readTrustedFixture(entry);
      const key = sampleKey(entry.sampleId);
      const existing = await r2Service.headObject(key);
      const sourceUrl = existingFixtureMatches(existing, fixture)
        ? cdnUrlForKey(key)
        : (
            await r2Service.upload({
              key,
              data: fixture.bytes,
              contentType: "image/png",
              metadata: {
                purpose: "edit-text-lab-sample",
                sampleid: entry.sampleId,
                version: SAMPLE_VERSION,
                sha256: fixture.sourceSha256,
                width: String(fixture.dimensions.width),
                height: String(fixture.dimensions.height),
              },
            })
          ).url;

      return editTextLabSampleSchema.parse({
        sampleId: entry.sampleId,
        titleKey: entry.titleKey,
        scenarioKey: entry.scenarioKey,
        sourceAssetPath: entry.sourceAssetPath,
        promptAssetPath: entry.promptAssetPath,
        sourceUrl,
        sourceSha256: fixture.sourceSha256,
        dimensions: fixture.dimensions,
        defaultSourceText: entry.defaultSourceText,
        defaultReplacementText: entry.defaultReplacementText,
        expectedRegion: entry.expectedRegion,
        provenance: entry.provenance,
      });
    }),
  );
}

export const prepareEditTextLabSamples = ensureEditTextLabSamples;
