/**
 * The 80s style tool page lives in its own module so the shared tool registry stays under the
 * file-size limit. `toolPages` parses and validates the merged list.
 */
export const eightiesToolPage = {
  slug: "ai-80s-style",
  route: "/ai-80s-style",
  title: "80s Style AI Photo Filter",
  description:
    "Upload a photo and turn it into a 1980s studio portrait: soft-focus glamour light, a pastel backdrop, feathered hair and bold blush, with the same faces, pose and framing.",
  heroMode: "reference-redraw",
  primaryKeyword: "80s style ai",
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
      question: "How does the 80s style AI work?",
      answer:
        "Upload one photo and Berryon applies a tested 1980s studio-portrait recipe: soft-focus glamour light, a pastel backdrop, era hair and makeup, and warm film colour. Keep the result or continue editing it on the canvas.",
    },
    {
      question: "Which photos work best?",
      answer:
        "Clear, evenly lit photos with visible faces. One person, a couple, friends or a family group all work; sunglasses, masks and heavy occlusion are the main things to avoid.",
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
    {
      question: "Do I need to write an 80s prompt?",
      answer:
        "No. Berryon applies the 1980s studio-portrait direction automatically. Use only photos you own or have permission to edit.",
    },
  ],
  seo: {
    title: "80s Style AI: Photo to 1980s Studio Portrait | Berryon",
    description:
      "Turn a photo into a 1980s studio portrait with soft-focus glamour light, pastel backdrops and era styling, while keeping the same faces and pose.",
    canonicalPath: "/ai-80s-style",
  },
};
