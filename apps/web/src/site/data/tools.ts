import { MARKETING_BILLING } from "../lib/format-usd";
import { DEFAULT_LOCALE, type MarketingLocale } from "../lib/i18n";
import { MARKETING_PRICES } from "../lib/marketing-price";
import { bigHeadPhotoSlug, getBigHeadPhotoPage } from "./big-head-photo";
import { getCartoonStyleToolPageBySlug } from "./cartoon-style-pages";
import { commercialToolPages } from "./commercial-tools";
import { designStyleSlugs, getDesignStylePage } from "./design-style-tools";
import { filterToolPages } from "./filter-tools";
import { futureArtSlug, getFutureArtPage } from "./future-art";
import { jaToolPageCopy } from "./locales/tools.ja";
import { koToolPageCopy } from "./locales/tools.ko";
import { zhToolPageCopy } from "./locales/tools.zh-CN";
import { getPhotoArtPage, photoArtSlugs } from "./photo-art-tools";
import { getRetroPosterPage, retroPosterSlug } from "./retro-geometric-poster";
import { toolPageSchema } from "./schemas";
import { eightiesToolPage } from "./tool-page-eighties";

const removeBackgroundPrice = MARKETING_PRICES.removeBackground;
const upscaleOneMpPrice = MARKETING_PRICES.upscaleOneMegapixel;
const upscaleMpPrice = MARKETING_PRICES.upscalePerMegapixel;
const logoPrice = MARKETING_PRICES.logo;
const logoAltPrice = MARKETING_PRICES.logoAlt;
const characterSheetPrice = MARKETING_PRICES.characterSheet;
const signupBalance = MARKETING_BILLING.signupBalance;

export const inlineMarketingToolSlugs = [
  ...photoArtSlugs,
  ...designStyleSlugs,
  futureArtSlug,
  retroPosterSlug,
  bigHeadPhotoSlug,
  "ai-watermark-remover",
  "ai-logo-generator",
  "ai-character-sheet-generator",
  "ai-age-filter",
  "bald-filter",
  "buzz-cut-filter",
  "ai-hair-color-changer",
  "ai-product-photography",
  "photo-restoration",
  "ai-vintage-poster-maker",
  "ai-80s-style",
  "ai-risograph-generator",
  "ai-cyanotype-generator",
  "ai-stipple-generator",
  "ai-woodcut-generator",
  "ai-etching-generator",
  "ai-linocut-generator",
  "ai-silkscreen-generator",
  "cut-paper-collage-maker",
] as const;

export type InlineMarketingToolSlug = (typeof inlineMarketingToolSlugs)[number];

const inlineMarketingToolSlugSet = new Set<string>(inlineMarketingToolSlugs);

const rawToolPages = [
  ...photoArtSlugs.map((slug) => getPhotoArtPage(slug, "en")),
  ...designStyleSlugs.map((slug) => getDesignStylePage(slug, "en")),
  getFutureArtPage("en"),
  getRetroPosterPage("en"),
  getBigHeadPhotoPage("en"),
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
    relatedTools: ["ai-background-remover", "ai-image-upscaler", "photo-to-anime"],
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
    relatedTools: ["photo-to-anime", "ai-image-upscaler", "ai-background-remover"],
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
    relatedTools: ["photo-to-anime", "ai-logo-generator", "ai-image-upscaler"],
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
    relatedTools: ["photo-to-anime", "photo-to-illustration", "ai-background-remover"],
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
  ...filterToolPages,
  ...commercialToolPages,
  {
    slug: "photo-to-cartoon",
    route: "/photo-to-cartoon",
    title: "Photo to Cartoon Styles",
    description:
      "Choose a dedicated photo-to-anime, Western comic, or handmade claymation generator.",
    heroMode: "style-directory",
    primaryKeyword: "photo to cartoon",
    relatedTools: ["ai-character-sheet-generator", "ai-image-upscaler", "ai-age-filter"],
    promptPresetIds: [],
    faqs: [
      {
        question: "Which cartoon styles can I choose?",
        answer:
          "Choose a dedicated anime, Western comic, or handmade claymation tool. Each page shows its exact treatment before you upload.",
      },
      {
        question: "Why are the styles on separate pages?",
        answer:
          "They use different visual languages and search intent. Separate tools skip the preset menu and show the expected result up front.",
      },
    ],
    seo: {
      title: "Photo to Cartoon AI Generator | Berryon",
      description:
        "Choose a dedicated AI tool for anime, Western comic, or handmade claymation photo transformations.",
      canonicalPath: "/photo-to-cartoon",
    },
  },
  {
    slug: "ai-vintage-poster-maker",
    route: "/ai-vintage-poster-maker",
    title: "AI Vintage Poster Maker",
    description:
      "Upload a photo and turn it into a tactile retro print poster with limited inks, halftone texture, and editable poster direction.",
    heroMode: "reference-redraw",
    primaryKeyword: "vintage poster maker",
    requiresReferenceImage: true,
    relatedTools: [
      "retro-geometric-poster-maker",
      "cut-paper-collage-maker",
      "photo-to-comic",
      "ai-logo-generator",
    ],
    promptPresetIds: ["photo-to-vintage-poster"],
    faqs: [
      {
        question: "How does the AI vintage poster maker work?",
        answer:
          "Upload a photo and generate one retro print interpretation before continuing in Berryon. The poster direction is applied automatically.",
      },
      {
        question: "What photos work best for a vintage poster?",
        answer:
          "Use a clear photo with one strong subject and readable shapes. Still lifes, food, portraits, travel scenes, and products usually translate well.",
      },
      {
        question: "Will the poster keep the original composition?",
        answer:
          "The prompt asks the model to preserve the main subject and recognizable arrangement, but illustration, typography, and print texture can change details.",
      },
      {
        question: "Do I need to write a vintage poster prompt?",
        answer:
          "No. Berryon applies the poster direction automatically. Use only photos you own or have permission to edit.",
      },
    ],
    seo: {
      title: "AI Vintage Poster Maker – Turn Photos into Retro Posters | Berryon",
      description:
        "Turn photo into vintage poster art with limited inks, halftone texture, and editable art direction. Upload an image and generate your first result.",
      canonicalPath: "/ai-vintage-poster-maker",
    },
  },
  eightiesToolPage,
  {
    slug: "ai-risograph-generator",
    route: "/ai-risograph-generator",
    title: "AI Risograph Generator",
    description:
      "Upload a photo and turn it into a fluorescent risograph print with soy spot inks, halftone grain, and deliberate misregistration.",
    heroMode: "reference-redraw",
    primaryKeyword: "risograph generator",
    requiresReferenceImage: true,
    relatedTools: ["ai-vintage-poster-maker", "cut-paper-collage-maker", "photo-to-comic"],
    promptPresetIds: ["photo-to-risograph"],
    faqs: [
      {
        question: "How does the AI risograph generator work?",
        answer:
          "Upload a photo and generate one risograph print before continuing in Berryon. The fluorescent spot-ink direction is applied automatically.",
      },
      {
        question: "How is a risograph print different from a vintage poster?",
        answer:
          "A vintage poster uses mid-century offset color and graphic lettering. A risograph print uses fluorescent soy spot inks, coarse grain, overprint blends, and visible misregistration on uncoated paper.",
      },
      {
        question: "What photos work best for a risograph effect?",
        answer:
          "Use a clear photo with one strong subject and readable shapes. Still lifes, portraits, street scenes, fashion, flowers, and concert frames usually translate well.",
      },
      {
        question: "Will the print keep the original subject?",
        answer:
          "The prompt asks the model to preserve the main subject and recognizable arrangement, but spot inks, grain, and offset layers can change photographic detail.",
      },
      {
        question: "Do I need to write a risograph prompt?",
        answer:
          "No. Berryon applies the risograph direction automatically. Use only photos you own or have permission to edit.",
      },
    ],
    seo: {
      title: "AI Risograph Generator – Fluorescent Spot-Ink Prints | Berryon",
      description:
        "Upload a photo and generate a risograph print with fluorescent soy inks, halftone grain, and offset layers. Separate from the vintage poster look.",
      canonicalPath: "/ai-risograph-generator",
    },
  },
  {
    slug: "ai-cyanotype-generator",
    route: "/ai-cyanotype-generator",
    title: "AI Cyanotype Generator",
    description:
      "Upload a photo and turn it into a Prussian-blue cyanotype photogram with paper grain, UV-print wash, and silhouette fidelity.",
    heroMode: "reference-redraw",
    primaryKeyword: "cyanotype generator",
    requiresReferenceImage: true,
    relatedTools: ["ai-vintage-poster-maker", "cut-paper-collage-maker", "photo-to-comic"],
    promptPresetIds: ["photo-to-cyanotype"],
    faqs: [
      {
        question: "How does the AI cyanotype generator work?",
        answer:
          "Upload a photo and generate one blueprint-blue cyanotype before continuing in Berryon. The photogram direction is applied automatically.",
      },
      {
        question: "How is a cyanotype different from a vintage poster?",
        answer:
          "A vintage poster uses mid-century offset color and graphic lettering. A cyanotype is a 19th-century photographic process: Prussian blue wash, paper texture, and pale silhouettes. A risograph uses fluorescent inks instead.",
      },
      {
        question: "What photos work best for a cyanotype effect?",
        answer:
          "Use a clear photo with readable silhouettes. Lace, architecture, ferns, leaves, shells, glassware, profile portraits, and botanical flat-lays usually translate well.",
      },
      {
        question: "Will the print keep the original subject?",
        answer:
          "The prompt asks the model to preserve the main subject and silhouette fidelity, but chemical wash and photogram contrast can change photographic detail.",
      },
      {
        question: "Do I need to write a cyanotype prompt?",
        answer:
          "No. Berryon applies the cyanotype direction automatically. Use only photos you own or have permission to edit.",
      },
    ],
    seo: {
      title: "Cyanotype Generator – Photo to Prussian Blue Prints | Berryon",
      description:
        "Upload a photo and generate a cyanotype photogram with Prussian blue, paper grain, and silhouette fidelity. Distinct from vintage posters and risograph inks.",
      canonicalPath: "/ai-cyanotype-generator",
    },
  },
  {
    slug: "ai-stipple-generator",
    route: "/ai-stipple-generator",
    title: "AI Stipple Generator",
    description:
      "Upload a photo and turn it into classical ink stipple / pointillism with black dots on paper and density as shading.",
    heroMode: "reference-redraw",
    primaryKeyword: "ai stipple generator",
    requiresReferenceImage: true,
    relatedTools: ["ai-cyanotype-generator", "ai-risograph-generator", "ai-vintage-poster-maker"],
    promptPresetIds: ["photo-to-stipple"],
    faqs: [
      {
        question: "How does the AI stipple generator work?",
        answer:
          "Upload a photo and generate one stipple / pointillism drawing before continuing in Berryon. The ink-dot direction is applied automatically.",
      },
      {
        question: "How is stipple different from risograph, cyanotype, or a vintage poster?",
        answer:
          "A risograph uses fluorescent spot inks and misregistration. A cyanotype is Prussian-blue photogram. A vintage poster uses mid-century offset color. Stipple is classical ink dots on paper, with density as shading.",
      },
      {
        question: "What photos work best for a stipple generator?",
        answer:
          "Use a clear photo with one strong subject and readable edges. Portrait close-ups, sneakers, cafe still lifes, city night lights, wildlife, and watches usually translate well.",
      },
      {
        question: "Will the drawing keep the original subject?",
        answer:
          "The prompt asks the model to preserve the main subject and recognizable arrangement, but ink-dot density and paper grain can change photographic detail.",
      },
      {
        question: "Do I need to write a stipple prompt?",
        answer:
          "No. Berryon applies the stipple direction automatically. Use only photos you own or have permission to edit.",
      },
    ],
    seo: {
      title: "AI Stipple Generator – Photo to Pointillism | Berryon",
      description:
        "Upload a photo and generate stipple / pointillism art with ink-dot shading. An AI stipple generator distinct from risograph, cyanotype, and vintage posters.",
      canonicalPath: "/ai-stipple-generator",
    },
  },
  {
    slug: "ai-woodcut-generator",
    route: "/ai-woodcut-generator",
    title: "AI Woodcut Generator",
    description:
      "Upload a photo and turn it into a classical woodcut / relief print with carved gouge lines, cross-hatching, and wood grain on cream paper.",
    heroMode: "reference-redraw",
    primaryKeyword: "ai woodcut generator",
    requiresReferenceImage: true,
    relatedTools: [
      "ai-cyanotype-generator",
      "ai-risograph-generator",
      "ai-stipple-generator",
      "ai-vintage-poster-maker",
    ],
    promptPresetIds: ["photo-to-woodcut"],
    faqs: [
      {
        question: "How does the AI woodcut generator work?",
        answer:
          "Upload a photo and generate one woodcut / relief print before continuing in Berryon. The carved-line direction is applied automatically.",
      },
      {
        question:
          "How is a woodcut different from stipple, cyanotype, risograph, or a vintage poster?",
        answer:
          "Stipple uses ink dots as shading. A cyanotype is Prussian-blue photogram. A risograph uses fluorescent spot inks and misregistration. A vintage poster uses mid-century offset color. A woodcut is classical relief: bold gouge lines and wood grain on cream paper.",
      },
      {
        question: "What photos work best for a woodcut generator?",
        answer:
          "Use a clear photo with one strong subject and readable edges. Coastal landmarks, ceramic still lifes, helmets, wildlife, typewriters, and ships usually translate well.",
      },
      {
        question: "Will the print keep the original subject?",
        answer:
          "The prompt asks the model to preserve the main subject and recognizable arrangement, but carved hatching and paper grain can change photographic detail.",
      },
      {
        question: "Do I need to write a woodcut prompt?",
        answer:
          "No. Berryon applies the woodcut direction automatically. Use only photos you own or have permission to edit.",
      },
    ],
    seo: {
      title: "AI Woodcut Generator – Photo to Relief Print | Berryon",
      description:
        "Upload a photo to generate a woodcut relief print with carved gouge lines and wood grain. This AI woodcut generator is separate from the stipple and risograph tools.",
      canonicalPath: "/ai-woodcut-generator",
    },
  },
  {
    slug: "ai-etching-generator",
    route: "/ai-etching-generator",
    title: "AI Etching Generator",
    description:
      "Upload a photo and turn it into a classical intaglio etching / copper-plate print with fine needle lines, delicate cross-hatch, and plate tone on cream paper.",
    heroMode: "reference-redraw",
    primaryKeyword: "ai etching generator",
    requiresReferenceImage: true,
    relatedTools: [
      "ai-woodcut-generator",
      "ai-stipple-generator",
      "ai-cyanotype-generator",
      "ai-risograph-generator",
    ],
    promptPresetIds: ["photo-to-etching"],
    faqs: [
      {
        question: "How does the AI etching generator work?",
        answer:
          "Upload a photo and generate one intaglio etching / copper-plate print before continuing in Berryon. The bitten-line direction is applied automatically.",
      },
      {
        question:
          "How is etching different from woodcut, laser engraving, stipple, cyanotype, or a risograph?",
        answer:
          "A woodcut is relief: bold gouge lines and wood grain. Laser engraving is a machine-cut look with no wiped copper plate. Stipple uses ink dots as shading. A cyanotype is Prussian-blue photogram. A risograph uses fluorescent spot inks. An etching generator is classical intaglio: fine needle / bitten copper-plate lines, crosshatch, and plate tone on cream paper. Photo etching AI here means converting a photo to an etching print. It does not cover industrial metal-part etching.",
      },
      {
        question: "What photos work best for a photo to etching conversion?",
        answer:
          "Use a clear photo with one strong subject and readable edges. Wildlife portraits, gothic architecture, musical instruments, locomotives, orchid blooms, and stationery still lifes usually translate well.",
      },
      {
        question: "Will the print keep the original subject?",
        answer:
          "The prompt asks the model to preserve the main subject and recognizable arrangement, but bitten hatching and plate tone can change photographic detail.",
      },
      {
        question: "Do I need to write an etching prompt?",
        answer:
          "No. Berryon applies the intaglio etching direction automatically. Use only photos you own or have permission to edit.",
      },
    ],
    seo: {
      title: "AI Etching Generator – Photo to Intaglio Print | Berryon",
      description:
        "Upload a photo and generate an etching-style print with bitten lines and plate tone. Then keep editing the result on Berryon's canvas.",
      canonicalPath: "/ai-etching-generator",
    },
  },
  {
    slug: "ai-linocut-generator",
    route: "/ai-linocut-generator",
    title: "AI Linocut Generator",
    description:
      "Upload a photo and turn it into a classical linocut / linoleum block print with flat ink planes, clean carved edges, and limited 1–2 color on cream paper.",
    heroMode: "reference-redraw",
    primaryKeyword: "ai linocut generator",
    requiresReferenceImage: true,
    relatedTools: [
      "ai-woodcut-generator",
      "ai-etching-generator",
      "ai-stipple-generator",
      "ai-cyanotype-generator",
    ],
    promptPresetIds: ["photo-to-linocut"],
    faqs: [
      {
        question: "How does the AI linocut generator work?",
        answer:
          "Upload a photo and generate one linocut / linoleum block print before continuing in Berryon. The flat-plane carving direction is applied automatically.",
      },
      {
        question:
          "How is a linocut different from woodcut, etching, stipple, cyanotype, risograph, or a vintage poster?",
        answer:
          "A woodcut is relief with bold gouge lines and wood grain. An etching is intaglio: fine needle / bitten copper-plate lines and plate tone. Stipple uses ink dots as shading. A cyanotype is Prussian-blue photogram. A risograph uses fluorescent spot inks and misregistration. A vintage poster uses mid-century offset color. A linocut generator is classical linoleum block print: flatter ink planes, cleaner carved edges, and a graphic poster feel in limited 1–2 color on cream paper. Linocut ai / photo to linocut here means printmaking. It does not cover industrial rubber molds.",
      },
      {
        question: "What photos work best for a photo to linocut conversion?",
        answer:
          "Use a clear photo with one strong subject and readable edges. Wildlife portraits, vintage bicycles, sunflower heads, koi, alpine cabins, and accordion still lifes usually translate well.",
      },
      {
        question: "Will the print keep the original subject?",
        answer:
          "The prompt asks the model to preserve the main subject and recognizable arrangement, but flat ink planes and limited color can change photographic detail.",
      },
      {
        question: "Do I need to write a linocut prompt?",
        answer:
          "No. Berryon applies the linoleum block-print direction automatically. Use only photos you own or have permission to edit.",
      },
    ],
    seo: {
      title: "AI Linocut Generator – Photo to Block Print | Berryon",
      description:
        "Make a linocut from a photo with flat ink planes and clean carved edges. Generate a linocut AI block print, then continue editing on Berryon's canvas.",
      canonicalPath: "/ai-linocut-generator",
    },
  },
  {
    slug: "ai-silkscreen-generator",
    route: "/ai-silkscreen-generator",
    title: "AI Silkscreen Generator",
    description:
      "Upload a photo and turn it into a classical silkscreen / screen-print with 2–4 flat spot-color inks, bold graphic shapes, and optional slight misregistration on cream or poster paper.",
    heroMode: "reference-redraw",
    primaryKeyword: "ai silkscreen generator",
    requiresReferenceImage: true,
    relatedTools: [
      "ai-linocut-generator",
      "ai-woodcut-generator",
      "ai-etching-generator",
      "ai-risograph-generator",
    ],
    promptPresetIds: ["photo-to-silkscreen"],
    faqs: [
      {
        question: "How does the AI silkscreen generator work?",
        answer:
          "Upload a photo and generate one silkscreen / screen print before continuing in Berryon. The spot-color screen direction is applied automatically.",
      },
      {
        question: "How is a silkscreen different from linocut, woodcut, etching, or risograph?",
        answer:
          "A linocut is linoleum relief: flatter 1–2 color ink planes and clean carved edges. A woodcut is relief with bold gouge lines and wood grain. An etching is intaglio: fine needle / bitten copper-plate lines and plate tone. A risograph uses fluorescent soy spot inks and heavy misregistration. A silkscreen generator is classical screen print / Warhol pop printmaking: 2–4 limited matte spot-color screens, bold graphic shapes, posterized tones, and only slight optional misregistration on cream or poster paper. Photo to silkscreen / screen print generator here means a printmaking look. It does not cover industrial garment color separation, film positives, mesh LPI, or underbase.",
      },
      {
        question: "What photos work best for a photo to silkscreen conversion?",
        answer:
          "Use a clear photo with one strong subject and readable edges. Electric guitars, instant cameras, vinyl records, yellow taxis, chili peppers, and boomboxes usually translate well.",
      },
      {
        question: "Will the print keep the original subject?",
        answer:
          "The prompt asks the model to preserve the main subject and recognizable arrangement, but posterized screens and limited color can change photographic detail.",
      },
      {
        question: "Do I need to write a silkscreen prompt?",
        answer:
          "No. Berryon applies the silkscreen / screen-print direction automatically. Use only photos you own or have permission to edit.",
      },
    ],
    seo: {
      title: "AI Silkscreen Generator – Photo to Screen Print | Berryon",
      description:
        "Upload a photo to generate a silkscreen print with 2–4 matte spot-color inks and bold graphic shapes. This AI screen-print generator runs on Berryon's canvas.",
      canonicalPath: "/ai-silkscreen-generator",
    },
  },
  {
    slug: "cut-paper-collage-maker",
    route: "/cut-paper-collage-maker",
    title: "Tulips, a cafe, and a coast in sparse paper",
    description:
      "A vase of tulips, a cafe portrait, and a coast outfit, each kept as a few paper shapes, dry-brush color, and open paper.",
    heroMode: "reference-redraw",
    primaryKeyword: "cut paper collage",
    requiresReferenceImage: true,
    relatedTools: ["ai-vintage-poster-maker", "ai-risograph-generator", "ai-cyanotype-generator"],
    promptPresetIds: ["photo-to-minimalist-cut-paper-collage"],
    faqs: [
      {
        question: "How does the AI cut paper collage maker work?",
        answer:
          "Upload one image and Berryon identifies a few defining visual anchors, removes secondary scenery, and rebuilds the subject with sparse paper and dry-brush shapes.",
      },
      {
        question: "What photos work best?",
        answer:
          "Use a portrait, landscape, pet, building, or still life with one clear subject and an easy-to-read silhouette.",
      },
      {
        question: "Is this a normal photo collage maker?",
        answer:
          "No. It does not arrange several photos in a grid. It transforms one photo into a minimalist deconstructed cut-paper artwork.",
      },
      {
        question: "Will the result preserve every detail?",
        answer:
          "No. The style removes most details and keeps only a few recognizable shapes, colors, and spatial relationships.",
      },
      {
        question: "Can I use my own photo?",
        answer:
          "Yes. Upload an image you own or have permission to edit. Generation requires sign-in and a balance.",
      },
    ],
    seo: {
      title: "Cut Paper Collage: Tulips, Cafe & Coast | Berryon",
      description:
        "See tulips, a cafe portrait, and a coast scene as sparse cut-paper collage. Upload one photo and keep a few shapes, dry-brush color, and open paper.",
      canonicalPath: "/cut-paper-collage-maker",
    },
  },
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
    if (page.slug === retroPosterSlug) return getRetroPosterPage(locale);
    if (page.slug === bigHeadPhotoSlug) return getBigHeadPhotoPage(locale);
    if (page.slug === futureArtSlug) return getFutureArtPage(locale);
    const photoArtPage = getPhotoArtPage(page.slug, locale);
    if (photoArtPage) return photoArtPage;
    const designStylePage = getDesignStylePage(page.slug, locale);
    if (designStylePage) return designStylePage;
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
  return (
    getLocalizedToolPages(locale).find((page) => page.slug === slug) ??
    getCartoonStyleToolPageBySlug(slug, locale)
  );
}

export function getToolPageByRoute(route: string, locale: MarketingLocale = DEFAULT_LOCALE) {
  return getLocalizedToolPages(locale).find((page) => page.route === route);
}
