import type { MetaFunction } from "react-router";
import { CdnImage } from "@/components/common/cdn-image";
import { PublicFooter } from "@/components/layout/public-footer";
import { PublicHeader } from "@/components/layout/public-header";
import { createPublicPageMeta } from "@/lib/public-page-meta";
import { MarketingVideoGenerator } from "../../../marketing/components/marketing/MarketingVideoGenerator";
import {
  type AiChristmasVideoExampleId,
  aiChristmasVideoAssets,
  aiChristmasVideoExamples,
  aiChristmasVideoOg,
} from "../../../marketing/data/ai-christmas-video-assets";
import { marketingAssetUrl } from "../../../marketing/lib/marketing-assets";
import { createFaqJsonLd } from "../../../marketing/lib/page-meta";
import { SITE_BASE_URL } from "../../../marketing/lib/routes";

export const handle = { indexable: true };

const route = "/ai-christmas-video";
const canonical = `${SITE_BASE_URL}${route}`;

const trendPrompt =
  "Vertical 9:16 photoreal Christmas scene, one continuous take: a quiet village street at dusk under falling snow, warm light glowing in the shop windows, a slow forward camera push, soft natural color, no text, no captions, no logos. Silent clip.";

const presets = [
  {
    id: "street",
    title: "Snowy street",
    prompt:
      "Vertical 9:16 photoreal Christmas scene, one continuous take: a quiet village street at dusk under falling snow, warm light glowing in the shop windows, a slow forward camera push, soft natural color, no text, no captions, no logos. Silent clip.",
  },
  {
    id: "card",
    title: "Candlelit card",
    prompt:
      "Vertical 9:16 photoreal still-life clip, one continuous take: a folded holiday card on a dark wooden table beside a lit candle and a sprig of pine, snow ticking against a window behind it, the flame flickers and the shadow moves, macro lens, shallow depth of field, no text, no captions, no logos. Silent clip.",
  },
  {
    id: "room",
    title: "Tree-lit room",
    prompt:
      "Vertical 9:16 photoreal interior clip, one continuous take: a quiet living room at night lit only by a decorated tree, small warm bulbs breathing, paper-wrapped parcels on the floor, the camera drifts slowly right, soft film grain, no people, no text, no captions, no logos. Silent clip.",
  },
] as const;

const copy = {
  title: "AI Christmas Video Generator — Silent 4-Second Holiday Clips | Berryon",
  description:
    "Describe a Christmas scene and get a silent 4-second 9:16 clip: a snowy street, a candlelit card, a tree-lit room. Add music in the app, then post or send it.",
  h1: "AI Christmas Video Generator",
  eyebrow: "Seasonal clip · Christmas",
  lede: "Write the Christmas scene you want — a street under snow, a card on a table, a tree-lit room — and the page renders it as one silent four-second vertical clip. The clip is built for a card, a story, or a short post: take it into the app, add the music you already have the rights to, and send it.",
  facts: "Text prompt · 4s · 9:16 · 480p · silent mp4",
  primaryCta: "Generate the clip",
  secondaryCta: "See the examples",
  heroAlt: "Snowy village street still from the AI Christmas Video Generator page",
  heroCaption:
    "A still from the snowy-street preset: silent, 9:16, four seconds. The mp4 has no audio track; music is added after the render.",
  previewAlt: "Snowy village street as the generated Christmas clip",
  generatorNote:
    "Pick a preset or rewrite the prompt in the textarea. The silent render is fixed: four seconds, 9:16, 480p. Everything is generated, so no photos leave your device.",
  stepsTitle: "How it works",
  steps: [
    {
      title: "Choose a scene preset",
      body: "Start from a snowy street, a candlelit card, or a tree-lit room, then rewrite the prompt if you want a different scene. The clip is generated from text, so no photos are uploaded.",
    },
    {
      title: "Generate one four-second clip",
      body: "Seedance 2.0 renders one silent 9:16 clip at 480p. The credit price shows before you submit, and the finished mp4 plays in the preview panel on this page.",
    },
    {
      title: "Add the music you own before you send it",
      body: "The mp4 has no audio track. Take it into the app or your editor, attach music you have the rights to, then send it as a card or post it.",
    },
  ],
  examplesTitle: "Example runs",
  examplesNote: "Each clip below used this page's prompt. Silent, 9:16, four seconds.",
  captions: {
    street: "Snowy village street",
    card: "Candlelit card on a table",
  } satisfies Record<AiChristmasVideoExampleId, string>,
  publishingTitle: "Before you post or send",
  publishing: [
    {
      title: "Add the music in the app, not in the file",
      body: "The render is silent on purpose. Attach a track you have the rights to inside the app or your editor, so the clip carries audio without shipping a file with unlicensed music baked in.",
    },
    {
      title: "Keep it vertical",
      body: "The clip is composed full height for stories and messages. Cropping to square, or cutting the top of the frame, loses the framing that makes it read as a greeting.",
    },
    {
      title: "A clip is a card, not a trailer",
      body: "Four seconds, one scene, one camera move. If the message needs more than that, cut between several generated clips instead of asking one take to carry the whole story.",
    },
    {
      title: "Regenerate instead of repairing",
      body: "Four seconds is short enough to rerun. If a candle flickers oddly or the snow drifts the wrong way, generate again rather than editing around the mistake.",
    },
  ],
  faqTitle: "FAQ",
  faqs: [
    [
      "What can I make with an AI Christmas video?",
      "A short, silent vertical clip: a snowy street, a card on a table, a tree-lit room. It works as a story, a message attachment, or a card you send. It is not a full video with dialogue or a soundtrack.",
    ],
    [
      "Does it add music or a voice-over?",
      "No. The render is silent, on purpose. You attach music afterwards in the app or your editor, which also keeps the file free of audio you do not have the rights to use.",
    ],
    [
      "Why is the clip four seconds long?",
      "It is the fixed short run on this page: long enough for one scene and one camera move, short enough to be cheap to rerun. Longer durations and other ratios are available on the AI video generator.",
    ],
    [
      "Can I put my own family photos in the clip?",
      "Not on this page: the scene is generated from text, so no photos are uploaded. For a clip built from your own photos, use the AI avatar video page, which runs the provider's private-likeness review before generation.",
    ],
    [
      "What does one run cost?",
      "The generator shows the exact credit price for the selected model, length, ratio, and resolution before you submit. This page opens on 4 seconds, 9:16 and 480p.",
    ],
  ],
  relatedTitle: "Related pages",
  related: [
    ["AI video generator", "/ai-video-generator"],
    ["Seedance 2.0 model page", "/seedance-2-0"],
    ["AI love story video", "/ai-love-story-video"],
    ["Prompt library", "/prompts"],
  ],
} as const;

export const meta: MetaFunction = (args) =>
  createPublicPageMeta({
    availableLocales: ["en"],
    canonicalPath: route,
    description: copy.description,
    imagePath: aiChristmasVideoOg.src,
    title: copy.title,
  })(args);

export default function AiChristmasVideoPage() {
  const faqJsonLd = createFaqJsonLd(copy.faqs.map(([question, answer]) => ({ question, answer })));
  const appJsonLd = {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: copy.h1,
    description: copy.description,
    url: canonical,
    applicationCategory: "DesignApplication",
    operatingSystem: "Web",
    potentialAction: {
      "@type": "CreateAction",
      target: { "@type": "EntryPoint", urlTemplate: `${canonical}#model-generator` },
    },
  };
  const hero = aiChristmasVideoAssets.street;

  return (
    <div className="min-h-screen text-foreground">
      <PublicHeader locale="en" />
      <main
        id="main-content"
        tabIndex={-1}
        className="mx-auto max-w-352 px-4 pt-6 pb-12 md:px-6 md:pt-8"
        data-testid="ai-christmas-video"
      >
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
          className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_21rem] lg:items-center lg:gap-12"
          data-testid="ai-christmas-video-hero"
        >
          <div className="min-w-0">
            <p className="font-bold text-muted-foreground text-xs tracking-[0.16em]">
              {copy.eyebrow}
            </p>
            <h1 className="mt-3 max-w-4xl font-serif text-4xl font-semibold leading-[1.02] tracking-[-0.04em] md:text-5xl">
              {copy.h1}
            </h1>
            <p className="mt-4 max-w-2xl text-lg text-muted-foreground leading-7">{copy.lede}</p>
            <p className="mt-3 text-muted-foreground text-sm">{copy.facts}</p>
            <div className="mt-6 flex flex-wrap gap-3">
              <a
                className="inline-flex h-11 items-center justify-center rounded-full bg-primary px-5 font-medium text-primary-foreground text-sm"
                href="#model-generator"
              >
                {copy.primaryCta}
              </a>
              <a
                className="inline-flex h-11 items-center justify-center rounded-full border border-border px-5 text-sm"
                href="#examples"
              >
                {copy.secondaryCta}
              </a>
            </div>
          </div>
          <figure className="min-w-0 justify-self-start lg:justify-self-end">
            <CdnImage
              alt={copy.heroAlt}
              className="aspect-[9/16] w-full max-w-[21rem] rounded-2xl border border-border object-cover"
              height={hero.height}
              src={hero.poster}
              width={hero.width}
            />
            <figcaption className="mt-3 max-w-[21rem] text-muted-foreground text-sm leading-6">
              {copy.heroCaption}
            </figcaption>
          </figure>
        </section>

        <MarketingVideoGenerator
          className="mt-12 scroll-mt-28"
          generateAudio={false}
          initialAspectRatio="9:16"
          initialDuration={4}
          initialPrompt={trendPrompt}
          initialResolution="480p"
          locale="en"
          modelIds={["seedance-2.0"]}
          preview={{
            alt: copy.previewAlt,
            poster: aiChristmasVideoAssets.street.poster,
            src: aiChristmasVideoAssets.street.src,
          }}
          promptPresets={presets}
          slug="ai-christmas-video"
          title={"AI Christmas video"}
        />
        <p className="mt-3 max-w-3xl text-muted-foreground text-sm leading-6">
          {copy.generatorNote}
        </p>

        <section
          className="mt-16 border-border border-t pt-10"
          data-testid="ai-christmas-video-steps"
          id="how-it-works"
        >
          <h2 className="font-serif text-3xl md:text-4xl">{copy.stepsTitle}</h2>
          <ol className="mt-8 grid gap-6 md:grid-cols-3">
            {copy.steps.map((step, index) => (
              <li key={step.title}>
                <p className="font-serif text-3xl text-muted-foreground">{index + 1}</p>
                <h3 className="mt-2 font-semibold">{step.title}</h3>
                <p className="mt-2 text-muted-foreground text-sm leading-6">{step.body}</p>
              </li>
            ))}
          </ol>
        </section>

        <section
          className="mt-16 border-border border-t pt-10"
          data-testid="ai-christmas-video-examples"
          id="examples"
        >
          <div className="flex flex-col gap-2 md:flex-row md:items-end md:justify-between">
            <h2 className="font-serif text-3xl md:text-4xl">{copy.examplesTitle}</h2>
            <p className="max-w-xl text-muted-foreground text-sm">{copy.examplesNote}</p>
          </div>
          <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:max-w-3xl">
            {aiChristmasVideoExamples.map((example) => (
              <figure className="min-w-0" key={example.id}>
                <video
                  aria-label={copy.captions[example.id]}
                  className="aspect-[9/16] h-auto w-full rounded-2xl border border-border bg-black object-cover"
                  controls
                  height={example.height}
                  {...{ loading: "lazy" }}
                  muted
                  playsInline
                  poster={marketingAssetUrl(example.poster)}
                  preload="none"
                  src={marketingAssetUrl(example.src)}
                  width={example.width}
                />
                <figcaption className="mt-3 text-sm leading-6">
                  <p className="font-medium">{copy.captions[example.id]}</p>
                  <p className="mt-1 text-muted-foreground">Seedance 2.0 · 4s · 9:16 · silent</p>
                </figcaption>
              </figure>
            ))}
          </div>
        </section>

        <section
          className="mt-16 border-border border-t pt-10"
          data-testid="ai-christmas-video-publishing"
        >
          <h2 className="font-serif text-3xl md:text-4xl">{copy.publishingTitle}</h2>
          <div className="mt-8 grid gap-6 md:grid-cols-2">
            {copy.publishing.map((tip) => (
              <article key={tip.title}>
                <h3 className="font-semibold">{tip.title}</h3>
                <p className="mt-2 text-muted-foreground text-sm leading-6">{tip.body}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="mt-16 border-border border-t pt-10" id="faq">
          <h2 className="font-serif text-3xl md:text-4xl">{copy.faqTitle}</h2>
          <div className="mt-8 grid gap-6 md:grid-cols-2">
            {copy.faqs.map(([question, answer]) => (
              <article key={question}>
                <h3 className="font-semibold">{question}</h3>
                <p className="mt-2 text-muted-foreground text-sm leading-6">{answer}</p>
              </article>
            ))}
          </div>
        </section>

        <section
          className="mt-16 border-border border-t pt-8"
          data-testid="ai-christmas-video-related"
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
