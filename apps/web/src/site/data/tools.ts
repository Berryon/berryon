import { MARKETING_BILLING } from "../lib/format-usd";
import { DEFAULT_LOCALE, type MarketingLocale } from "../lib/i18n";
import { MARKETING_PRICES } from "../lib/marketing-price";
import { commercialToolPages } from "./commercial-tools";
import { filterToolPages } from "./filter-tools";
import { jaToolPageCopy } from "./locales/tools.ja";
import { koToolPageCopy } from "./locales/tools.ko";
import { zhToolPageCopy } from "./locales/tools.zh-CN";
import { toolPageSchema } from "./schemas";

const removeBackgroundPrice = MARKETING_PRICES.removeBackground;
const upscaleOneMpPrice = MARKETING_PRICES.upscaleOneMegapixel;
const upscaleMpPrice = MARKETING_PRICES.upscalePerMegapixel;
const logoPrice = MARKETING_PRICES.logo;
const logoAltPrice = MARKETING_PRICES.logoAlt;
const characterSheetPrice = MARKETING_PRICES.characterSheet;
const signupBalance = MARKETING_BILLING.signupBalance;

export const inlineMarketingToolSlugs = [
  "ai-watermark-remover",
  "ai-logo-generator",
  "ai-character-sheet-generator",
  "ai-age-filter",
  "bald-filter",
  "buzz-cut-filter",
  "ai-hair-color-changer",
  "ai-product-photography",
  "photo-restoration",
] as const;

export type InlineMarketingToolSlug = (typeof inlineMarketingToolSlugs)[number];

const inlineMarketingToolSlugSet = new Set<string>(inlineMarketingToolSlugs);

const rawToolPages = [
  {
    slug: "ai-background-remover",
    route: "/ai-background-remover",
    title: "AI Background Remover: transparent PNG for hair, fur, and glass",
    description: `Upload one JPG, PNG, or WebP up to 20 MB. Check hair, fur, and glass, then continue the cutout in the Berryon canvas. Sign-in required, ${removeBackgroundPrice} per image.`,
    heroMode: "operation-upload",
    primaryKeyword: "AI background remover",
    relatedTools: ["ai-watermark-remover", "ai-image-upscaler", "ai-age-filter"],
    promptPresetIds: [],
    faqs: [
      {
        question: "Which files can I use with the AI background remover?",
        answer:
          "Use one JPG, PNG, or WebP image up to 20 MB. Choose an image you own or have permission to edit.",
      },
      {
        question: "Does background removal require an account or a balance?",
        answer: `Yes. You can preview the selected file locally, but running the task requires sign-in and a balance. Each image costs ${removeBackgroundPrice}.`,
      },
      {
        question: "Will the result have a transparent background?",
        answer:
          "Yes. You get a transparent cutout. Check it on the checkerboard and on a dark backdrop before you publish.",
      },
      {
        question: "Does it keep hair and fur?",
        answer:
          "Fine hair and fur are the edges to inspect. The Samoyed and curly-hair examples on this page are real cutouts from this model. Zoom the halo, then repaint in the canvas if a strand drops.",
      },
      {
        question: "Can it cut out glass and transparent objects?",
        answer:
          "Clear glass, ice, and a glass straw are harder than solid objects. Compare the latte on a dark backdrop. A rim may thin out; fix it in the canvas if needed.",
      },
      {
        question: "Which edges are hardest to remove cleanly?",
        answer:
          "Hair, fur, glass, fine leaves, thin spokes, and low-contrast edges. Zoom those before you export.",
      },
      {
        question: "What should I do after removing the background?",
        answer:
          "Continue with the same cutout in the Berryon canvas. Repaint any edge that dropped, then export.",
      },
    ],
    seo: {
      title: "AI Background Remover – Transparent PNG Cutouts for Hair, Fur & Glass | Berryon",
      description: `Make a transparent PNG and keep hair, fur, and glass edges. Continue the cutout in the Berryon canvas. Sign-in required, ${removeBackgroundPrice} per image.`,
      canonicalPath: "/ai-background-remover",
    },
  },
  {
    slug: "ai-watermark-remover",
    route: "/ai-watermark-remover",
    title: "Proof stamps, corner logos, and PREVIEW tiles",
    description:
      "On sneaker shots, travel photos, and desk renders you own. Berryon rebuilds the covered pixels and leaves real labels, signatures, and copyright lines in place.",
    heroMode: "reference-redraw",
    primaryKeyword: "AI watermark remover",
    requiresReferenceImage: true,
    relatedTools: ["ai-background-remover", "ai-image-upscaler", "photo-restoration"],
    promptPresetIds: ["automatic-watermark-cleanup"],
    faqs: [
      {
        question: "Which marks can I remove?",
        answer:
          "Proof stamps, corner logos, timestamps, and tiled PREVIEW marks on images you own or have permission to edit.",
      },
      {
        question: "Can I remove stock-photo or creator watermarks?",
        answer:
          "No. Berryon should not be used to remove rights notices, stock watermarks, creator signatures, or copyright markings from third-party images.",
      },
    ],
    seo: {
      title: "AI Watermark Remover: Proof Stamps, Corner Logos & PREVIEW | Berryon",
      description:
        "Remove proof stamps, corner logos, and tiled PREVIEW marks from photos and renders you own. Berryon rebuilds covered pixels while real labels stay.",
      canonicalPath: "/ai-watermark-remover",
    },
  },
  {
    slug: "ai-image-upscaler",
    route: "/ai-image-upscaler",
    title: "AI image upscale",
    description: `Upload one photo for an AI image upscale. Berryon's AI upscaler, labeled HD Restore in the app, infers edges and texture instead of stretching pixels. A 2× run on a 1-megapixel photo costs ${upscaleOneMpPrice}, and a large image costs more.`,
    heroMode: "operation-upload",
    primaryKeyword: "AI image upscaler",
    relatedTools: ["ai-background-remover", "ai-watermark-remover", "ai-age-filter"],
    promptPresetIds: [],
    faqs: [
      {
        question: "What does an AI image upscale do here?",
        answer:
          "Upload one photo. Berryon makes a 2× image and infers edge and texture detail. This page is the AI image upscaler, labeled HD Restore in the app.",
      },
      {
        question: "How is an AI upscaler different from a resizer?",
        answer: `A browser resize changes pixel dimensions only and stays on your device. This AI upscaler needs a sign-in. It costs ${upscaleMpPrice} per megapixel of output, so a 2× run on a 1-megapixel photo is ${upscaleOneMpPrice} and a large image costs more.`,
      },
      {
        question: "What should I check in the upscaled image?",
        answer:
          "Faces, labels, small type, and repeating texture. The model can invent detail that was not in the photo.",
      },
    ],
    seo: {
      title: "AI Image Upscale | AI Upscaler | Berryon",
      description: `AI image upscale with an AI image upscaler on Berryon. Upload a photo, get a 2× result, and check faces, type, and texture. A 2× run on a 1-megapixel photo costs ${upscaleOneMpPrice}.`,
      canonicalPath: "/ai-image-upscaler",
    },
  },
  {
    slug: "ai-logo-generator",
    route: "/ai-logo-generator",
    title: "AI Logo Generator",
    description: `A square logo costs ${logoPrice} on GPT Image 2.6 Flare or ${logoAltPrice} on Nano Banana 2.1. Try sculptural initials, playful lettering, or a symbol, then keep editing the image in the canvas.`,
    heroMode: "prompt-composer",
    primaryKeyword: "AI logo generator",
    relatedTools: ["photo-restoration", "ai-image-upscaler", "ai-background-remover"],
    promptPresetIds: [],
    faqs: [
      {
        question: "How much does the AI logo generator cost?",
        answer: `A square logo costs ${logoPrice} on GPT Image 2.6 Flare, the default, or ${logoAltPrice} on Nano Banana 2.1. New accounts start with ${signupBalance} of balance.`,
      },
      {
        question: "Can I generate a logo directly on this page?",
        answer:
          "Yes. Choose one of eight directions, write a brand name and a few words about it, sign in, and generate one concept.",
      },
      {
        question: "Is the generated logo final trademark artwork?",
        answer:
          "No. Treat the first output as concept art. Check originality, rebuild final vectors, and do trademark review before publishing.",
      },
    ],
    seo: {
      title: "AI Logo Generator | Berryon",
      description: `AI logo generator on Berryon. A square logo costs ${logoPrice} on GPT Image 2.6 Flare or ${logoAltPrice} on Nano Banana 2.1.`,
      canonicalPath: "/ai-logo-generator",
    },
  },
  {
    slug: "ai-character-sheet-generator",
    route: "/ai-character-sheet-generator",
    title: "AI Character Sheet Generator & Turnaround",
    description:
      "Upload one character and get a turnaround reference sheet: front, three-quarter, side, back, expressions, and a palette.",
    heroMode: "reference-redraw",
    primaryKeyword: "AI character sheet generator",
    requiresReferenceImage: true,
    relatedTools: ["photo-restoration", "ai-logo-generator", "ai-image-upscaler"],
    promptPresetIds: ["character-sheet-turnaround", "archive-official-character-reference-sheet"],
    faqs: [
      {
        question: "Can I create a character turnaround with AI?",
        answer:
          "Yes. Upload one character and Berryon puts front, three-quarter, side, and back on a single sheet, with expression close-ups and a palette. Review the face, clothing, and proportions before you reuse it.",
      },
      {
        question: "Can I make a character reference sheet from an existing image?",
        answer:
          "Yes. The result is one visual reference for the character you upload, with the same identity, clothing, and colors across the views. Check alignment before animation or 3D work.",
      },
      {
        question: "How does the AI character sheet generator work on Berryon?",
        answer: `Upload a clear image of a character you own or can use, sign in, and generate. The multi-view direction is already set. One sheet costs ${characterSheetPrice}. New accounts start with ${signupBalance} of balance.`,
      },
      {
        question: "What upload keeps the character consistent?",
        answer:
          "Use a clear view of the face, hair, clothing, accessories, and colors. Then compare every panel. Hands, seams, and proportions can still drift between views.",
      },
    ],
    seo: {
      title: "AI Character Sheet Generator: Consistent Turnaround | Berryon",
      description: `Keep the same face, outfit, and colors across front, side, and back views. One turnaround reference sheet with expressions and a palette. One sheet costs ${characterSheetPrice}.`,
      canonicalPath: "/ai-character-sheet-generator",
    },
  },
  {
    slug: "ai-age-filter",
    route: "/ai-age-filter",
    title: "AI Age Filter",
    description:
      "Upload an adult portrait, describe a younger or older look in your own words, and generate a creative age-edit concept while keeping the same person and scene as your reference.",
    heroMode: "reference-redraw",
    primaryKeyword: "AI age filter",
    requiresReferenceImage: true,
    relatedTools: ["photo-restoration", "ai-image-upscaler", "ai-background-remover"],
    promptPresetIds: [],
    faqs: [
      {
        question: "Can I choose how much younger or older the portrait looks?",
        answer:
          "Yes. Describe the adult age range or visible changes you want in the editable prompt. The model interprets your directions, so inspect the result and refine the wording if needed.",
      },
      {
        question: "Will this predict how someone will age?",
        answer:
          "No. This is a creative image edit. It does not predict aging, check identity, or reconstruct a face forensically. Facial features, hair, clothing, and background can drift and need review.",
      },
      {
        question: "Does the AI age filter require an account or a balance?",
        answer:
          "Yes. Upload preview is local, but generating an age-edited image requires sign-in and a balance. Use only adult portraits you own or have permission to edit.",
      },
    ],
    seo: {
      title: "AI Age Filter – Edit Adult Portraits Younger or Older | Berryon",
      description:
        "Upload an adult portrait, describe a younger or older look, and generate a creative age edit. Editable prompt, visual examples. Sign-in and a balance required.",
      canonicalPath: "/ai-age-filter",
    },
  },
  ...filterToolPages.map((page) => ({
    ...page,
    relatedTools: page.relatedTools.filter((slug) => inlineMarketingToolSlugSet.has(slug)),
  })),
  ...commercialToolPages,
];

export const toolPages = toolPageSchema.array().parse(rawToolPages);

export function isInlineMarketingToolSlug(slug: string): slug is InlineMarketingToolSlug {
  return inlineMarketingToolSlugSet.has(slug);
}

export function getInlineToolSlugForPrompt(promptSlug: string) {
  void promptSlug;
  return undefined;
}

const localizedToolPageCopy = {
  "zh-CN": zhToolPageCopy,
  ja: jaToolPageCopy,
  ko: koToolPageCopy,
} as const;

export function getLocalizedToolPages(locale: MarketingLocale = DEFAULT_LOCALE) {
  if (locale === "en") {
    return toolPages;
  }

  return toolPages.map((page) => {
    const copy = localizedToolPageCopy[locale][page.slug];
    return copy
      ? toolPageSchema.parse({
          ...page,
          ...copy,
          seo: { ...page.seo, ...copy.seo },
        })
      : page;
  });
}

export function getToolPageBySlug(slug: string, locale: MarketingLocale = DEFAULT_LOCALE) {
  return getLocalizedToolPages(locale).find((page) => page.slug === slug);
}

export function getToolPageByRoute(route: string, locale: MarketingLocale = DEFAULT_LOCALE) {
  return getLocalizedToolPages(locale).find((page) => page.route === route);
}
