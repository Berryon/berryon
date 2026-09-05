import type { MarketingLocale } from "../lib/i18n";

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
      body: "Review the suggested prompt direction, model, aspect ratio, and credit estimate before running.",
    },
    {
      title: "Canvas handoff",
      body: "Move a useful result into Berryon only after the first generation proves the task direction.",
    },
  ],
  steps: [
    {
      title: "Choose the task",
      body: "Start from the tool page that matches the asset you need, not from a generic generator.",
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
      title: "Not a full editor",
      body: "The tool page is optimized for the first task result. Layered revision belongs in the canvas.",
    },
    {
      title: "Credits and login",
      body: "AI generation uses credits and requires an account. Browser-only utility tools stay free and local.",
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
        title: "Transparent product cutouts",
        body: "Remove busy backgrounds from product shots before placing the subject into a new scene or listing.",
      },
      {
        title: "Portrait and subject isolation",
        body: "Separate a foreground subject when the next edit needs a clean PNG-style asset.",
      },
      {
        title: "Quick asset cleanup",
        body: "Run a single removal task without creating a project or opening the full canvas first.",
      },
    ],
    steps: [
      {
        title: "Upload the source image",
        body: "Use a JPG, PNG, or WebP where the subject is visible and not heavily cropped.",
      },
      {
        title: "Generate the cutout",
        body: "Sign in and run the AI background removal task directly from this page.",
      },
      {
        title: "Check the edges",
        body: "Inspect hair, glass, translucent objects, and shadows before using the result downstream.",
      },
    ],
    limits: [
      {
        title: "Hard edges need review",
        body: "Transparent, reflective, or low-contrast subjects can need manual cleanup after removal.",
      },
      {
        title: "No batch mode here",
        body: "This page handles one source image at a time; large batch cleanup belongs in a dedicated tool.",
      },
      {
        title: "Source quality matters",
        body: "Blurred or compressed uploads usually produce weaker subject boundaries.",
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
        body: "Upscale campaign frames and product images when the selected direction needs more usable pixels.",
      },
      {
        title: "Rescue soft source images",
        body: "Use AI upscaling when browser resize would only enlarge blur and compression artifacts.",
      },
    ],
    steps: [
      {
        title: "Upload one image",
        body: "Choose the selected source image instead of sending every rough candidate through upscaling.",
      },
      {
        title: "Run AI enhancement",
        body: "Sign in and generate one higher-resolution result from the uploaded source.",
      },
      {
        title: "Compare detail quality",
        body: "Check faces, labels, small type, and texture before treating the upscale as final.",
      },
    ],
    limits: [
      {
        title: "Detail is inferred",
        body: "AI upscaling can invent texture. Review product labels, faces, and fine typography carefully.",
      },
      {
        title: "Not a format converter",
        body: "Use browser image tools for local resize or format conversion when no AI enhancement is needed.",
      },
      {
        title: "Best after selection",
        body: "Upscale the strongest candidate, not every exploratory frame.",
      },
    ],
  },
  "ai-watermark-remover": {
    useCases: [
      {
        title: "Internal watermark cleanup",
        body: "Remove diagonal operator, timestamp, or internal-preview overlays from screenshots you own or have permission to edit.",
      },
      {
        title: "AI badge cleanup",
        body: "Clean small AI-generated labels or platform badges from permitted outputs while preserving the surrounding pixels.",
      },
      {
        title: "Preview export repair",
        body: "Remove preview-only or proof watermarks from owned exports before opening the full canvas for layout variants.",
      },
    ],
    steps: [
      {
        title: "Upload an editable source",
        body: "Use your own image, licensed asset, internal screenshot, or generated output you have permission to edit.",
      },
      {
        title: "Let Berryon detect the mark",
        body: "Upload once. Berryon identifies diagonal overlays, AI badges, preview marks, and temporary review labels automatically.",
      },
      {
        title: "Review the reconstruction",
        body: "Check repaired pixels around UI text, chart lines, corners, product labels, shadows, and repeated texture before reuse.",
      },
    ],
    limits: [
      {
        title: "Rights notices stay protected",
        body: "This page is not for removing stock-photo watermarks, creator signatures, copyright notices, or third-party ownership marks.",
      },
      {
        title: "Covered detail is inferred",
        body: "The model reconstructs hidden pixels. Important product labels or faces can need manual correction.",
      },
      {
        title: "Large marks are harder",
        body: "Small overlays usually clean up better than marks covering the main subject or complex textures.",
      },
    ],
  },
  "ai-logo-generator": {
    useCases: [
      {
        title: "Brief-led logo direction",
        body: "Turn a brand name, category, audience, and tone into one concrete logo direction instead of a generic image.",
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
        title: "Not final trademark artwork",
        body: "Generated logos need originality checks, vector cleanup, and trademark review before public use.",
      },
      {
        title: "Generated type is directional",
        body: "Treat generated typography as a route, not final lettering. Rebuild wordmarks in a design tool.",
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
        body: "Put front, three-quarter, side, and back views on one sheet before illustration, animation, or 3D work begins.",
      },
      {
        title: "Consistency reference",
        body: "Lock the face, silhouette, clothing construction, accessories, and palette before generating scenes or poses.",
      },
      {
        title: "Expression guide",
        body: "Keep a small set of facial expressions beside the body views so later images share the same identity.",
      },
    ],
    steps: [
      {
        title: "Replace the character brief",
        body: "Describe one original character with fixed identity, clothing, accessory, proportion, and color details.",
      },
      {
        title: "Generate one complete sheet",
        body: "Use the prepared multi-view prompt instead of generating each angle as an unrelated image.",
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
        title: "Not a measured turnaround",
        body: "The output is a visual reference sheet, not an orthographic drawing with guaranteed geometric alignment.",
      },
      {
        title: "Original characters only",
        body: "Create characters you own or have permission to develop instead of copying protected character designs.",
      },
    ],
  },
  "photo-to-cartoon": {
    useCases: [
      {
        title: "Chibi avatars",
        body: "Create a playful social avatar with exaggerated proportions and recognizable identity cues.",
      },
      {
        title: "Retro comic panels",
        body: "Redraw a person and their environment with heavy ink, halftone dots, and printed color.",
      },
      {
        title: "Clay stop-motion scenes",
        body: "Rebuild a lifestyle photo as a tactile clay character inside a handmade miniature set.",
      },
    ],
    steps: [
      {
        title: "Upload a clear photo",
        body: "Use a photo where the face, pose, hands, and main scene are visible enough to redraw.",
      },
      {
        title: "Pick an animation direction",
        body: "Choose chibi, retro comic, or claymation based on the visual language you want.",
      },
      {
        title: "Check likeness and details",
        body: "Review the face, hair, pose, hands, clothing, and key background details before reuse.",
      },
    ],
    limits: [
      {
        title: "Likeness is stylized",
        body: "Cartoon results simplify faces and details. Do not treat them as exact identity preservation.",
      },
      {
        title: "Reference quality matters",
        body: "Low-light, blurry, or obstructed uploads usually produce weaker cartoon conversions.",
      },
      {
        title: "One image at a time",
        body: "This page is tuned for a single first result; batch cartoon conversion belongs in a deeper workflow.",
      },
    ],
  },
};

export function getToolPageStandardSections(
  slug: string,
  _locale: MarketingLocale,
): ToolPageStandardSections {
  return enSections[slug] ?? defaultSections;
}
