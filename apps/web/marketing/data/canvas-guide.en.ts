import type { CanvasGuide, GuideImage } from "./canvas-guide";

const reviewedAt = "2026-09-17T13:08:00.000Z";
const reviewedBy = "Codex visual QA";

const agentWorkflow: GuideImage = {
  src: "/guides/canvas/en/kiro-agent-workflow.webp",
  alt: "Berryon Agent creating a KIRO campaign banner beside the generated brand visuals",
  caption: "Actual workflow · Brief, reference, generation, and result on one canvas",
  width: 1656,
  height: 992,
};

const canvasWorkflow: GuideImage = {
  src: "/guides/canvas/en/kiro-canvas-workflow.webp",
  alt: "KIRO product directions and campaign assets arranged together on the Berryon canvas",
  caption: "Actual canvas · The complete KIRO visual system in one workspace",
  width: 1656,
  height: 992,
};

const studio: GuideImage = {
  src: "/guides/canvas/en/kiro-studio.webp",
  alt: "KIRO sparkling yuzu tea can in a bright white studio setting",
  caption: "Direction 1 · Bright studio product visual",
  width: 1600,
  height: 1600,
};

const editorial: GuideImage = {
  src: "/guides/canvas/en/kiro-editorial.webp",
  alt: "KIRO sparkling yuzu tea can surrounded by fresh yuzu in an editorial composition",
  caption: "Direction 2 · Ingredient-led editorial visual",
  width: 1600,
  height: 1600,
};

const night: GuideImage = {
  src: "/guides/canvas/en/kiro-night.webp",
  alt: "KIRO sparkling yuzu tea can in a dark electric blue night campaign",
  caption: "Refined direction · Electric night campaign",
  width: 1600,
  height: 1600,
};

const transparent: GuideImage = {
  src: "/guides/canvas/en/kiro-transparent.webp",
  alt: "KIRO sparkling yuzu tea can isolated on a transparent background",
  caption: "Reusable asset · Product with transparency",
  width: 1600,
  height: 1600,
};

const landscape: GuideImage = {
  src: "/guides/canvas/en/kiro-landscape.webp",
  alt: "Wide KIRO sparkling yuzu tea campaign banner generated from the approved product direction",
  caption: "Channel adaptation · 3:2 campaign banner",
  width: 1600,
  height: 1066,
};

export const canvasGuideEn = {
  meta: {
    title: "Berryon Canvas Guide | Build a Brand Visual System with AI",
    description:
      "See how Berryon Agent turns one brand brief into product directions, a refined hero, a transparent asset, and a 3:2 campaign banner on one canvas.",
    canonicalPath: "/guides/canvas",
    socialImage: agentWorkflow.src,
  },
  hero: {
    eyebrow: "Berryon · Agent canvas guide",
    title: "Brief once. Build the whole visual system.",
    lead: "We created KIRO, a fictional sparkling yuzu tea brand, to show the real workflow: give Berryon Agent one brief, compare directions, refine the strongest idea, and adapt it for delivery without leaving the canvas.",
    primaryImage: agentWorkflow,
  },
  sections: [
    {
      id: "generate",
      number: "01",
      eyebrow: "Brief the Agent",
      title: "Start with the brand, not a blank prompt.",
      lead: "The brief defined KIRO as a crisp, modern yuzu drink with bold cobalt typography. Berryon Agent turned that direction into two distinct product visuals we could judge side by side.",
      useCase:
        "Use this when you know the product and audience, but still need to discover the right visual direction.",
      location:
        "Open the canvas, describe the brand to Berryon Agent, and ask for contrasting directions.",
      evidence: {
        input: agentWorkflow,
        productState: canvasWorkflow,
        outputs: [studio, editorial],
        operationSummary:
          "Submitted two SeedDream 4.5 tasks from one KIRO brand brief and compared the returned directions on the canvas.",
        modelLabel: "Berryon Agent · SeedDream 4.5",
        taskIds: ["c8abf475-4024-46ea-aadc-4b8fedea52d7", "c1dc24b5-f23e-4d3c-862c-9d3418f58333"],
        producedAt: "2026-09-17T12:55:00.000Z",
        reviewedAt,
        reviewedBy,
      },
    },
    {
      id: "remix",
      number: "02",
      eyebrow: "Refine a direction",
      title: "Keep the identity. Change the campaign mood.",
      lead: "The bright studio direction established the packaging. We kept the KIRO identity and pushed the campaign into a darker, electric-blue world with sharper contrast and nightlife energy.",
      useCase:
        "Use this when the product identity works, but the campaign needs a more specific mood or audience signal.",
      location: "Select the strongest result and ask Berryon Agent to evolve its art direction.",
      evidence: {
        input: studio,
        productState: canvasWorkflow,
        outputs: [night],
        steps: [
          {
            number: "01",
            eyebrow: "Give direction",
            title: "Select the approved image and describe the change.",
            description:
              "Berryon Agent can use the selected canvas image as context, so the next request starts from an approved visual instead of an empty prompt.",
            callout: "Agent · Selected reference",
            image: agentWorkflow,
          },
          {
            number: "02",
            eyebrow: "Review the result",
            title: "Compare the new campaign mood with the original.",
            description:
              "The product name, can design, and yuzu cues stay recognizable while the lighting and atmosphere move into a bolder campaign direction.",
            callout: "Result · Electric night",
            image: night,
          },
        ],
        operationSummary:
          "Remixed the approved KIRO product direction into an electric night campaign while preserving its brand cues.",
        modelLabel: "Berryon Agent · SeedDream 4.5",
        taskIds: ["f3d4792e-e64b-4722-8c35-504513e19f72"],
        producedAt: "2026-09-17T13:02:10.117Z",
        reviewedAt,
        reviewedBy,
      },
    },
    {
      id: "remove-background",
      number: "03",
      eyebrow: "Prepare an asset",
      title: "Turn the approved product into something reusable.",
      lead: "A campaign image is useful; an isolated product asset is flexible. Background removal returns the can with transparency so it can move into product pages, layouts, and future campaigns.",
      useCase:
        "Use this when the subject needs to be placed into multiple layouts without rebuilding the product image.",
      location: "Select the product image and choose Remove Background from the canvas toolbar.",
      evidence: {
        input: studio,
        productState: canvasWorkflow,
        outputs: [transparent],
        steps: [
          {
            number: "01",
            eyebrow: "Choose the source",
            title: "Use the cleanest product direction as the input.",
            description:
              "A clear subject boundary gives the reusable asset the best starting point while the original image remains on the canvas.",
            callout: "Input · Studio product",
            image: studio,
          },
          {
            number: "02",
            eyebrow: "Review the asset",
            title: "Keep the isolated product beside the campaign work.",
            description:
              "The processed image returns with transparency and stays next to the source for immediate comparison and reuse.",
            callout: "Result · Transparent product",
            image: transparent,
          },
        ],
        operationSummary:
          "Submitted the clean KIRO product visual to BRIA RMBG 2.0 and verified the transparent output.",
        modelLabel: "BRIA RMBG 2.0",
        taskIds: ["a23cc326-60d7-4ec9-9c66-fbddf56dfc99"],
        producedAt: "2026-09-17T13:03:32.028Z",
        reviewedAt,
        reviewedBy,
      },
    },
    {
      id: "reframe",
      number: "04",
      eyebrow: "Adapt a channel",
      title: "Turn one approved direction into a campaign banner.",
      lead: "We selected the KIRO product direction and asked Berryon Agent for a 3:2 launch banner. The result adds real layout space while keeping the product and brand language intact.",
      useCase:
        "Use this when a square key visual needs a credible wide-format adaptation for ads, covers, or landing pages.",
      location:
        "Select the source image, then ask Berryon Agent for the target format and composition.",
      evidence: {
        input: studio,
        productState: agentWorkflow,
        outputs: [landscape],
        steps: [
          {
            number: "01",
            eyebrow: "Set the format",
            title: "Reference the approved image and name the new channel.",
            description:
              "The selected image supplies the brand context. The request adds the 3:2 ratio and asks for usable negative space rather than stretching the square source.",
            callout: "Agent · 3:2 adaptation",
            image: agentWorkflow,
          },
          {
            number: "02",
            eyebrow: "Review the result",
            title: "Get a new composition built for the wider frame.",
            description:
              "The output preserves KIRO's product identity while rebuilding the environment as a wide campaign asset.",
            callout: "Result · Campaign banner",
            image: landscape,
          },
        ],
        operationSummary:
          "Used the selected KIRO image as a reference in a SeedDream 4.5 edit request and generated a new 3:2 composition.",
        modelLabel: "Berryon Agent · SeedDream 4.5",
        taskIds: ["dd09478a-ea45-4a3f-b07d-2e49a15b578c"],
        producedAt: "2026-09-17T13:07:51.689Z",
        reviewedAt,
        reviewedBy,
      },
    },
    {
      id: "split-layers",
      number: "05",
      eyebrow: "Keep the system together",
      title: "Review every deliverable on one canvas.",
      lead: "The useful result is not one isolated image. It is a connected set of directions, campaign assets, and reusable product material that the team can compare and continue from.",
      useCase:
        "Use the canvas as the visual source of truth when a campaign grows beyond a single image or format.",
      location: "Fit the canvas to review the full system, then continue from any selected asset.",
      evidence: {
        input: studio,
        productState: canvasWorkflow,
        outputs: [editorial, night, transparent, landscape],
        operationSummary:
          "Reviewed the KIRO directions, refined campaign, transparent product, and 3:2 adaptation together on the same canvas.",
        modelLabel: "Berryon Canvas",
        taskIds: [
          "c8abf475-4024-46ea-aadc-4b8fedea52d7",
          "c1dc24b5-f23e-4d3c-862c-9d3418f58333",
          "f3d4792e-e64b-4722-8c35-504513e19f72",
          "a23cc326-60d7-4ec9-9c66-fbddf56dfc99",
          "dd09478a-ea45-4a3f-b07d-2e49a15b578c",
        ],
        producedAt: "2026-09-17T13:08:00.000Z",
        reviewedAt,
        reviewedBy,
      },
    },
  ],
  cta: {
    eyebrow: "Your brand, on canvas",
    title: "Start with a brief. Leave with a visual system.",
    label: "Open Berryon Canvas",
  },
} as const satisfies CanvasGuide;
