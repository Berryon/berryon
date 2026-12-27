import { MARKETING_BILLING } from "../lib/format-usd";
import type { MarketingLocale } from "../lib/i18n";
import { MARKETING_PRICES as PRICES } from "../lib/marketing-price";
import { ageFilterSections } from "./age-filter-sections";
import {
  getPhotoRestorationSections,
  getProductPhotographySections,
} from "./commercial-tool-sections";
import { baldFilterSections, buzzCutFilterSections, hairColorSections } from "./filter-sections";
import { localizedOperationSections } from "./tool-page-operation-locales";

type StandardSectionItem = {
  body: string;
  title: string;
};

export type ToolPageStandardSections = {
  limits: StandardSectionItem[];
  steps: StandardSectionItem[];
  useCases: StandardSectionItem[];
};

const defaultSections: ToolPageStandardSections = {
  useCases: [
    {
      title: "Focused first result",
      body: "Use this page when you need one credible output before opening a larger editing surface.",
    },
    {
      title: "Prompt and model alignment",
      body: "Review the suggested prompt direction, model, aspect ratio, and price before running.",
    },
    {
      title: "Canvas handoff",
      body: "Move a useful result into Berryon only after the first generation proves the task direction.",
    },
  ],
  steps: [
    {
      title: "Choose the task",
      body: "Start from the tool page that matches the asset you need.",
    },
    {
      title: "Run one pass",
      body: "Sign in, adjust the brief or upload a source image, and generate the first result on the page.",
    },
    {
      title: "Continue only if useful",
      body: "Take the result into canvas for deeper edits, comparison, references, and variant work.",
    },
  ],
  limits: [
    {
      title: "Further edits happen in the canvas",
      body: "The tool page is optimized for the first task result. Layered revision belongs in the canvas.",
    },
    {
      title: "Pricing and login",
      body: "AI generation requires an account and a balance, and the price shows before you run. Browser-only utility tools stay free and local.",
    },
    {
      title: "Review before export",
      body: "Check text, product identity, subject edges, and motion consistency before using the output.",
    },
  ],
};

const enSections: Record<string, ToolPageStandardSections> = {
  "ai-background-remover": {
    useCases: [
      {
        title: "Fur and hair",
        body: "Pets and portraits, where the edge is the point.",
      },
      {
        title: "Glass and leaves",
        body: "Drinks, ice, and fine plants.",
      },
      {
        title: "Continue in canvas",
        body: "Keep the PNG and repaint any edge that drops.",
      },
    ],
    steps: [
      {
        title: "Upload one file",
        body: "JPG, PNG, or WebP, up to 20 MB.",
      },
      {
        title: "Run the cutout",
        body: "Sign in and run.",
      },
      {
        title: "Check, then continue",
        body: "Zoom hair, fur, glass, and thin parts, then edit in the Berryon canvas.",
      },
    ],
    limits: [
      {
        title: "Fur halo",
        body: "Bright fur can leave a soft rim. Zoom in.",
      },
      {
        title: "Flyaway hair",
        body: "Loose strands should stay. Repaint any that drop.",
      },
      {
        title: "Thin parts",
        body: "Spokes, cables, and glass rims can thin out.",
      },
    ],
  },
  "ai-image-upscaler": {
    useCases: [
      {
        title: "Sharpen selected outputs",
        body: "Improve a promising generated image before export, review, or canvas refinement.",
      },
      {
        title: "Prepare larger crops",
        body: "Enhance campaign frames and product images when the selected direction needs more usable pixels.",
      },
      {
        title: "Rescue soft source images",
        body: "Use AI image enhancement when browser resize would only enlarge blur and compression artifacts.",
      },
    ],
    steps: [
      {
        title: "Upload one image",
        body: "Choose the selected source image instead of sending every rough candidate through HD Restore.",
      },
      {
        title: "Run AI enhancement",
        body: "Sign in and generate one higher-resolution result from the uploaded source.",
      },
      {
        title: "Compare detail quality",
        body: "Check faces, labels, small type, and texture before treating the enhanced image as final.",
      },
    ],
    limits: [
      {
        title: "Detail is inferred",
        body: "AI image enhancement can invent texture. Review product labels, faces, and fine typography carefully.",
      },
      {
        title: "Resizing and conversion",
        body: "Use browser image tools for local resize or format conversion when no AI enhancement is needed.",
      },
      {
        title: "Best after selection",
        body: "Enhance the strongest candidate and skip the exploratory frames.",
      },
    ],
  },
  "ai-watermark-remover": {
    useCases: [
      {
        title: "Stills you can edit",
        body: "Your own packshots, travel photos, and renders. Files with someone else's watermark are out of scope.",
      },
      {
        title: "No prompt to write",
        body: "Upload once. The removal instruction stays on the server.",
      },
      {
        title: "Then check the fill",
        body: "Covered pixels are inferred. Look at labels and texture before you publish.",
      },
    ],
    steps: [
      {
        title: "Upload a still you may edit",
        body: "Use your own image, a licensed file, or a review export you are allowed to change.",
      },
      {
        title: "Run the cleanup",
        body: "Berryon removes the overlay without a prompt box.",
      },
      {
        title: "Inspect the rebuilt area",
        body: "Compare the fill against the original before you reuse the file.",
      },
    ],
    limits: [
      {
        title: "Other people's marks stay",
        body: "Do not remove stock watermarks, creator signatures, copyright lines, or third-party rights notices.",
      },
      {
        title: "Covered detail is inferred",
        body: "The model rebuilds hidden pixels. Product labels and faces can need a manual pass.",
      },
      {
        title: "Wide marks are harder",
        body: "A small stamp or corner badge cleans up more reliably than a mark covering the subject.",
      },
    ],
  },
  "ai-logo-generator": {
    useCases: [
      {
        title: "Brief-led logo direction",
        body: "Turn a brand name, category, audience, and tone into one concrete logo direction.",
      },
      {
        title: "Logo type exploration",
        body: "Explore modular wordmarks, lettermarks, app icons, badges, landmark typography, and silhouette marks.",
      },
      {
        title: "Canvas-ready mark systems",
        body: "Create a mark, wordmark direction, and restrained palette that can move into Berryon for variants and layout tests.",
      },
    ],
    steps: [
      {
        title: "Write a real brief",
        body: "Include the brand name, category, audience, personality, colors to explore, symbols to avoid, and usage context.",
      },
      {
        title: "Choose the logo type",
        body: "Pick a style that matches the business problem: wordmark, lettermark, app icon, emblem, or symbolic mark.",
      },
      {
        title: "Rebuild before launch",
        body: "Move promising concepts into canvas, redraw final vectors, test monochrome and small sizes, then check originality.",
      },
    ],
    limits: [
      {
        title: "Concept art only",
        body: "Generated logos need originality checks, vector cleanup, and trademark review before public use.",
      },
      {
        title: "Generated type is directional",
        body: "Treat generated typography as a direction. Rebuild wordmarks in a design tool.",
      },
      {
        title: "Do not copy references",
        body: "Use references for type and structure only. Do not ask the model to imitate protected brand marks.",
      },
    ],
  },
  "ai-character-sheet-generator": {
    useCases: [
      {
        title: "Character turnaround",
        body: "Front, three-quarter, side, and back of the same character, on one sheet.",
      },
      {
        title: "Reference sheet",
        body: "Expression close-ups and a palette sit beside those views.",
      },
      {
        title: "How it works",
        body: `Upload a character you can use, sign in, and generate. One sheet is ${PRICES.characterSheet}. New accounts start with ${MARKETING_BILLING.signupBalance} of balance.`,
      },
    ],
    steps: [
      {
        title: "Upload your character reference",
        body: "Choose a clear image showing the character's face, clothing, accessories, proportions, and colors. No prompt editing is needed on this page.",
      },
      {
        title: "Generate one complete sheet",
        body: "Berryon applies one multi-view direction and returns a single sheet.",
      },
      {
        title: "Audit every panel",
        body: "Compare the face, hair, silhouette, costume seams, accessories, scale, and palette before reusing the sheet.",
      },
    ],
    limits: [
      {
        title: "Consistency still needs review",
        body: "AI can change facial structure, hands, clothing details, or proportions between panels even with a strict prompt.",
      },
      {
        title: "Visual reference only",
        body: "The output is a visual reference sheet. The views are not orthographic, and their alignment is not guaranteed.",
      },
      {
        title: "Original characters only",
        body: "Create characters you own or have permission to develop instead of copying protected character designs.",
      },
    ],
  },
};

export function getToolPageStandardSections(
  slug: string,
  locale: MarketingLocale,
): ToolPageStandardSections {
  if (slug === "ai-age-filter") return ageFilterSections[locale];
  if (slug === "bald-filter") return baldFilterSections[locale];
  if (slug === "buzz-cut-filter") return buzzCutFilterSections[locale];
  if (slug === "ai-hair-color-changer") return hairColorSections[locale];
  if (slug === "ai-product-photography") return getProductPhotographySections(locale);
  if (slug === "photo-restoration") return getPhotoRestorationSections(locale);
  if (locale !== "en" && localizedOperationSections[locale][slug]) {
    return localizedOperationSections[locale][slug];
  }
  return enSections[slug] ?? defaultSections;
}
