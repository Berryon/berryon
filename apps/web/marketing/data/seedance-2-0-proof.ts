import { seedanceComparisons } from "./seedance-comparison";

export const seedance20ProofFacts = {
  model: "Seedance 2.0",
  duration: "15s",
  aspect: "16:9",
  resolution: "720p",
} as const;

export const seedance20ProofClips = seedanceComparisons.map((item) => {
  const video = item.videos.find((candidate) => candidate.model === "2.0");
  if (!video) {
    throw new Error(`Missing Seedance 2.0 clip for ${item.id}`);
  }

  return {
    id: item.id,
    prompt: item.prompt,
    src: video.src,
    poster: video.poster,
  };
});
