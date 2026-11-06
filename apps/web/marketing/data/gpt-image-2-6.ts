/** GPT Image 2.6 launch-page proofs. Rendered with fal openai/gpt-image-2.6/{flare,sunburst}. */
export const gptImage26Asset = (name: string) => `/gpt-image-2-6/${name}.webp`;
export const gptImage26Motion = (name: string) => `/gpt-image-2-6/${name}.gif`;

/** The page hero is a real animated GIF, not a still. */
export const gptImage26Hero = {
  id: "hero-loop",
  src: gptImage26Motion("hero-loop"),
  stillSrc: gptImage26Asset("hero-still"),
  model: "gpt-image-2.6-sunburst",
  quality: "high",
  width: 896,
  height: 504,
  frames: 16,
  frameMs: 110,
  renderWidth: 3840,
  renderHeight: 2160,
  prompt:
    "Seamless looping animation of a giant glossy orange ceramic torus slowly rotating above a rough travertine plinth in a vast warm cream gallery. Hard afternoon sunlight crosses the floor, the shadow sweeps slowly and returns to the exact start, no people, no text.",
} as const;

/** Animated GIF examples: the headline capability of 2.6. */
export const gptImage26MotionExamples = [
  {
    id: "mascot-wave",
    src: gptImage26Motion("mascot-wave"),
    model: "gpt-image-2.6-sunburst",
    quality: "medium",
    width: 640,
    height: 640,
    frames: 16,
    frameMs: 100,
    prompt:
      "Seamless looping animation of a small orange clay mascot with round glasses and two leaf-like ears sitting on a travertine cube. It waves its right arm, blinks twice, and settles back into the exact starting pose. Warm off-white seamless studio backdrop, soft key light, subtle contact shadow, no text.",
  },
  {
    id: "mascot-hop",
    src: gptImage26Motion("mascot-hop"),
    model: "gpt-image-2.6-sunburst",
    quality: "medium",
    width: 640,
    height: 640,
    frames: 16,
    frameMs: 90,
    prompt:
      "Seamless looping animation of the same small orange clay mascot with round glasses and leaf-like ears: it hops once, squashes and stretches on landing, then returns to the exact starting pose. Warm off-white seamless studio backdrop, soft key light, subtle contact shadow, no text.",
  },
  {
    id: "mug-steam",
    src: gptImage26Motion("mug-steam"),
    model: "gpt-image-2.6-flare",
    quality: "medium",
    width: 640,
    height: 640,
    frames: 16,
    frameMs: 110,
    prompt:
      "Seamless looping animation of a matte red ceramic mug on a honed travertine ledge. Delicate steam curls rise and dissolve in a loop, the light shifts slightly, camera holds still. Warm morning window light, minimal warm-grey backdrop, no text.",
  },
  {
    id: "type-move",
    src: gptImage26Motion("type-move"),
    model: "gpt-image-2.6-flare",
    quality: "high",
    width: 640,
    height: 640,
    frames: 16,
    frameMs: 110,
    prompt:
      "Seamless looping animated poster pinned on a plaster wall: huge black sans-serif words MAKE IT MOVE on three lines, a thin red underline sweeps from left to right beneath them and resets. Warm off-white paper, crisp accurate typography, generous margins, no other text.",
  },
  {
    id: "bottle-spin",
    src: gptImage26Motion("bottle-spin"),
    model: "gpt-image-2.6-sunburst",
    quality: "high",
    width: 896,
    height: 504,
    frames: 16,
    frameMs: 110,
    prompt:
      "Seamless looping animation of a sculptural orange glass perfume bottle slowly rotating on a travertine plinth while a thin chrome ribbon orbits around it. Warm cream studio, hard directional light, sharp reflections, subtle floor shadow, no text.",
  },
] as const;

/** Still proofs, including the 4K hero render. */
export const gptImage26Stills = [
  {
    id: "hero-still",
    src: gptImage26Asset("hero-still"),
    model: "gpt-image-2.6-sunburst",
    quality: "high",
    width: 1600,
    height: 900,
    renderWidth: 3840,
    renderHeight: 2160,
    prompt:
      "Editorial surreal still life: a giant glossy orange ceramic sphere balanced on a rough travertine plinth in a vast warm cream room, hard afternoon sunlight, long dramatic shadow, minimal composition, photorealistic materials, no people, no text.",
  },
  {
    id: "chrome-still",
    src: gptImage26Asset("chrome-still"),
    model: "gpt-image-2.6-sunburst",
    quality: "high",
    width: 1024,
    height: 1280,
    prompt:
      "Editorial product still life: a liquid chrome ribbon sculpture wrapped around an orange glass bottle resting on folded orange silk, hard studio light, warm cream backdrop, sharp reflections and soft caustics, no text.",
  },
] as const;

export const gptImage26Examples = [
  {
    id: "product-mug",
    before: null,
    after: "product-mug",
    model: "gpt-image-2.6-flare",
    quality: "medium",
    width: 1024,
    height: 1024,
    prompt:
      "Premium product photograph of a small matte red ceramic mug on a honed pale travertine surface, soft morning window light from the left, believable glaze texture and contact shadow, minimal warm-grey background, no text, no logos.",
  },
  {
    id: "poster-text",
    before: null,
    after: "poster-text",
    model: "gpt-image-2.6-flare",
    quality: "high",
    width: 1024,
    height: 1280,
    prompt:
      'Editorial poster design pinned on a plaster wall. Large clean sans-serif headline reading "NEW ORDINARY" in two lines, small caption below, generous margins, black ink on warm off-white paper, one thin red rule, accurate spelling, crisp typography, no other text.',
  },
  {
    id: "editorial-portrait",
    before: null,
    after: "editorial-portrait",
    model: "gpt-image-2.6-sunburst",
    quality: "high",
    width: 1024,
    height: 1280,
    prompt:
      "Cinematic editorial portrait of a young ceramicist in a sunlit studio, holding a clay bowl, natural skin texture, soft directional window light, shallow depth of field, warm neutral palette, 85mm lens feel, no text, no logos.",
  },
  {
    id: "chair-edit",
    before: "edit-before",
    after: "edit-after",
    model: "gpt-image-2.6-sunburst",
    quality: "medium",
    width: 1024,
    height: 1024,
    prompt:
      "Change only the armchair upholstery to deep emerald velvet with visible soft nap. Keep the exact chair silhouette, window, side table, books, curtains, camera angle, framing, lighting and shadows unchanged. Photorealistic. No text, no logos.",
  },
] as const;

export const gptImage26Vector = "/gpt-image-2-6/example-vector.svg";
export const gptImage26Transparent = gptImage26Asset("example-transparent");

export const gptImage26Og = gptImage26Asset("og");

export const GPT26_RELEASE_AT = new Date("2026-11-04T00:00:00Z").getTime();

/** Launch bar and "new" badges stay on while the model is inside its launch window. */
export function isGpt26LaunchActive(days: number, now = Date.now()) {
  return now >= GPT26_RELEASE_AT && now < GPT26_RELEASE_AT + days * 86_400_000;
}
