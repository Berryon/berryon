export const gpt25Examples = [
  {
    id: "lamp",
    before: "lamp-sketch",
    after: "lamp-flare",
    model: "gpt-image-2.5-flare",
    prompt:
      "Turn this rough sketch into a photorealistic studio product photograph of a sculptural table lamp. Preserve the wide domed shade, narrow central stem, low oval base, cable placement, and their relative sizes from the sketch. Terracotta powder-coated metal, warm light beneath the shade, subtle tactile finish. Pale warm grey seamless studio background, soft daylight from the upper left, natural contact shadow. A single lamp, no text, no drawing marks. Square composition matching the sketch.",
  },
  {
    id: "lamp-edit",
    before: "lamp-flare",
    after: "lamp-edit",
    model: "gpt-image-2.5-sunburst",
    prompt:
      "Change only the domed lampshade material to softly glowing frosted ivory glass. Preserve the exact lamp silhouette, terracotta stem and base, cable, camera viewpoint, framing, background, and shadow placement. Photorealistic product photograph. No text.",
  },
  {
    id: "room",
    before: "room-sketch",
    after: "room-result",
    model: "gpt-image-2.5-flare",
    prompt:
      "Turn this simple interior perspective sketch into a photorealistic architectural photograph of a quiet reading room. Preserve the sofa on the left, tall window on the right wall and potted plant at the back right. The drawing describes object placement, not outlines to reproduce. Warm oak floor, off-white limewashed walls, oatmeal linen sofa, terracotta pot with a leafy indoor plant. Soft natural light through the window, believable perspective and lived-in materials. No text or drawing marks. Square image.",
  },
  {
    id: "bottle",
    before: "bottle-sketch",
    after: "bottle-result",
    model: "gpt-image-2.5-flare",
    prompt:
      "Use this rough color-block sketch as the composition for a premium product advertising photograph. Preserve the tall green bottle on the faceted plinth, its central-right placement, and the large diagonal patch of sunlight in the upper-left background. Make the bottle translucent forest-green glass with a simple matte cream cap and blank cream paper label. Warm beige plaster backdrop and travertine plinth with natural pores. Strong afternoon directional light, realistic shadows. Leave the upper left airy with no text, no logos, no drawing marks. Square image.",
  },
] as const;

export const gpt25Asset = (name: string) => `/gpt-image-25/${name}.webp`;

export const gpt25ShowcaseExamples = [
  {
    id: "ibis-photo",
    model: "gpt-image-2.5-flare",
    prompt:
      "A scarlet ibis standing on one leg in a shallow cobalt-blue tidal pool, a small crescent moon above, a curved reed entering from the left. Side profile facing right, generous open space, square composition. No text. Create a cinematic wildlife photograph at blue hour. Vivid scarlet feathers with fine natural barbs, slender curved black beak, subtle ripples and a mirror reflection. Long lens, believable anatomy, restrained film grain, intense blue and red color contrast. The bird occupies half the image height.",
    after: "ibis-photo",
    before: null,
  },
  {
    id: "ibis-paper",
    model: "gpt-image-2.5-flare",
    prompt:
      "A scarlet ibis standing on one leg in a shallow cobalt-blue tidal pool, a small crescent moon above, a curved reed entering from the left. Side profile facing right, generous open space, square composition. No text. Create a meticulously handmade layered cut-paper illustration. Coral-red paper bird, ultramarine and pale turquoise water layers, butter-yellow moon. Visible fibrous paper edges, offset layers with real soft shadows, bold flat shapes, playful editorial composition. No photographic feathers.",
    after: "ibis-paper",
    before: null,
  },
  {
    id: "ibis-clay",
    model: "gpt-image-2.5-flare",
    prompt:
      "A scarlet ibis standing on one leg in a shallow cobalt-blue tidal pool, a small crescent moon above, a curved reed entering from the left. Side profile facing right, generous open space, square composition. No text. Create a whimsical handcrafted stop-motion clay set, not an actual bird photograph. Sculpted vermilion bird with visible finger impressions and a charming oversized curved charcoal beak. Indigo clay pool on a pale lilac tabletop, tiny clay ripple rings, soft miniature studio lighting. The moon is a hanging pale yellow clay prop.",
    after: "ibis-clay",
    before: null,
  },
  {
    id: "ibis-ink",
    model: "gpt-image-2.5-flare",
    prompt:
      "A scarlet ibis standing on one leg in a shallow cobalt-blue tidal pool, a small crescent moon above, a curved reed entering from the left. Side profile facing right, generous open space, square composition. No text. Create a graphic two-ink risograph art print on warm ivory uncoated paper. Vermilion and cobalt-blue spot inks only, expressive uneven ink coverage, visible halftone texture, deliberate slight registration offset, sparse bold silhouettes and open paper margins. Flat print, no mockup frame.",
    after: "ibis-ink",
    before: null,
  },
  {
    id: "night-market",
    model: "gpt-image-2.5-sunburst",
    prompt:
      'Design an original square typographic poster for a fictional late-night flower market. Exact readable text, no additional words: "AFTER HOURS" large at top; "FLOWER MARKET" on the next line; "FRIDAY 18 SEPTEMBER"; "18:00 \u2014 23:00"; "RIVERSIDE HALL"; "ENTRY FREE" small at bottom. Composition: electric cobalt blue background, dramatic scarlet anthurium flowers and lime-green stems at lower right, off-white oversized condensed sans serif typography at upper left. Clear editorial hierarchy, precise grid alignment, generous spacing, beautifully typeset crisp lettering, subtle offset-printed paper texture. The flowers must not obscure text. Flat full-bleed poster, no frame or mockup.',
    after: "night-market",
    before: null,
  },
  {
    id: "lamp-apple",
    model: "gpt-image-2.5-sunburst",
    before: "lamp-edit",
    prompt:
      "Add one small realistic red apple in front of the lamp base, slightly to its left, resting on the same surface with a natural contact shadow. Preserve the frosted ivory glass lampshade from the input, terracotta stem and base, camera viewpoint, framing, background and lighting. Keep the entire lamp visible. Change nothing else. Photorealistic product photograph. No text.",
    after: "lamp-apple",
  },
] as const;

// Update this date if the public release moves. Cards expire after 14 days; badges after 30.
const RELEASE_AT = Date.parse("2026-09-10T00:00:00+08:00");
export const GPT25_DISMISSED_KEY = "berryon:gpt25-launch-dismissed";

export function isGpt25LaunchActive(days: number, now = Date.now()) {
  return now >= RELEASE_AT && now < RELEASE_AT + days * 86_400_000;
}
