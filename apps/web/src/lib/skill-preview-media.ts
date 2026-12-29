import { type AgentSkillCatalogEntry, publicMediaAssets } from "@repo/shared";

// Catalog keys are never arbitrary remote URLs. Bundled examples are available
// even when the marketing CDN has not been configured on a self-hosted instance.
function sampleUrl(key: string, version?: string) {
  const published = publicMediaAssets[key]?.url;
  if (published) return published;
  if (!/^\/skill-samples\/[a-z0-9-]+\.webp$/.test(key)) return undefined;
  return version && /^[a-f0-9]{8,64}$/i.test(version) ? `${key}?v=${version.slice(0, 8)}` : key;
}

export function skillPreviewMedia(
  skill: Pick<AgentSkillCatalogEntry, "samples" | "cover"> & { version?: string },
) {
  const samples = skill.samples.flatMap((sample) => {
    const src = sampleUrl(sample.assetKey, skill.version);
    return src ? [{ ...sample, src }] : [];
  });
  const outputs = samples.filter((sample) => sample.kind === "output");
  if (outputs.length) return outputs;
  if (samples.length) return samples;
  const cover = skill.cover;
  if (!cover || !("assetKey" in cover)) return [];
  const src = sampleUrl(cover.assetKey, skill.version);
  return src ? [{ ...cover, src, kind: "cover" as const }] : [];
}
