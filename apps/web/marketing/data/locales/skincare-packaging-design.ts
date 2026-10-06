const asset = (name: string) => `/guides/skincare-packaging-design/${name}.webp`;

export const skincarePackagingCase = {
  path: "/guides/skincare-packaging-design",
  trialUrl: "/canvas/new?example=skincare-packaging-design",
  title: "Skincare Packaging Design: From Concept to Campaign | Berryon",
  description:
    "Skincare packaging design in Berryon: compare three balm tin concepts, revise a visual detail, and build a product hero and campaign banner.",
  updated: "October 6, 2026",
  eyebrow: "An original packaging concept case",
  heading: "Skincare packaging design, from concept to campaign.",
  intro:
    "MELT is a fictional solid cleansing balm. We took one unbranded image through three packaging directions, revised the selected concept, and built a product hero and campaign banner. Every image below is a real output from a human-directed Berryon Canvas workflow.",
  heroNote: "Final visual concept · Cobalt packaging on a studio pedestal",
  contents: "On this page",
  sections: [
    ["starting-point", "The starting point"],
    ["directions", "Three directions"],
    ["revision", "The correction"],
    ["campaign", "Hero and campaign"],
    ["practical-notes", "Production limits"],
    ["questions", "Practical questions"],
  ],
  briefLabel: "The brief",
  brief:
    "Design packaging for MELT, an original solid cleansing balm in two low, wide tins: one closed and one open. Keep the vessel shape and product relationship recognizable. Explore clearly different visual identities before choosing a direction.",
  starterPrompt:
    "Create one Quiet Metal packaging concept for MELT, a fictional solid cleansing balm, using the attached source image as the visual reference. Preserve the two low, wide tins, one closed and one open, their proportions, placement, and visible balm surface. Restyle the tins in brushed champagne metal with small black MELT typography. Keep a light studio background and soft product photography lighting. Show only this single direction; do not create a comparison grid, campaign banner, extra vessels, ingredient text, weight labels, or product claims.",
  source: {
    src: asset("source"),
    alt: "Unbranded pale-peach cleansing balm tins, one closed and one open, on a light studio background",
    caption:
      "Starting image · AI-generated unbranded product photograph, not a manufactured product",
    width: 1024,
    height: 1024,
  },
  sourceHeading: "Start with the vessel, then test the identity.",
  sourceBody:
    "The source established the two-tin form, low profile, and open balm surface. We treated it as a visual reference, not as a dieline or a physical sample. Berryon Agent created the first packaging direction from the brief; the remaining directions were requested separately in Canvas Image mode with the source selected as a reference.",
  directionsHeading: "Three skincare packaging design directions.",
  directionsBody:
    "Holding the product format steady made the design differences easier to judge: restrained metal, high-contrast color, or expressive warm graphics.",
  directions: [
    {
      number: "01",
      name: "Quiet Metal",
      summary: "Brushed champagne metal and small black type make the material the main signal.",
      image: {
        src: asset("quiet-metal"),
        alt: "Two MELT cleansing balm tins in brushed champagne metal with small black lettering",
        caption: "Direction 1 · Quiet Metal",
        width: 1024,
        height: 1024,
      },
    },
    {
      number: "02",
      name: "Cobalt / Cream",
      summary:
        "Cobalt tins and large geometric cream lettering give MELT a stronger shelf presence.",
      image: {
        src: asset("cobalt-cream"),
        alt: "Two cobalt-blue MELT cleansing balm tins with large cream lettering and an extra cream semicircle on the closed tin",
        caption: "Direction 2 · Cobalt / Cream, before correction",
        width: 1024,
        height: 1024,
      },
    },
    {
      number: "03",
      name: "Sunrise / Clay",
      summary:
        "Terracotta and peach curves push the same tins toward a warmer, more graphic voice.",
      image: {
        src: asset("sunrise-clay"),
        alt: "Two terracotta MELT cleansing balm tins with peach curved graphics and chunky cream lettering",
        caption: "Direction 3 · Sunrise / Clay",
        width: 1024,
        height: 1024,
      },
    },
  ],
  revisionHeading: "A good direction still needed a correction.",
  revisionBody:
    "We selected Cobalt / Cream, then gave Canvas Image mode one correction request: keep the tins and typography, remove an unrequested cream semicircle from the closed tin's front, and fix the tiny 75 g side lettering. The revised image removed the semicircle, but the side-text part did not fully succeed. We did not treat it as finished packaging artwork.",
  revisionTip:
    "To make a similar edit, select the image as a reference with @ in Canvas and describe only the element to change. Inspect the new result at full size before carrying it forward.",
  refined: {
    src: asset("cobalt-refined"),
    alt: "Revised cobalt MELT tins with the unwanted cream semicircle removed from the closed tin",
    caption: "Actual revision · Semicircle removed; small side lettering still needs manual repair",
    width: 1024,
    height: 1024,
  },
  campaignHeading: "Carry the chosen look into useful layouts.",
  campaignBody:
    "The refined cobalt direction became a square product hero with two tins on a cobalt pedestal against a cream curved backdrop. For the wide banner, the tins move to the right and leave open space on the left for editable campaign copy. The hero also omits the problematic small side weight label; neither image is a print proof.",
  hero: {
    src: asset("product-hero"),
    alt: "Two cobalt MELT cleansing balm tins on a cobalt pedestal against a cream curved studio backdrop",
    caption: "Product hero · Final selected visual concept",
    width: 1024,
    height: 1024,
  },
  banner: {
    src: asset("campaign-banner"),
    alt: "Wide MELT campaign visual with cobalt cleansing balm tins on the right and open cream space on the left",
    caption: "Campaign banner · Product right, open space left for later editable copy",
    width: 1536,
    height: 864,
  },
  processNote:
    "This was a directed Canvas workflow. Berryon Agent generated the unbranded source and Quiet Metal direction, but produced only one of the three requested concepts. A later Agent call inspected an image without submitting new work. We generated the other directions, the correction, the hero, and the banner through explicit Canvas Image mode requests with selected references.",
  limitsHeading: "What this concept is ready for—and what it is not.",
  limitsBody:
    "These images are useful for exploring identity, composition, and campaign placement. They are not a dieline, CAD model, ingredient or formulation specification, compliant label, print-ready artwork, or supplier proof. Redraw and verify all small copy, weight marks, ingredients, and required labeling before production.",
  fdaLinkLabel: "FDA cosmetics labeling guide",
  fdaLinkIntro: "For U.S. cosmetics labeling, consult the",
  faqHeading: "Practical questions",
  faqs: [
    {
      question: "How do I compare packaging directions in Berryon?",
      answer:
        "Start with a clear product image and one brief. Select the source as a reference, ask for distinct visual directions one at a time, and keep the results together on the Canvas so you can compare the same vessel across styles.",
    },
    {
      question: "Can I use the generated text on a printed tin?",
      answer:
        "Treat generated lettering as a visual draft, not approved print artwork. Inspect the display type, then verify and redraw small labels, weights, ingredients, and required information in editable design files. The 75 g side lettering in this case remained malformed after the correction request.",
    },
    {
      question: "Does the campaign banner open as an editable Berryon template?",
      answer:
        "The button opens a new Canvas with the MELT source image selected as a reference and an editable prompt for the first Quiet Metal direction. Review or change the prompt, then choose Generate when you are ready. The completed directions, hero, and campaign banner are not preloaded as an editable project, and generated concepts still need production review.",
    },
  ],
  relatedHeading: "Keep exploring",
  canvasGuideLabel: "See the broader Canvas guide",
  toolsLabel: "Explore image tools",
  ctaHeading: "Start your own MELT packaging direction.",
  ctaBody:
    "Open Canvas with the MELT source reference and an editable Quiet Metal prompt ready. Review the prompt and choose Generate to make your first direction. The full case and finished results are not preloaded; concepts are not print-ready artwork.",
  ctaLabel: "Try the MELT brief in Canvas",
  openFullImage: "Open full image",
} as const;
