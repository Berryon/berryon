import { type AIModel, quoteImageCredits } from "@repo/shared";
import type { MetaFunction } from "react-router";
import { CdnImage } from "@/components/common/cdn-image";
import { PublicFooter } from "@/components/layout/public-footer";
import { PublicHeader } from "@/components/layout/public-header";
import { ImageComparisonSlider } from "@/components/public/image-comparison-slider";
import { ModelGenerator } from "@/components/public/model-generator";
import { Button } from "@/components/ui/button";
import { createPublicPageMeta } from "@/lib/public-page-meta";
import {
  gptImage26Asset,
  gptImage26Examples,
  gptImage26Hero,
  gptImage26MotionExamples,
  gptImage26Og,
  gptImage26Stills,
  gptImage26Transparent,
  gptImage26Vector,
} from "../../../marketing/data/gpt-image-2-6";
import type { MarketingPrompt } from "../../../marketing/data/schemas";
import { marketingAssetUrl } from "../../../marketing/lib/marketing-assets";
import { createFaqJsonLd } from "../../../marketing/lib/page-meta";
import { SITE_BASE_URL } from "../../../marketing/lib/routes";

export const handle = { indexable: true };

const route = "/gpt-image-2-6";
const canonical = `${SITE_BASE_URL}${route}`;
const generatorModels = ["gpt-image-2.6-flare", "gpt-image-2.6-sunburst"] as const;
const modelLabels: Record<string, string> = {
  "gpt-image-2.6-flare": "GPT Image 2.6 Flare",
  "gpt-image-2.6-sunburst": "GPT Image 2.6 Sunburst",
};

const creditSizes = [
  { height: 1024, label: "1024 × 1024", note: "1:1 · 1.05 MP", width: 1024 },
  { height: 1024, label: "1536 × 1024", note: "3:2 · 1.57 MP", width: 1536 },
  { height: 2048, label: "2048 × 2048", note: "1:1 · 4.19 MP", width: 2048 },
  { height: 2160, label: "3840 × 2160", note: "16:9 · 8.29 MP", width: 3840 },
] as const;

const creditRows = creditSizes.map((size) => ({
  ...size,
  high: quoteImageCredits({
    height: size.height,
    modelId: "gpt-image-2.6-flare",
    quality: "high",
    width: size.width,
  }).finalCredits,
  low: quoteImageCredits({
    height: size.height,
    modelId: "gpt-image-2.6-flare",
    quality: "low",
    width: size.width,
  }).finalCredits,
  medium: quoteImageCredits({
    height: size.height,
    modelId: "gpt-image-2.6-flare",
    quality: "medium",
    width: size.width,
  }).finalCredits,
}));

const titleWords = (value: string) =>
  value
    .split("-")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");

const generatorPrompts: MarketingPrompt[] = gptImage26Examples
  .filter((example) => example.before === null)
  .map(
    (example): MarketingPrompt => ({
      aspectRatio: example.width === example.height ? "1 / 1" : "4 / 5",
      category: ["product-photography"],
      compatibleModels: ["gpt-image-2.6-flare", "gpt-image-2.6-sunburst"],
      description: `${titleWords(example.id)} — ${modelLabels[example.model]} · ${example.quality} quality.`,
      featured: true,
      mediaType: "image",
      prompt: example.prompt,
      recommendedModel: example.model,
      slug: `gpt-image-2-6-${example.id}`,
      suggestedParams: {
        aspectRatio: example.width === example.height ? "1:1" : "4:5",
        imageSize: "1K",
        quality: example.quality,
      },
      thumbnail: gptImage26Asset(example.after),
      title: titleWords(example.id),
    }),
  );

const copy = {
  title: "GPT Image 2.6: Animated GIFs, 4K Images, Edits | Berryon",
  description:
    "Generate with GPT Image 2.6 Flare or Sunburst: animated GIFs, custom sizes up to 3840 px, three quality levels, and edits with up to 16 references.",
  eyebrow: "OpenAI · Flare + Sunburst · APIMart",
  h1: "GPT Image 2.6 image generator",
  subline: "Animated GIFs, 4K frames, and markup-guided edits.",
  lede: "GPT Image 2.6 is OpenAI's newest image model on Berryon, served through APIMart as two variants: Flare and Sunburst. Its headline change is motion: describe a subject and a loop and the model returns an animated GIF. It also renders stills at custom sizes up to 4K, edits with up to 16 references, and is now the default image model across the canvas and marketing tools. Every run shows its credit quote before you submit.",
  facts:
    "Animated GIF output · custom W×H up to 3840 px · low / medium / high · 16 references for edits",
  primaryCta: "Try GPT Image 2.6",
  canvasCta: "Edit on the canvas",
  whatsNewTitle: "What's new in 2.6",
  whatsNew: [
    {
      title: "Animated GIF output",
      body: "Describe the subject, the motion, and the loop, then request GIF output. 2.6 returns an animated GIF with 2–16 frames at 20–2000 ms per frame: mascot and character loops, product shots that come alive, kinetic typography. GIF generation is text-to-image only — the edit endpoint does not produce GIFs.",
    },
    {
      title: "50% faster iteration",
      body: "OpenAI describes 2.6 as generating images about 50% faster than the previous generation, with Flare reaching low-quality frames in roughly six seconds through the API. Berryon routes both variants through APIMart, so wall-clock time also includes queueing and download.",
    },
    {
      title: "SVG vectors and transparency",
      body: "The model can also return SVG vector files and PNGs with a transparent background: a 512-byte vector logomark, or a product cut out for layouts and mockups. The public form below still exposes stills and GIF only.",
    },
    {
      title: "4K-class stills",
      body: "Request custom dimensions up to 3840 px on the long edge and 8,294,400 total pixels. The 4K still on this page was rendered at 3840 × 2160 and is served at 1600 × 900.",
    },
    {
      title: "Markup-guided edits",
      body: "An edit request can carry a marked-up source image, so a drawn region carries part of the instruction instead of relying on wording alone. Edit outputs can become the next input for another pass.",
    },
    {
      title: "Up to 16 reference images",
      body: "The edit endpoint accepts up to 16 image references in one request, which helps keep a product, character, or set consistent across shots.",
    },
    {
      title: "The new default",
      body: "Flare is now the default image model across Berryon's canvas and marketing tools. Existing prompts keep working; switch to Sunburst in the model select when its output fits better.",
    },
  ],
  formatsTitle: "Beyond stills: vector and transparency",
  formatsBody:
    "GPT Image 2.6 can also return SVG vector files and PNGs with a transparent background. Vector output is small, scalable and editable — the logomark below is a 512-byte SVG. Transparent output keeps the subject cut out, ready for layouts, packaging and mockups without a background-removal step.",
  formatsNote:
    "Both examples were generated with the provider's SVG and transparent-background options through the model API. Our public form currently exposes still images and animated GIF; vector and transparent controls are not in the canvas yet.",
  motionTitle: "Give a still some motion",
  motionBody:
    "Animated GIFs are the reason 2.6 matters for social, product, and character work. Every clip below is a real GPT Image 2.6 GIF generated from a written motion brief — no video editor, no frame-by-frame cleanup.",
  motionNote:
    "A GIF request keeps one animation per call. Frames share the request's pixel budget, so a longer loop means smaller frames: 16 frames at 640 × 640 is comfortable, while 12 frames at 1024 × 1024 exceeds the budget. GIF is not accepted as an input format.",
  parametersTitle: "Parameter guide",
  sizeTitle: "Size: presets or custom W×H",
  sizeBody:
    "The API accepts explicit width and height; the form below uses the 1K square preset. Legal custom sizes follow the provider schema:",
  sizeRules: [
    "Both values must be integers and multiples of 16.",
    "Long edge at most 3840 px.",
    "Total pixels between 655,360 and 8,294,400.",
    "Aspect ratio no wider than 3:1 in either direction.",
    "Legal examples: 1024 × 1024, 1536 × 1024, 1024 × 1280, 2048 × 2048, 3840 × 2160.",
  ],
  qualityTitle: "Quality: low, medium, high",
  qualityBody:
    "Quality changes how much detail the model spends on the frame and what the run costs; it does not change the dimensions you request. Low suits quick explorations, medium is the everyday default, and high is for final product or typographic frames. The form below shows the quote for the selected level before submitting.",
  countTitle: "Images per run: 1–4",
  countBody:
    "One request can return up to four images. Credits multiply per image, so four images at one quality level cost four times a single image at the same settings.",
  gifTitle: "Animated GIF: frames, timing, loop",
  gifBody:
    "In the canvas image settings, switch Output to Animated GIF under GPT Image 2.6, then describe the motion in the prompt. frame_count runs from 2 to 64 (default 9; the canvas starts at 16), and frame_duration_ms from 20 to 2000 ms (default 200 ms, rounded to 10 ms): a 16-frame loop at 110 ms runs about 1.8 seconds. Frames multiply the pixel budget, so raise frame count only by lowering frame size. One animation per request, text-to-image only, and a GIF cannot be fed back in as an input.",
  referenceTitle: "References: up to 16 for edits",
  referenceBody:
    "The edit endpoint accepts up to 16 reference images. Send the sources plus a change instruction, and keep unrelated parts of the frame described as unchanged. Custom output dimensions still follow the same size rules.",
  variantTitle: "Flare or Sunburst?",
  variantBody:
    "Both variants take the same options. Flare is the default on this page and ran the product and poster examples; Sunburst ran the 4K hero, the editorial portrait, and the chair edit. Choose by the output you want — there is no feature gate between them.",
  creditsTitle: "Credits per image",
  creditsNote:
    "Quotes are live from the same pricing path the generator uses, per single image on GPT Image 2.6 Flare or Sunburst (both variants quote identically). Sizes inside the same pixel band quote the same credits; multiply by the number of images. Animated GIFs are quoted per nine-frame block, so a 16-frame GIF bills as two image-equivalents.",
  galleryTitle: "Stills and 4K layouts",
  galleryNote:
    "Still output at the stated model, quality, and size. The first still is the 4K render behind the hero; every image is real GPT Image 2.6 output.",
  editTitle: "Edit one region, keep the rest",
  editBody:
    "The chair example keeps the window, table, books, curtains, and light placement, and changes only the upholstery. Send the source render as the reference and state what must stay unchanged. This pair used a written instruction; markup-guided edits are there when a region needs to be pointed at directly, and the edit output can become the next input for another pass.",
  comparisonTitle: "GPT Image 2.6 vs 2.5 vs 2",
  comparisonHeaders: ["Capability", "GPT Image 2.6", "GPT Image 2.5", "GPT Image 2"],
  comparisonRows: [
    ["Default image model on Berryon", "Yes", "Selectable", "Selectable"],
    ["Provider channel in Berryon", "APIMart", "APIMart", "APIMart"],
    ["Custom W×H up to the 4K band", "Yes", "Yes", "Yes"],
    ["Quality levels", "low / medium / high", "low / medium / high", "low / medium / high"],
    ["Images per run", "1–4", "1–4", "1–4"],
    ["Animated GIF output", "Yes, Flare + Sunburst", "No", "No"],
    ["SVG / transparent output (model API)", "Yes", "No", "No"],
    ["Complexity control (API)", "Yes", "No", "No"],
    [
      "Reference-image edits",
      "Up to 16 references per edit request",
      "Edit flow on the canvas",
      "Edit flow on the canvas",
    ],
    [
      "Where it fits",
      "4K layout and typography, product frames, multi-reference edits",
      "Default for style pages and targeted single-image edits",
      "Earlier comparisons and existing prompt sets",
    ],
  ],
  generatorTitle: "Run GPT Image 2.6",
  generatorBody:
    "Pick a preset or write your own prompt. The form opens on Flare, the current default image model; switch to Sunburst in the model select. Quotes refresh with the quality setting.",
  faqTitle: "FAQ",
  faqs: [
    [
      "What is GPT Image 2.6?",
      "It is OpenAI's newest image model on Berryon, served through APIMart. Berryon exposes two variants, Flare and Sunburst, with text-to-image, animated GIF output, and edit endpoints, custom output sizes, three quality levels, and up to 16 reference images for edits.",
    ],
    [
      "Can I generate an animated GIF?",
      "Yes. In the canvas image settings, switch Output to Animated GIF for GPT Image 2.6, describe the subject, motion, and loop, then choose 2–16 frames and 20–2000 ms per frame. GIF output is text-to-image only: the edit endpoint does not produce GIFs, and a GIF cannot be used as an input reference.",
    ],
    [
      "Does GPT Image 2.6 support SVG and transparent backgrounds?",
      "Yes at the model level: the provider accepts SVG output and a transparent background option, and both examples above were generated that way. The Berryon form on this page currently exposes still images and animated GIF; vector and transparent controls are not exposed in the canvas yet.",
    ],
    [
      "How are GIFs billed?",
      "GIF credits scale with the number of frames: the frame count is grouped into blocks of nine frames, and each block is quoted at the per-image rate for the selected size and quality. A 16-frame medium 640 × 640 GIF therefore quotes two image-equivalents; the generator shows the exact figure before you submit.",
    ],
    [
      "Is GPT Image 2.6 the default model?",
      "Flare is now the default image model across Berryon's canvas and marketing tools. Sunburst is available in the model select, and GPT Image 2.5 and GPT Image 2 remain selectable.",
    ],
    [
      "Should I use Flare or Sunburst?",
      "They accept the same options. Flare is the page default and produced the product and poster examples; Sunburst produced the 4K hero, the editorial portrait, and the chair edit. Pick the variant whose output fits the shot you are making.",
    ],
    [
      "What sizes can I request?",
      "Width and height must be multiples of 16, with a long edge of at most 3840 px and a total between 655,360 and 8,294,400 pixels, at a ratio no wider than 3:1. The form below runs the 1K square preset; custom dimensions go through the API and canvas.",
    ],
    [
      "How much does one image cost?",
      "It depends on total pixels and quality. On this page a 1024 × 1024 low run quotes 4 credits, medium 6, high 10; a 3840 × 2160 high run quotes 28. The table above is generated from the same pricing path as the generator, so the quote you see before submitting matches it.",
    ],
    [
      "Can I generate more than one image per run?",
      "Yes, up to four images in a single request. Credits multiply per image at the selected size and quality.",
    ],
    [
      "Can I edit an existing image?",
      "Yes. The model has an edit endpoint with up to 16 reference images, and the chair example on this page is a single edit pass. The public form below is text-to-image; use the canvas for reference-based edits.",
    ],
    [
      "Do I need markup to get a good edit?",
      "No. A clear written change instruction works, especially when you state what must stay unchanged. Markup is optional guidance when a region needs to be pointed at visually.",
    ],
  ],
  relatedTitle: "Related pages",
  related: [
    ["GPT Image 2.5", "/gpt-image-2-5"],
    ["GPT Image 2", "/gpt-image-2"],
    ["GPT Image 2 vs Nano Banana 2", "/gpt-image-2-vs-nano-banana-2"],
    ["Prompt library", "/prompts"],
  ],
} as const;

export const meta: MetaFunction = (args) =>
  createPublicPageMeta({
    availableLocales: ["en"],
    canonicalPath: route,
    description: copy.description,
    imagePath: gptImage26Og,
    title: copy.title,
  })(args);

export default function GptImage26Page() {
  const faqJsonLd = createFaqJsonLd(copy.faqs.map(([question, answer]) => ({ question, answer })));
  const appJsonLd = {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: "GPT Image 2.6",
    description: copy.description,
    url: canonical,
    applicationCategory: "DesignApplication",
    operatingSystem: "Web",
    featureList: copy.whatsNew.map((item) => item.title),
    screenshot: [
      {
        "@type": "ImageObject",
        contentUrl: marketingAssetUrl(gptImage26Hero.stillSrc),
        encodingFormat: "image/webp",
        width: 1600,
        height: 900,
      },
      ...gptImage26MotionExamples.slice(0, 3).map((example) => ({
        "@type": "ImageObject",
        contentUrl: marketingAssetUrl(example.src),
        encodingFormat: "image/gif",
        width: example.width,
        height: example.height,
      })),
      ...gptImage26Stills.map((still) => ({
        "@type": "ImageObject",
        contentUrl: marketingAssetUrl(still.src),
        encodingFormat: "image/webp",
        width: still.width,
        height: still.height,
      })),
      {
        "@type": "ImageObject",
        contentUrl: marketingAssetUrl(gptImage26Vector),
        encodingFormat: "image/svg+xml",
        width: 1024,
        height: 1024,
      },
    ],
    potentialAction: {
      "@type": "CreateAction",
      target: { "@type": "EntryPoint", urlTemplate: `${canonical}#model-generator` },
    },
  };

  return (
    <div className="min-h-screen text-foreground">
      <PublicHeader locale="en" />
      <main id="main-content" tabIndex={-1} data-testid="gpt-image-2-6">
        <script
          // biome-ignore lint/security/noDangerouslySetInnerHtml: static structured page data
          dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd).replaceAll("<", "\\u003c") }}
          type="application/ld+json"
        />
        <script
          // biome-ignore lint/security/noDangerouslySetInnerHtml: static structured page data
          dangerouslySetInnerHTML={{ __html: JSON.stringify(appJsonLd).replaceAll("<", "\\u003c") }}
          type="application/ld+json"
        />

        <section
          className="mx-auto max-w-6xl px-4 pt-8 pb-6 md:px-6 md:pt-12"
          data-testid="gpt-image-2-6-hero"
        >
          <CdnImage
            alt="Concrete gallery interior with one arched window and raking golden-hour light, rendered at 3840 by 2160"
            className="aspect-video w-full rounded-xl object-cover"
            fetchPriority="high"
            height={gptImage26Hero.height}
            src={gptImage26Hero.src}
            width={gptImage26Hero.width}
          />
          <div className="mt-8 grid items-end gap-8 lg:grid-cols-[minmax(0,1fr)_auto]">
            <div>
              <p className="text-sm text-muted-foreground">{copy.eyebrow}</p>
              <h1 className="mt-3 text-balance font-serif text-4xl leading-tight md:text-6xl">
                {copy.h1}
              </h1>
              <p className="mt-3 font-serif text-2xl leading-tight md:text-3xl">{copy.subline}</p>
              <p className="mt-4 max-w-2xl text-pretty text-lg leading-8 text-muted-foreground">
                {copy.lede}
              </p>
              <p className="mt-3 text-sm text-muted-foreground">{copy.facts}</p>
              <p className="mt-2 text-xs text-muted-foreground">
                Hero: animated GIF · {modelLabels[gptImage26Hero.model]} · {gptImage26Hero.quality}{" "}
                quality · {gptImage26Hero.frames} frames × {gptImage26Hero.frameMs} ms ·{" "}
                {gptImage26Hero.width} × {gptImage26Hero.height}
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Button asChild>
                <a href="#model-generator">{copy.primaryCta}</a>
              </Button>
              <Button asChild variant="secondary">
                <a href="/app">{copy.canvasCta}</a>
              </Button>
            </div>
          </div>
        </section>

        <section
          className="mx-auto max-w-6xl px-4 py-14 md:px-6"
          data-testid="gpt-image-2-6-whats-new"
        >
          <h2 className="font-serif text-3xl md:text-4xl">{copy.whatsNewTitle}</h2>
          <div className="mt-8 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {copy.whatsNew.map((item) => (
              <article className="rounded-2xl border border-border p-5" key={item.title}>
                <h3 className="font-semibold">{item.title}</h3>
                <p className="mt-2 text-muted-foreground text-sm leading-6">{item.body}</p>
              </article>
            ))}
          </div>
        </section>

        <section
          className="mx-auto max-w-6xl px-4 py-14 md:px-6"
          data-testid="gpt-image-2-6-motion"
        >
          <p className="font-medium text-muted-foreground text-xs uppercase tracking-[0.2em]">
            Motion
          </p>
          <h2 className="mt-3 font-serif text-3xl md:text-4xl">{copy.motionTitle}</h2>
          <p className="mt-3 max-w-3xl text-pretty leading-7 text-muted-foreground">
            {copy.motionBody}
          </p>
          <div className="mt-8 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {gptImage26MotionExamples.map((example) => (
              <figure
                className="overflow-hidden rounded-2xl border border-border bg-card"
                key={example.id}
              >
                <CdnImage
                  alt={`Animated GIF: ${titleWords(example.id)} generated by GPT Image 2.6`}
                  className="w-full object-cover"
                  height={example.height}
                  src={example.src}
                  width={example.width}
                />
                <figcaption className="p-4 text-muted-foreground text-sm leading-6">
                  <p className="font-medium text-foreground">{titleWords(example.id)}</p>
                  <p>
                    {modelLabels[example.model]} · {example.quality} · {example.frames} frames ×{" "}
                    {example.frameMs} ms · {example.width} × {example.height}
                  </p>
                </figcaption>
              </figure>
            ))}
          </div>
          <p className="mt-5 max-w-3xl text-muted-foreground text-sm leading-6">
            {copy.motionNote}
          </p>
        </section>

        <section
          className="mx-auto max-w-6xl px-4 py-14 md:px-6"
          data-testid="gpt-image-2-6-formats"
        >
          <p className="font-medium text-muted-foreground text-xs uppercase tracking-[0.2em]">
            Output formats
          </p>
          <h2 className="mt-3 font-serif text-3xl md:text-4xl">{copy.formatsTitle}</h2>
          <p className="mt-3 max-w-3xl text-pretty leading-7 text-muted-foreground">
            {copy.formatsBody}
          </p>
          <div className="mt-8 grid gap-6 md:grid-cols-2">
            <figure className="rounded-2xl border border-border p-4">
              <div className="flex aspect-square items-center justify-center rounded-xl bg-muted">
                <img
                  alt="Vector logomark: an orange ring intersecting a cream circle"
                  className="h-full w-full object-contain"
                  src={marketingAssetUrl(gptImage26Vector)}
                />
              </div>
              <figcaption className="mt-3 text-muted-foreground text-sm">
                SVG · 512 bytes · scalable and editable. Prompt: flat two-color ceramic studio
                logomark.
              </figcaption>
            </figure>
            <figure className="rounded-2xl border border-border p-4">
              <div
                className="flex aspect-[4/5] items-center justify-center rounded-xl"
                style={{
                  backgroundImage:
                    "linear-gradient(45deg, #e5e5e5 25%, transparent 25%), linear-gradient(-45deg, #e5e5e5 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #e5e5e5 75%), linear-gradient(-45deg, transparent 75%, #e5e5e5 75%)",
                  backgroundPosition: "0 0, 0 8px, 8px -8px, -8px 0px",
                  backgroundSize: "16px 16px",
                }}
              >
                <CdnImage
                  alt="Transparent PNG of an orange ceramic vase with a dried branch"
                  className="h-full w-full object-contain"
                  height={1500}
                  src={gptImage26Transparent}
                  width={1200}
                />
              </div>
              <figcaption className="mt-3 text-muted-foreground text-sm">
                Transparent PNG · alpha channel kept · product cut out for layouts and mockups.
              </figcaption>
            </figure>
          </div>
          <p className="mt-5 max-w-3xl text-muted-foreground text-sm leading-6">
            {copy.formatsNote}
          </p>
        </section>

        <section
          className="mx-auto max-w-6xl px-4 py-14 md:px-6"
          data-testid="gpt-image-2-6-parameters"
        >
          <h2 className="font-serif text-3xl md:text-4xl">{copy.parametersTitle}</h2>
          <div className="mt-8 grid gap-8 md:grid-cols-2">
            <article>
              <h3 className="font-serif text-2xl">{copy.sizeTitle}</h3>
              <p className="mt-2 text-muted-foreground text-sm leading-6">{copy.sizeBody}</p>
              <ul className="mt-4 space-y-2 text-muted-foreground text-sm leading-6">
                {copy.sizeRules.map((rule) => (
                  <li
                    className="border-border border-t pt-2 first:border-t-0 first:pt-0"
                    key={rule}
                  >
                    {rule}
                  </li>
                ))}
              </ul>
            </article>
            <article>
              <h3 className="font-serif text-2xl">{copy.qualityTitle}</h3>
              <p className="mt-2 text-muted-foreground text-sm leading-6">{copy.qualityBody}</p>
              <h3 className="mt-6 font-serif text-2xl">{copy.countTitle}</h3>
              <p className="mt-2 text-muted-foreground text-sm leading-6">{copy.countBody}</p>
              <h3 className="mt-6 font-serif text-2xl">{copy.gifTitle}</h3>
              <p className="mt-2 text-muted-foreground text-sm leading-6">{copy.gifBody}</p>
              <h3 className="mt-6 font-serif text-2xl">{copy.referenceTitle}</h3>
              <p className="mt-2 text-muted-foreground text-sm leading-6">{copy.referenceBody}</p>
              <h3 className="mt-6 font-serif text-2xl">{copy.variantTitle}</h3>
              <p className="mt-2 text-muted-foreground text-sm leading-6">{copy.variantBody}</p>
            </article>
          </div>
        </section>

        <section
          className="mx-auto max-w-5xl px-4 py-14 md:px-6"
          data-testid="gpt-image-2-6-credits"
        >
          <h2 className="font-serif text-3xl md:text-4xl">{copy.creditsTitle}</h2>
          <div className="mt-6 overflow-x-auto">
            <table className="w-full min-w-[34rem] text-left text-sm">
              <caption className="sr-only">{copy.creditsTitle}</caption>
              <thead>
                <tr className="border-border border-b text-muted-foreground">
                  <th className="py-3 pr-5 font-medium" scope="col">
                    Size
                  </th>
                  <th className="py-3 pr-5 font-medium" scope="col">
                    Pixels
                  </th>
                  <th className="py-3 pr-5 font-medium" scope="col">
                    Low
                  </th>
                  <th className="py-3 pr-5 font-medium" scope="col">
                    Medium
                  </th>
                  <th className="py-3 pr-5 font-medium" scope="col">
                    High
                  </th>
                </tr>
              </thead>
              <tbody>
                {creditRows.map((row) => (
                  <tr className="border-border border-b" key={row.label}>
                    <td className="py-3 pr-5 font-medium">{row.label}</td>
                    <td className="py-3 pr-5 text-muted-foreground">{row.note}</td>
                    <td className="py-3 pr-5">{row.low}</td>
                    <td className="py-3 pr-5">{row.medium}</td>
                    <td className="py-3 pr-5">{row.high}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-4 max-w-3xl text-muted-foreground text-sm leading-6">
            {copy.creditsNote}
          </p>
        </section>

        <section
          className="mx-auto max-w-6xl px-4 py-14 md:px-6"
          data-testid="gpt-image-2-6-gallery"
        >
          <h2 className="font-serif text-3xl md:text-4xl">{copy.galleryTitle}</h2>
          <p className="mt-2 max-w-2xl text-muted-foreground text-sm">{copy.galleryNote}</p>
          <div className="mt-8 grid gap-6 md:grid-cols-3">
            {gptImage26Stills.map((still) => (
              <figure key={still.id}>
                <CdnImage
                  alt={`${titleWords(still.id)} rendered with ${modelLabels[still.model]}`}
                  className="w-full rounded-xl border border-border object-cover"
                  height={still.height}
                  src={still.src}
                  width={still.width}
                />
                <figcaption className="mt-3 text-muted-foreground text-sm leading-6">
                  <p className="font-medium text-foreground">{titleWords(still.id)}</p>
                  <p>
                    {modelLabels[still.model]} · {still.quality} · {still.width} × {still.height}
                  </p>
                </figcaption>
              </figure>
            ))}
          </div>
          <div className="mt-12 grid items-start gap-8 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
            <div data-testid="gpt-image-2-6-edit">
              <ImageComparisonSlider
                after={{
                  alt: "Reading corner with the armchair reupholstered in deep emerald velvet",
                  height: 1024,
                  src: gptImage26Asset("edit-after"),
                  width: 1024,
                }}
                afterLabel="After edit"
                ariaLabel="Compare the reading corner before and after the armchair edit"
                before={{
                  alt: "Reading corner with a beige boucle armchair beside a tall window",
                  height: 1024,
                  src: gptImage26Asset("edit-before"),
                  width: 1024,
                }}
                beforeLabel="Before edit"
              />
            </div>
            <div>
              <h2 className="font-serif text-3xl">{copy.editTitle}</h2>
              <p className="mt-3 leading-7 text-muted-foreground">{copy.editBody}</p>
              <p className="mt-3 text-muted-foreground text-sm">
                {modelLabels["gpt-image-2.6-sunburst"]} · edit endpoint · 1024 × 1024
              </p>
            </div>
          </div>
        </section>

        <section
          className="mx-auto max-w-6xl px-4 py-14 md:px-6"
          data-testid="gpt-image-2-6-comparison"
        >
          <h2 className="font-serif text-3xl md:text-4xl">{copy.comparisonTitle}</h2>
          <div className="mt-6 overflow-x-auto">
            <table className="w-full min-w-[44rem] text-left text-sm">
              <caption className="sr-only">{copy.comparisonTitle}</caption>
              <thead>
                <tr className="border-border border-b text-muted-foreground">
                  {copy.comparisonHeaders.map((header) => (
                    <th className="py-3 pr-5 font-medium" key={header} scope="col">
                      {header}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {copy.comparisonRows.map((row) => (
                  <tr className="border-border border-b align-top" key={row[0]}>
                    {row.map((cell, index) => (
                      <td
                        className={
                          index === 0 ? "py-3 pr-5 font-medium" : "py-3 pr-5 text-muted-foreground"
                        }
                        key={`${row[0]}-${cell}`}
                      >
                        {cell}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="mx-auto max-w-352 px-4 py-8 md:px-6">
          <div className="mx-auto max-w-3xl text-center">
            <h2 className="font-serif text-3xl md:text-4xl">{copy.generatorTitle}</h2>
            <p className="mt-3 text-muted-foreground">{copy.generatorBody}</p>
          </div>
          <ModelGenerator
            locale="en"
            modelIds={generatorModels as readonly AIModel[]}
            page={{
              modelId: "gpt-image-2.6-flare",
              route,
              slug: "gpt-image-2-6",
              title: "GPT Image 2.6",
            }}
            prompts={generatorPrompts}
            supportedAspectRatios={["1:1"]}
          />
        </section>

        <section className="mx-auto max-w-3xl px-4 py-16 md:px-6" id="faq">
          <h2 className="font-serif text-3xl md:text-4xl">{copy.faqTitle}</h2>
          <dl className="mt-8 space-y-7">
            {copy.faqs.map(([question, answer]) => (
              <div key={question}>
                <dt className="font-medium">{question}</dt>
                <dd className="mt-2 leading-7 text-muted-foreground">{answer}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section
          className="mx-auto max-w-5xl border-border border-t px-4 py-10 md:px-6"
          data-testid="gpt-image-2-6-related"
        >
          <h2 className="font-serif text-2xl">{copy.relatedTitle}</h2>
          <div className="mt-4 flex flex-wrap gap-6 text-sm underline underline-offset-4">
            {copy.related.map(([label, href]) => (
              <a href={href} key={href}>
                {label}
              </a>
            ))}
          </div>
        </section>
      </main>
      <PublicFooter />
    </div>
  );
}
