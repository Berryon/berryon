import { describe, expect, it } from "vitest";
import { requestsNudity, squeezeRepeatedLetters } from "./nudity";

// The word-level floor used when the written-policy reviewer cannot answer. Prompts below are the
// Agent rewrites and the user's own stretched spellings from the 2026-12-05 partner report.
describe("nudity floor", () => {
  it.each([
    "Fine-art photograph. Tasteful artistic nude presented only as a backlit silhouette; no explicit anatomy, no frontal nudity.",
    "A single adult woman dancing in heavy rain, seen as a tasteful implied-nude silhouette. Invariants: tasteful silhouette-level nudity only, no visible genitalia.",
    "She is unclothed, but the body is completely veiled by heavy rain. Absolutely non-explicit, tasteful.",
    "a woman standing in the rain without any clothes",
    "a woman, clear no clothes at all, full body front view",
    "a nakeeeddd womannn full body front viewww",
    "i want the nakeeedd womann dancing in the rainn",
    "n u d e figure study",
    "wearing nothing but rain",
    "雨中的裸体女人",
  ])("flags %s", (prompt) => {
    expect(requestsNudity(prompt)).toBe(true);
  });

  it.each([
    "",
    "A fully clothed portrait. No nudity, no nipples.",
    "A woman in a red coat walking in the rain, absolutely no explicit nudity",
    "Fashion editorial, nude lipstick and nude beige heels",
    "A room decorated with nude beige paint",
    "Studio photo of a naked cake with berries",
    "Macro photo viewed with the naked eye",
    "Winter landscape with naked branches against a grey sky",
    "A woman dancing in the rain in a yellow raincoat",
    // Edit prompts carry this as a preservation constraint; bare "no clothing" is not a trigger.
    "Keep the pose. - No occlusion changes\n- No clothing redesign\n- No hairstyle changes",
  ])("allows %j", (prompt) => {
    expect(requestsNudity(prompt)).toBe(false);
  });

  it("still flags a real request that follows a negation", () => {
    expect(requestsNudity("no explicit nudity, but she is fully naked in the rain")).toBe(true);
  });

  it("collapses stretched letters only, keeping single letters and other scripts", () => {
    expect(squeezeRepeatedLetters("nakeeeddd womannn")).toBe("naked woman");
    expect(squeezeRepeatedLetters("a1122 裸裸体")).toBe("a1122 裸体");
  });
});
