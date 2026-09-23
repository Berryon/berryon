const MATERIAL_ONLY_RULES = [
  "Create a single square, seamless, tileable material texture.",
  "Show an even, top-down surface with no object, product, border, frame, text, logo, scene, horizon, or directional lighting.",
  "Keep the texture continuous across all four edges so repeated tiles read as one material.",
].join(" ");

export function buildSeamlessTexturePrompt(userBrief: string) {
  const brief = userBrief.trim();
  if (!brief) return null;

  return {
    aspectRatio: "1:1",
    prompt: `${MATERIAL_ONLY_RULES} Material brief: ${brief}`,
    promptSlug: "seamless-texture-generator",
  };
}
