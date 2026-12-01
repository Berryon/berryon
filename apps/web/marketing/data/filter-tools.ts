import type { MarketingToolPage } from "./schemas";

export const filterToolPages: MarketingToolPage[] = [
  {
    slug: "bald-filter",
    route: "/bald-filter",
    title: "Bald Filter",
    description:
      "Upload an adult portrait and preview a bald look while keeping the same person, outfit, framing, and background. This is a creative edit, not a hair-loss prediction.",
    heroMode: "reference-redraw",
    primaryKeyword: "bald filter",
    requiresReferenceImage: true,
    relatedTools: ["buzz-cut-filter", "ai-age-filter", "ai-character-sheet-generator"],
    promptPresetIds: [],
    faqs: [
      {
        question: "Can I see what I would look like bald without shaving?",
        answer:
          "Yes. Upload a clear adult portrait and generate a bald edit. It is a creative preview, not a photograph of a real shave or a prediction of future hair loss.",
      },
      {
        question: "Will the edit keep my face, outfit, and background?",
        answer:
          "The default instruction preserves the same person, expression, pose, clothes, framing, and background. Removing hair can still change the head shape, lighting, and face proportions, so inspect the result.",
      },
      {
        question: "Does the bald filter work for women and all hair types?",
        answer:
          "It can run on any adult portrait, but results vary. Short or thin hair usually leaves a cleaner scalp; long or curly hair may leave stubble, patches, or a different hairline.",
      },
      {
        question: "Do I need an account or credits?",
        answer:
          "Yes. The upload preview is local, but generating the edited image requires sign-in and Berryon credits. Use only photos you own or have permission to edit.",
      },
      {
        question: "Can I upload a photo of someone else?",
        answer:
          "Only with their permission. Do not upload public figures, celebrities, or images of children. The provider may refuse a photo that fails its likeness review.",
      },
      {
        question: "Is this a medical or hair-loss prediction tool?",
        answer:
          "No. It is an illustrative image edit, not a medical assessment, a hair-loss forecast, or an identity verification.",
      },
    ],
    seo: {
      title: "Bald Filter: See Yourself Bald, Same Face & Outfit | Berryon",
      description:
        "Upload an adult portrait and preview a bald look while keeping the same person, outfit, and background. Editable prompt, real examples, credits required.",
      canonicalPath: "/bald-filter",
    },
  },
  {
    slug: "buzz-cut-filter",
    route: "/buzz-cut-filter",
    title: "Buzz Cut Filter",
    description:
      "Upload an adult portrait and preview a short buzz cut while keeping the same person, outfit, framing, and background. This is a creative edit, not a barber-exact preview.",
    heroMode: "reference-redraw",
    primaryKeyword: "buzz cut filter",
    requiresReferenceImage: true,
    relatedTools: ["bald-filter", "ai-age-filter", "photo-to-cartoon"],
    promptPresetIds: [],
    faqs: [
      {
        question: "Can I preview a buzz cut before cutting my hair?",
        answer:
          "Yes. Upload a clear adult portrait and generate a short-crop edit. It is a creative preview, not a photograph of a real haircut.",
      },
      {
        question: "Can I choose the length or fade?",
        answer:
          "You can describe a 3–5 mm buzz, a slightly longer crew cut, a fade, or a textured crop in the editable prompt. The model interprets the direction; it does not measure exact millimetres.",
      },
      {
        question: "Will the edit keep my face, outfit, and background?",
        answer:
          "The default instruction preserves the same person, expression, pose, clothes, framing, and background. The hairline, head shape, and shadows can still change, so inspect the result.",
      },
      {
        question: "Does it work with long or curly hair?",
        answer:
          "It can, but long or curly hair is harder. The result may leave patches, stubble, or a different hairline. Check the edit before using it as a reference for a real cut.",
      },
      {
        question: "Do I need an account or credits?",
        answer:
          "Yes. The upload preview is local, but generating the edited image requires sign-in and Berryon credits. Use only photos you own or have permission to edit.",
      },
      {
        question: "Can I upload a photo of someone else?",
        answer:
          "Only with their permission. Do not upload public figures, celebrities, or images of children. The provider may refuse a photo that fails its likeness review.",
      },
    ],
    seo: {
      title: "Buzz Cut Filter: See Yourself With a Buzz Cut | Berryon",
      description:
        "Upload an adult portrait and preview a 3–5 mm buzz cut or short crop while keeping the same person and scene. Editable prompt, real examples, credits required.",
      canonicalPath: "/buzz-cut-filter",
    },
  },
  {
    slug: "ai-hair-color-changer",
    route: "/ai-hair-color-changer",
    title: "AI Hair Color Changer",
    description:
      "Upload an adult portrait and preview a new hair color while keeping the same person, haircut, outfit, framing, and background. This is a creative preview, not a dye or salon simulation.",
    heroMode: "reference-redraw",
    primaryKeyword: "ai hair color changer",
    requiresReferenceImage: true,
    relatedTools: ["bald-filter", "buzz-cut-filter", "ai-age-filter", "photo-to-illustration"],
    promptPresetIds: [],
    faqs: [
      {
        question: "Can I see a new hair color without dyeing my hair?",
        answer:
          "Yes. Upload a clear adult portrait and generate an edit where only the hair color changes. It is a creative preview, not a photograph of a real dye job and not a prediction of how a specific product will look.",
      },
      {
        question: "Will my face, haircut, and background stay the same?",
        answer:
          "The default instruction preserves the same person, expression, skin tone, pose, clothes, framing, lighting, and background, and keeps the haircut, length, and parting unchanged. Hair color changes how the strands catch light, so inspect the hairline and highlights in the result.",
      },
      {
        question: "How many colors can I try?",
        answer:
          "One generated image carries one color, but the prompt is editable: name the shade you want, generate, then re-run with another shade. Saving each result to the same canvas project lets you compare them as a color board.",
      },
      {
        question: "Does it work on dark or previously dyed hair?",
        answer:
          "It can run on any adult portrait, but results vary. Very dark hair going several shades lighter, or heavily highlighted hair going darker, may lose strand texture or look flat. Inspect the result before using it as a reference.",
      },
      {
        question: "Do I need an account or credits?",
        answer:
          "Yes. The upload preview is local, but generating the edited image requires sign-in and Berryon credits. Use only photos you own or have permission to edit.",
      },
      {
        question: "Can I upload a photo of someone else?",
        answer:
          "Only with their permission. Do not upload public figures, celebrities, or images of children. The provider may refuse a photo that fails its likeness review.",
      },
    ],
    seo: {
      title: "AI Hair Color Changer: Try a New Shade on Your Own Photo | Berryon",
      description:
        "Upload an adult portrait and preview a new hair color while keeping the same face, haircut, outfit, and background. Editable prompt, real examples, credits required.",
      canonicalPath: "/ai-hair-color-changer",
    },
  },
];
