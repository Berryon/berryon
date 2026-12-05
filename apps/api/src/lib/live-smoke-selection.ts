export type LiveSuite = "cheap" | "image-cheap" | "all-images" | "video-cheap";

type Fixture = { kind: string; params: { model: string } };

/** Resolve the paid work list before reading credentials or invoking an adapter. */
export function selectLiveSmokeFixtures<T extends Fixture>(
  suite: LiveSuite,
  imageModel: string | undefined,
  fixtures: { imageCheap: T; allImages: T[]; videoCheap: T },
): T[] {
  if (imageModel && (suite === "cheap" || suite === "video-cheap")) {
    throw new Error(
      "--image-model requires --suite=all-images or --suite=image-cheap; no tasks were submitted.",
    );
  }
  if (suite === "video-cheap") return [fixtures.videoCheap];
  if (suite === "cheap") return [fixtures.imageCheap, fixtures.videoCheap];
  const candidates = suite === "all-images" ? fixtures.allImages : [fixtures.imageCheap];
  if (!imageModel) return candidates;
  const selected = candidates.filter((fixture) => fixture.params.model === imageModel);
  if (!selected.length) {
    throw new Error(`No image live smoke fixture found for model "${imageModel}".`);
  }
  return selected;
}
