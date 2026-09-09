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
