import { type PdpPackDefinition, pdpPackDefinitionSchema } from "@repo/shared";

/**
 * Pilot pack: a matte sand-glazed ceramic cone dripper.
 *
 * The product, specs and copy below are a synthetic pilot brief, not a real catalogue item.
 * Every copy field still cites its source, so the same pipeline can swap in a merchant's
 * spec sheet without any code change.
 */
export const ceramicDripperPack: PdpPackDefinition = pdpPackDefinitionSchema.parse({
  version: 1,
  id: "ceramic-dripper",
  product: {
    name: "Ridge 01 Ceramic Pour-Over Dripper",
    category: "Coffee brewing equipment",
    audience: "Home brewers who want a repeatable pour-over cup without babysitting the cone.",
    differentiators: [
      "Spiral ribs keep the paper filter off the wall for an even bed",
      "One cone covers both a single cup and a two-cup brew",
      "High-fired stoneware holds heat through the pour",
    ],
    priceBand: "US$28–36",
    channels: ["shopify", "own-store"],
  },
  styleLock: {
    name: "Warm Sand Studio",
    palette: {
      background: "#F7F4EF",
      surface: "#EDE7DC",
      ink: "#2D2D2D",
      accent: "#B08350",
      secondary: "#8A9B8E",
    },
    temperature: "warm",
    typePair: {
      headlineFont: "playfair-display",
      bodyFont: "inter",
      headlineWeight: 600,
      tracking: "tight",
    },
    background: {
      kind: "paper",
      note: "warm off-white uncoated paper with a faint fibre grain and no visible seams",
    },
    light: {
      direction: "left",
      quality: "soft",
      note: "one large window source from camera left, gentle falloff, no hard specular highlights",
    },
    radius: { cardPx: 20, imagePx: 28 },
    iconStroke: 1.5,
  },
  slots: [
    {
      id: "hero-packshot",
      role: "hero-packshot",
      aspect: "1:1",
      reference: "source",
      candidates: 2,
      textZone: "none",
      copyFields: [],
      promptFragment:
        "Marketplace hero packshot. Place the dripper alone on a pure white seamless background, dead centre, upright and fully visible with generous even margins. Add only a soft natural contact shadow under the foot. No props, no coffee, no paper filter, no hands, no text, no logo, no border, no reflection floor.",
    },
    {
      id: "hero-angle",
      role: "hero-angle",
      aspect: "1:1",
      reference: "source",
      candidates: 1,
      textZone: "none",
      copyFields: [],
      promptFragment:
        "Three-quarter product view on the same pure white seamless background. Rotate the dripper about thirty-five degrees so the handle, the spout and the spiral interior are all readable at once. Soft studio shadow to camera right, no props, no text, no logo.",
    },
    {
      id: "hero-texture",
      role: "hero-texture",
      aspect: "1:1",
      reference: "source",
      candidates: 2,
      textZone: "none",
      copyFields: [],
      promptFragment:
        "Macro detail of the glaze and the rim. Fill the frame with the matte sand glaze, the spiral rib curve and the unglazed foot ring, shot at a low angle with shallow depth of field. The background falls into soft warm neutral shadow. Keep the real glaze colour and speckle exactly as in the reference. No text, no logo.",
    },
    {
      id: "hero-lifestyle",
      role: "hero-lifestyle",
      aspect: "1:1",
      reference: "source",
      candidates: 2,
      textZone: "none",
      copyFields: [],
      promptFragment:
        "In-use lifestyle scene on a warm wooden kitchen counter in morning window light. The dripper sits on a clear glass carafe with a paper filter inside; a hand enters from the right pouring from a gooseneck kettle, with steam just visible. Crop so the hand and forearm are visible but no face and no full person. Shallow depth of field, quiet background, no readable text, no brand marks.",
    },
    {
      id: "hero-scale",
      role: "hero-scale",
      aspect: "1:1",
      reference: "source",
      candidates: 1,
      textZone: "bottom",
      copyFields: [
        {
          key: "capacity",
          label: "Capacity",
          value: "1–2 cups · 300 ml",
          evidence: "pilot sample brief · specs table",
        },
      ],
      promptFragment:
        "Scale reference shot on an off-white seamless surface. The dripper stands next to a plain 250 ml ceramic cup to show its real size, both lit from the left with soft shadows. Keep the lower fifth of the frame calm and empty for a caption overlay. No text, no logo, no measuring tools.",
    },
    {
      id: "detail-benefit",
      role: "detail-benefit",
      aspect: "2:3",
      reference: "source",
      candidates: 2,
      textZone: "left",
      copyFields: [
        {
          key: "headline",
          label: "Headline",
          value: "Even extraction, cup after cup",
          evidence: "pilot sample brief · positioning",
        },
        {
          key: "subhead",
          label: "Subhead",
          value: "Spiral ribs keep the coffee bed level and the flow steady.",
          evidence: "pilot sample brief · design notes",
        },
        {
          key: "bullet-1",
          label: "Bullet",
          value: "Raised ribs hold the paper filter off the wall",
          evidence: "pilot sample brief · design notes",
        },
        {
          key: "bullet-2",
          label: "Bullet",
          value: "Flat base seats the filter without collapsing",
          evidence: "pilot sample brief · design notes",
        },
      ],
      promptFragment:
        "Overhead flat lay on the style-lock paper background. Place the dripper in the right third at a slight angle, with the spiral interior catching the light. Keep the left half completely empty and shadow-free for a headline block. A few loose coffee beans may sit near the foot but stay out of the empty left area. No text, no logo.",
    },
    {
      id: "detail-mechanism",
      role: "detail-mechanism",
      aspect: "2:3",
      reference: "source",
      candidates: 2,
      textZone: "right",
      copyFields: [
        {
          key: "headline",
          label: "Headline",
          value: "Not a smooth wall",
          evidence: "pilot sample brief · design notes",
        },
        {
          key: "body",
          label: "Body",
          value:
            "Stepped ribs hold the filter away from the ceramic so air escapes and the bed drains evenly.",
          evidence: "pilot sample brief · design notes",
        },
        {
          key: "spec-ribs",
          label: "Spec",
          value: "Rib pattern: spiral",
          evidence: "pilot sample brief · specs table",
        },
        {
          key: "spec-drain",
          label: "Spec",
          value: "Drain: 1 × 22 mm",
          evidence: "pilot sample brief · specs table",
        },
      ],
      promptFragment:
        "Diagram-style mechanism shot on the style-lock background, composed like a catalogue diagram. The dripper sits in the left half of the frame and stays small: its rightmost edge, including the handle, must stop before the vertical centre line. The entire right half is clean empty paper with no product, no shadow, no props and no vignette. Show the cone from a raised three-quarter angle with the interior and the spiral ribs clearly visible, and a clean cutaway of the near wall revealing the rib cross-section. Keep it photographic, not a flat vector infographic: real ceramic material, real light. No text, no labels, no arrows.",
    },
    {
      id: "detail-material",
      role: "detail-material",
      aspect: "2:3",
      reference: "source",
      candidates: 1,
      textZone: "bottom",
      copyFields: [
        {
          key: "headline",
          label: "Headline",
          value: "High-fired stoneware",
          evidence: "pilot sample brief · material",
        },
        {
          key: "spec-body",
          label: "Spec",
          value: "Body: high-fired stoneware",
          evidence: "pilot sample brief · specs table",
        },
        {
          key: "spec-glaze",
          label: "Spec",
          value: "Glaze: matte sand",
          evidence: "pilot sample brief · specs table",
        },
        {
          key: "spec-weight",
          label: "Spec",
          value: "Weight: 380 g",
          evidence: "pilot sample brief · specs table",
        },
      ],
      promptFragment:
        "Material close-up at a low angle, filling the top two thirds of the frame with the glaze surface, the rim thickness and the unglazed foot ring. Warm side light rakes across the texture so the speckle and the throwing lines read. The bottom third stays as calm out-of-focus paper background for a spec block. No text, no logo.",
    },
    {
      id: "detail-steps",
      role: "detail-steps",
      aspect: "2:3",
      reference: "source",
      candidates: 2,
      textZone: "bottom",
      copyFields: [
        {
          key: "step-1",
          label: "Step",
          value: "01 Rinse the filter",
          evidence: "pilot sample brief · brew guide",
        },
        {
          key: "step-2",
          label: "Step",
          value: "02 Add 15 g medium grind",
          evidence: "pilot sample brief · brew guide",
        },
        {
          key: "step-3",
          label: "Step",
          value: "03 Pour 250 ml at 92 °C",
          evidence: "pilot sample brief · brew guide",
        },
      ],
      promptFragment:
        "Three-panel brewing sequence stacked vertically, each panel the same width and the same warm light. Top panel: water rinsing a paper filter inside the dripper. Middle panel: ground coffee leveled in the filter. Bottom panel: a gooseneck kettle pouring in a slow spiral. Keep each panel in the upper part of its band and leave the bottom eighth of the whole image empty for step labels. No faces, no hands beyond the pouring wrist, no text, no numbers.",
    },
    {
      id: "detail-scene",
      role: "detail-scene",
      aspect: "2:3",
      reference: "source",
      candidates: 1,
      textZone: "top",
      copyFields: [
        {
          key: "headline",
          label: "Headline",
          value: "Made for small kitchens",
          evidence: "pilot sample brief · positioning",
        },
        {
          key: "body",
          label: "Body",
          value: "Sits on a 250 ml carafe and still clears most upper cabinets.",
          evidence: "pilot sample brief · dimensions",
        },
      ],
      promptFragment:
        "Environmental scene on an open kitchen shelf: the dripper beside a small carafe, a bag of coffee beans and one ceramic cup, in warm late-afternoon window light. Compose the objects in the lower two thirds and leave the top third as quiet wall for a headline block. No people, no readable packaging text, no brand marks.",
    },
    {
      id: "detail-compare",
      role: "detail-compare",
      aspect: "2:3",
      reference: "source",
      candidates: 1,
      textZone: "bottom",
      copyFields: [
        {
          key: "headline",
          label: "Headline",
          value: "One dripper, one or two cups",
          evidence: "pilot sample brief · brew guide",
        },
        {
          key: "row-1",
          label: "Row",
          value: "1 cup — 15 g coffee / 250 ml water",
          evidence: "pilot sample brief · brew guide",
        },
        {
          key: "row-2",
          label: "Row",
          value: "2 cups — 22 g coffee / 400 ml water",
          evidence: "pilot sample brief · brew guide",
        },
      ],
      promptFragment:
        "Comparison shot with two identical setups of the same dripper side by side, same camera height and same light. Left: the dripper over one small cup. Right: the same dripper over a taller two-cup carafe. The two products must be visibly the same object, same glaze, same handle. Both setups stay inside the upper 68 percent of the frame; the bottom 32 percent is empty paper with no product, no shadow, no props. No text, no numbers, no dividers.",
    },
    {
      id: "detail-trust",
      role: "detail-trust",
      aspect: "2:3",
      reference: "source",
      candidates: 1,
      textZone: "right",
      copyFields: [
        {
          key: "headline",
          label: "Headline",
          value: "In the box",
          evidence: "pilot sample brief · pack contents",
        },
        {
          key: "row-1",
          label: "Row",
          value: "Ceramic dripper × 1",
          evidence: "pilot sample brief · pack contents",
        },
        {
          key: "row-2",
          label: "Row",
          value: "Bamboo scoop × 1",
          evidence: "pilot sample brief · pack contents",
        },
        {
          key: "row-3",
          label: "Row",
          value: "Brew guide card × 1",
          evidence: "pilot sample brief · pack contents",
        },
      ],
      promptFragment:
        "Knolling flat lay on the style-lock paper background: the dripper, a small bamboo scoop and a plain unprinted card arranged in a tidy grid. All objects stay entirely inside the left 52 percent of the frame; the right 48 percent is empty paper with nothing on it. Shot directly overhead with soft even light. The card must stay completely blank. No text, no logo, no packaging box with printing.",
    },
  ],
});
