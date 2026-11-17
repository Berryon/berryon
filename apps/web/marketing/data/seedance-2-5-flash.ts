import type { VideoAspectRatio, VideoResolution } from "@repo/shared";

/** Public model page and APIMart slug. The dotted id `seedance-2.5-flash` is rejected. */
export const seedance25FlashRoute = "/seedance-2-5-flash";
export const seedance25FlashModelId = "seedance-2-5-flash" as const;

/** First generate stays inside the 100-credit signup grant (5s at 720p is 96 credits). */
export const seedance25FlashDefaults = {
  aspectRatio: "16:9" as VideoAspectRatio,
  audio: true,
  duration: 5,
  resolution: "720p" as VideoResolution,
};

export const seedance25FlashStarterPrompt =
  "A paper boat crosses a moonlit pond in one locked-off shot. Water taps the hull, one drip falls from the bow, and distant insects tick. No music, no text, no logos.";

/**
 * Proof and OG slots. No Flash sample has been generated for this page, so nothing here is published.
 */
export const seedance25FlashProofs = {
  og: { generated: false as const },
  samples: [] as const,
};
