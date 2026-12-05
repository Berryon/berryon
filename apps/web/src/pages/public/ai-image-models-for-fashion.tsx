import { type AIModel, quoteImageCredits } from "@repo/shared";
import type { MetaFunction } from "react-router";
import { CdnImage } from "@/components/common/cdn-image";
import { PublicFooter } from "@/components/layout/public-footer";
import { PublicHeader } from "@/components/layout/public-header";
import { ImageComparisonSlider } from "@/components/public/image-comparison-slider";
import { Button } from "@/components/ui/button";
import { createPublicPageMeta } from "@/lib/public-page-meta";
import {
  aiImageModelsForFashionAssets,
  aiImageModelsForFashionOg,
} from "../../../marketing/data/ai-image-models-for-fashion-assets";
import { marketingAssetUrl } from "../../../marketing/lib/marketing-assets";
import { createFaqJsonLd } from "../../../marketing/lib/page-meta";
import { SITE_BASE_URL } from "../../../marketing/lib/routes";

export const handle = { indexable: true };

const route = "/ai-image-models-for-fashion";
const canonical = `${SITE_BASE_URL}${route}`;

const creditQuote = (model: AIModel) =>
  quoteImageCredits({ modelId: model, quality: "medium", width: 1024, height: 1024 }).finalCredits;

const models = [
  {
    id: "gpt-image-2.6-flare",
    name: "GPT Image 2.6 Flare",
    bestFor: "Campaign graphics with text, fast iterations",
    text: "Strong — headlines, labels, layout",
    refs: "Up to 16 references",
    href: "/gpt-image-2-6",
  },
  {
    id: "gpt-image-2.6-sunburst",
    name: "GPT Image 2.6 Sunburst",
    bestFor: "Editorial frames and detail-heavy product shots",
    text: "Strong — fine type and layout",
    refs: "Up to 16 references",
    href: "/gpt-image-2-6",
  },
  {
    id: "gpt-image-2.5-flare",
    name: "GPT Image 2.5 Flare",
    bestFor: "High-volume production runs on a budget",
    text: "Good",
    refs: "Edit flow on the canvas",
    href: "/gpt-image-2-5",
  },
  {
    id: "seedream-5-pro",
    name: "SeedDream 5 Pro",
    bestFor: "Garment and material swaps from references",
    text: "Good",
    refs: "Up to 10 references",
    href: "/seedream-5-pro",
  },
  {
    id: "flux-3-image",
    name: "FLUX.3 Image",
    bestFor: "One garment from several angles, structured products",
    text: "Good",
    refs: "Up to 10 references",
    href: null,
  },
  {
    id: "nano-banana-2",
    name: "Nano Banana 2",
    bestFor: "Multi-reference composition and layout experiments",
    text: "Limited",
    refs: "Reference-led canvas flow",
    href: "/nano-banana-2",
  },
  {
    id: "midjourney-v8.2",
    name: "Midjourney 8.2",
    bestFor: "Moodboards and directional exploration",
    text: "Limited",
    refs: "No reference editing",
    href: null,
  },
] as const satisfies ReadonlyArray<{
  id: AIModel;
  name: string;
  bestFor: string;
  text: string;
  refs: string;
  href: string | null;
}>;

const jobs = [
  {
    title: "Campaign graphics with text",
    body: "If the frame has to carry a headline, a label, or a price, start with 2.6 Flare. It keeps spelling and layout while you iterate on the art direction.",
    model: "GPT Image 2.6 Flare",
  },
  {
    title: "Editorial consistency",
    body: "For a series with one recurring look, use 2.6 Sunburst at medium or high quality and keep the same references between frames. Consistency improves when the reference set stays stable.",
    model: "GPT Image 2.6 Sunburst",
  },
  {
    title: "Garment and reference edits",
    body: "When the product already exists as a photo, edit rather than regenerate: send the garment and describe what must stay unchanged. 2.6 takes up to 16 references; SeedDream 5 Pro is a second option.",
    model: "GPT Image 2.6 · SeedDream 5 Pro",
  },
  {
    title: "Product mockups",
    body: "For bottles, packaging and brand-color scenes, a detailed prompt plus one product reference is usually enough. Sunburst handles fine reflections; Nano Banana 2 is useful for layout experiments.",
    model: "GPT Image 2.6 Sunburst · Nano Banana 2",
  },
] as const;

const faqs = [
  [
    "Which model should I use for fashion campaigns?",
    "Start with GPT Image 2.6 Flare when the image needs text or a fast iteration loop, and switch to Sunburst for the final editorial frame. Use SeedDream 5 Pro or FLUX.3 when your workflow is reference-photo heavy.",
  ],
  [
    "How were these examples generated?",
    "Every image on this page is a real generation from our own stack, produced with GPT Image 2.6 at the model and quality stated under each example. They show one prompt per job, not a measured ranking.",
  ],
  [
    "How much does one image cost?",
    "For a 1024 × 1024 medium image, credits are listed in the table per model. GPT Image 2.6 quotes 4 credits, FLUX.3 Image 8, Nano Banana 2 2 and Midjourney 8.2 2 (8 per 4-image grid). Larger sizes and higher quality quote more; the generator shows the exact number before you submit.",
  ],
  [
    "Can I keep a model or product consistent across images?",
    "Yes, within limits. Use the same reference photos and a stable prompt for the set, and describe which details must not change. GPT Image 2.6 accepts up to 16 references per edit request.",
  ],
  [
    "Can I edit a photo instead of generating a new one?",
    "Yes. The edit path sends your existing image plus a change instruction, and the model keeps unrelated parts of the frame. The before/after slider on this page shows one garment-color edit.",
  ],
  [
    "Do I need to worry about likeness rights?",
    "Only upload people you have permission to use. Real-person references go through the provider's private-likeness review before generation, and public figures or celebrities are not allowed.",
  ],
] as const;

const related = [
  ["GPT Image 2.6", "/gpt-image-2-6"],
  ["GPT Image 2.5", "/gpt-image-2-5"],
  ["Nano Banana 2", "/nano-banana-2"],
  ["SeedDream 5 Pro", "/seedream-5-pro"],
  ["GPT Image 2 vs Nano Banana 2", "/gpt-image-2-vs-nano-banana-2"],
] as const;

export const meta: MetaFunction = (args) =>
  createPublicPageMeta({
    availableLocales: ["en"],
    canonicalPath: route,
    description:
      "Compare AI image models for fashion and brand work in 2026: campaign text graphics, editorial consistency, garment edits, and mockups with credit costs.",
    imagePath: aiImageModelsForFashionOg.src,
    title: "Best AI Image Models for Fashion & Brand Content (2026) | Berryon",
  })(args);

export default function AiImageModelsForFashionPage() {
  const faqJsonLd = createFaqJsonLd(faqs.map(([question, answer]) => ({ question, answer })));
  const articleJsonLd = {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: "Best AI image models for fashion and brand content in 2026",
    description:
      "A job-based guide to choosing an AI image model for fashion campaigns, editorials, garment edits and product mockups.",
    image: [marketingAssetUrl(aiImageModelsForFashionAssets.editorial.src)],
    dateModified: "2026-11-05",
    author: { "@type": "Organization", name: "Berryon" },
    publisher: { "@type": "Organization", name: "Berryon" },
    mainEntityOfPage: canonical,
  };

  return (
    <div className="min-h-screen text-foreground">
      <PublicHeader locale="en" />
      <main id="main-content" tabIndex={-1} data-testid="ai-image-models-for-fashion">
        <script
          // biome-ignore lint/security/noDangerouslySetInnerHtml: static structured page data
          dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd).replaceAll("<", "\\u003c") }}
          type="application/ld+json"
        />
        <script
          // biome-ignore lint/security/noDangerouslySetInnerHtml: static structured page data
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(articleJsonLd).replaceAll("<", "\\u003c"),
          }}
          type="application/ld+json"
        />

        <section className="mx-auto max-w-5xl px-4 pt-10 md:px-6 md:pt-14">
          <p className="text-sm text-muted-foreground">Fashion & brand · Updated November 2026</p>
          <h1 className="mt-3 text-balance font-serif text-4xl leading-tight md:text-6xl">
            Best AI image models for fashion and brand content
          </h1>
          <p className="mt-4 max-w-3xl text-pretty text-lg leading-8 text-muted-foreground">
            Choose the model by the job, not by the leaderboard. For 2026 fashion and brand work,
            our default is GPT Image 2.6: Flare for campaign graphics and iteration, Sunburst for
            editorials and detail. SeedDream 5 Pro and FLUX.3 cover reference-heavy garment work,
            while Nano Banana 2 and Midjourney 8.2 stay useful for layout experiments and early
            moodboards.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Button asChild>
              <a href="/gpt-image-2-6">Try GPT Image 2.6</a>
            </Button>
            <Button asChild variant="secondary">
              <a href="#comparison">Compare models</a>
            </Button>
          </div>
          <div className="mt-10 overflow-hidden rounded-2xl border border-border">
            <CdnImage
              alt={aiImageModelsForFashionAssets.editorial.alt}
              className="w-full object-cover"
              fetchPriority="high"
              height={aiImageModelsForFashionAssets.editorial.height}
              src={aiImageModelsForFashionAssets.editorial.src}
              width={aiImageModelsForFashionAssets.editorial.width}
            />
            <p className="px-4 py-3 text-xs text-muted-foreground">
              GPT Image 2.6 Sunburst · high · 1024 × 1280 — one editorial prompt, no retouching.
            </p>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-4 py-14 md:px-6" data-testid="choose-by-job">
          <h2 className="font-serif text-3xl md:text-4xl">Choose by the job</h2>
          <div className="mt-8 grid gap-6 md:grid-cols-2">
            {jobs.map((job) => (
              <article className="rounded-2xl border border-border p-5" key={job.title}>
                <h3 className="font-semibold">{job.title}</h3>
                <p className="mt-2 text-muted-foreground text-sm leading-6">{job.body}</p>
                <p className="mt-3 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  {job.model}
                </p>
              </article>
            ))}
          </div>
        </section>

        <section
          className="mx-auto max-w-6xl px-4 py-14 md:px-6"
          data-testid="comparison"
          id="comparison"
        >
          <h2 className="font-serif text-3xl md:text-4xl">Model comparison</h2>
          <p className="mt-2 max-w-3xl text-muted-foreground text-sm">
            Credits are live quotes for one 1024 × 1024 medium-quality image from the same pricing
            path the canvas uses. Text fidelity and reference support are capability notes, not
            measured rankings.
          </p>
          <div className="mt-6 overflow-x-auto">
            <table className="w-full min-w-[46rem] text-left text-sm">
              <caption className="sr-only">AI image models for fashion and brand content</caption>
              <thead>
                <tr className="border-border border-b text-muted-foreground">
                  <th className="py-3 pr-5 font-medium" scope="col">
                    Model
                  </th>
                  <th className="py-3 pr-5 font-medium" scope="col">
                    Best for
                  </th>
                  <th className="py-3 pr-5 font-medium" scope="col">
                    Text fidelity
                  </th>
                  <th className="py-3 pr-5 font-medium" scope="col">
                    Reference edits
                  </th>
                  <th className="py-3 pr-5 font-medium" scope="col">
                    Credits
                  </th>
                </tr>
              </thead>
              <tbody>
                {models.map((model) => (
                  <tr className="border-border border-b" key={model.id}>
                    <td className="py-3 pr-5 font-medium">
                      {model.href ? <a href={model.href}>{model.name}</a> : model.name}
                    </td>
                    <td className="py-3 pr-5 text-muted-foreground">{model.bestFor}</td>
                    <td className="py-3 pr-5 text-muted-foreground">{model.text}</td>
                    <td className="py-3 pr-5 text-muted-foreground">{model.refs}</td>
                    <td className="py-3 pr-5">{creditQuote(model.id)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-4 py-14 md:px-6" data-testid="examples">
          <h2 className="font-serif text-3xl md:text-4xl">Real examples</h2>
          <p className="mt-2 max-w-2xl text-muted-foreground text-sm">
            One prompt per job, generated on our own stack with GPT Image 2.6. No compositing beyond
            the crop.
          </p>
          <div className="mt-8 grid gap-6 md:grid-cols-3">
            {[
              aiImageModelsForFashionAssets.campaignText,
              aiImageModelsForFashionAssets.productMockup,
            ].map((example) => (
              <figure key={example.src}>
                <CdnImage
                  alt={example.alt}
                  className="w-full rounded-xl border border-border object-cover"
                  height={example.height}
                  src={example.src}
                  width={example.width}
                />
                <figcaption className="mt-3 text-muted-foreground text-sm">
                  {example.alt}
                </figcaption>
              </figure>
            ))}
          </div>
          <div className="mt-10 grid items-start gap-8 md:grid-cols-2">
            <ImageComparisonSlider
              after={{
                alt: aiImageModelsForFashionAssets.garmentAfter.alt,
                height: aiImageModelsForFashionAssets.garmentAfter.height,
                src: aiImageModelsForFashionAssets.garmentAfter.src,
                width: aiImageModelsForFashionAssets.garmentAfter.width,
              }}
              afterLabel="After edit"
              ariaLabel="Compare a beige utility jacket before and after a garment-color edit"
              before={{
                alt: aiImageModelsForFashionAssets.garmentBefore.alt,
                height: aiImageModelsForFashionAssets.garmentBefore.height,
                src: aiImageModelsForFashionAssets.garmentBefore.src,
                width: aiImageModelsForFashionAssets.garmentBefore.width,
              }}
              beforeLabel="Before edit"
            />
            <div>
              <h3 className="font-serif text-2xl">Garment edit, rest of the frame kept</h3>
              <p className="mt-2 text-muted-foreground text-sm leading-6">
                The edit only changes the jacket to burnt-orange wool. Pose, framing, background and
                light stay untouched. In the canvas, send the source photo and state what must stay
                unchanged; 2.6 accepts up to 16 references in one edit request.
              </p>
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-5xl px-4 py-14 md:px-6" data-testid="credits">
          <h2 className="font-serif text-3xl md:text-4xl">How credits work</h2>
          <p className="mt-3 max-w-3xl text-muted-foreground">
            Every model quote depends on size and quality. At 1K medium, GPT Image 2.6 and 2.5 quote
            4 credits, FLUX.3 Image 8, Nano Banana 2 2 and Midjourney 8.2 2 (8 per 4-image grid).
            Batch generation multiplies per image. Animated GIF output on GPT Image 2.6 bills per
            nine-frame block.
          </p>
        </section>

        <section className="mx-auto max-w-3xl px-4 py-14 md:px-6" id="faq">
          <h2 className="font-serif text-3xl md:text-4xl">FAQ</h2>
          <dl className="mt-8 space-y-7">
            {faqs.map(([question, answer]) => (
              <div key={question}>
                <dt className="font-medium">{question}</dt>
                <dd className="mt-2 leading-7 text-muted-foreground">{answer}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section className="mx-auto max-w-5xl border-border border-t px-4 py-10 md:px-6">
          <h2 className="font-serif text-2xl">Related pages</h2>
          <div className="mt-4 flex flex-wrap gap-6 text-sm underline underline-offset-4">
            {related.map(([label, href]) => (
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
