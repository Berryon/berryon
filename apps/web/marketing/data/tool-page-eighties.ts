/**
 * The 80s style tool page lives in its own module so the shared tool registry stays under the
 * file-size limit. `toolPages` parses and validates the merged list.
 */
export const eightiesToolPage = {
  slug: "ai-80s-style",
  route: "/ai-80s-style",
  title: "What Would I Look Like in the 80s?",
  description:
    "Upload a photo and see yourself in the 80s: soft-focus studio light, feathered hair, bold blush and a pastel backdrop, with the same face, pose and framing.",
  heroMode: "reference-redraw",
  primaryKeyword: "80s photo filter",
  requiresReferenceImage: true,
  relatedTools: [
    "ai-age-filter",
    "ai-vintage-poster-maker",
    "photo-to-oil-painting",
    "retro-geometric-poster-maker",
  ],
  promptPresetIds: ["photo-to-80s-style"],
  faqs: [
    {
      question: "What will I look like in the 80s?",
      answer:
        "Upload one photo and Berryon retakes it as a 1980s mall studio portrait: a pastel backdrop, warm flash, feathered hair, bold blush and era clothing. The face, pose and framing stay yours, so the answer is you, styled for that decade.",
    },
    {
      question: "How does the 80s photo filter work?",
      answer:
        "The recipe is applied automatically to the photo you upload. It is a generative restyle, not a colour preset: it changes hair, makeup, wardrobe, background and lighting while preserving the people.",
    },
    {
      question: "Which photos work best?",
      answer:
        "Clear, evenly lit photos with visible faces. One person, a couple, friends or a family group all work; sunglasses, masks and heavy occlusion are the main things to avoid.",
    },
    {
      question: "Can I make an 80s yearbook photo or a glamour shot?",
      answer:
        "Yes. The recipe is a 1980s studio portrait, which covers both readings: upload a head-and-shoulders photo for the yearbook look, or a half-body photo for the mall glamour-shot framing.",
    },
    {
      question: "Will the result still look like the same people?",
      answer:
        "The recipe preserves headcount, facial structure, expression, gaze, pose, framing and camera angle. Hair, makeup, wardrobe, background and colour grade are what change.",
    },
    {
      question: "Does the AI add text or logos to the photo?",
      answer:
        "No. The recipe explicitly removes and forbids letters, numbers, logos, watermarks, borders and frames.",
    },
  ],
  seo: {
    title: "What Would I Look Like in the 80s? 80s Photo Filter | Berryon",
    description:
      "See yourself in the 80s. Upload one photo for a 1980s studio portrait: soft-focus light, feathered hair, bold blush, pastel backdrop. Same face and pose.",
    canonicalPath: "/ai-80s-style",
  },
};
