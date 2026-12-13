import { type AgentSkillCatalogEntry, publicMediaAssets } from "@repo/shared";

// Catalog keys are never arbitrary remote URLs. Bundled examples are available
// even when the marketing CDN has not been configured on a self-hosted instance.
function sampleUrl(key: string) {
  return /^\/skill-samples\/[a-z0-9-]+\.webp$/.test(key) ? key : publicMediaAssets[key]?.url;
}

export function skillPreviewMedia(skill: Pick<AgentSkillCatalogEntry, "samples" | "cover">) {
  const samples = skill.samples.flatMap((sample) => {
    const src = sampleUrl(sample.assetKey);
    return src ? [{ ...sample, src }] : [];
  });
  const outputs = samples.filter((sample) => sample.kind === "output");
  if (outputs.length) return outputs;
  if (samples.length) return samples;
  const cover = skill.cover;
  if (!cover || !("assetKey" in cover)) return [];
  const src = sampleUrl(cover.assetKey);
  return src ? [{ ...cover, src, kind: "cover" as const }] : [];
}
