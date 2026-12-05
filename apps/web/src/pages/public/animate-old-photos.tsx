import type { MetaFunction } from "react-router";
import { CdnImage } from "@/components/common/cdn-image";
import { PublicFooter } from "@/components/layout/public-footer";
import { PublicHeader } from "@/components/layout/public-header";
import { createPublicPageMeta } from "@/lib/public-page-meta";
import { MarketingVideoGenerator } from "../../../marketing/components/marketing/MarketingVideoGenerator";
import {
  type AnimateOldPhotosExampleId,
  animateOldPhotosAssets,
  animateOldPhotosExamples,
  animateOldPhotosOg,
} from "../../../marketing/data/animate-old-photos-assets";
import { marketingAssetUrl } from "../../../marketing/lib/marketing-assets";
import { createFaqJsonLd } from "../../../marketing/lib/page-meta";
import { SITE_BASE_URL } from "../../../marketing/lib/routes";

export const handle = { indexable: true };

const route = "/animate-old-photos";
const canonical = `${SITE_BASE_URL}${route}`;

const trendPrompt =
  "Animate this old family photograph with subtle natural motion: one slow blink, a slight head turn and a small smile, camera completely locked. Keep the original faces, clothing, room, wallpaper, photo border and framing unchanged; no color shift, no extra people, no text.";

const presets = [
  {
    id: "memory",
    title: "No photo — vintage memory",
    prompt:
      "Vertical 9:16 photoreal clip of a 1970s family portrait coming alive: warm faded Kodachrome color, soft window light, a mother, father and young daughter standing in a modest living room. The mother blinks and smiles slightly while the others hold still; camera locked, no cuts, no text, no logos. Silent clip.",
  },
] as const;

const privateAvatar = {
  max: 1,
  required: true,
  title: "Upload one old photo",
  body: "One clear photo of the person you want to animate, scanned or photographed flat.",
  photosModeLabel: "Use an old photo",
  presetsModeLabel: "No photo — vintage memory",
  consentLabel:
    "I have permission to use this photo, the person is not a public figure or celebrity, and I understand the provider reviews it before generation.",
  photosNote:
    "The photo is used for the provider's private-likeness review and your clip only. Nothing from this form is added to the examples on this page.",
  reviewingLabel: "Reviewing photos…",
  reviewingNote:
    "Running the provider's private-likeness review. This usually takes a few seconds and can take longer — keep this tab open; the attempt stops after about 90 seconds if the review has not finished.",
  refusedMessage:
    "The provider's private-likeness review refused this photo, so nothing was generated and no credits were charged. Try a clearer front-facing photo of someone who gave permission, or switch to the no-photo mode.",
  timeoutMessage:
    "The review was still running when this attempt timed out. No credits were charged — keep the same photo and press the button again.",
  providerErrorMessage:
    "The provider's review could not be completed, so nothing was generated and no credits were charged. Try again in a moment.",
} as const;

const copy = {
  title: "Animate Old Photos: Bring a Still Photo to Life | Berryon",
  description:
    "Upload one old family photo to generate a silent 4s 9:16 clip with subtle motion. Keep the original face, clothes, and scene; add sound in your app.",
  h1: "Animate an Old Photo",
  eyebrow: "Trend clip · photos that move",
  lede: "Upload one clear old photograph, confirm you have permission, and the page sends it through the provider's private-likeness review before it renders. Approved photos come back as one silent four-second vertical clip with gentle head movement and a blink, so the original framing and background stay intact.",
  facts: "1 photo · provider review · 4s · 9:16 · silent mp4",
  primaryCta: "Generate the clip",
  secondaryCta: "See the examples",
  heroAlt: "Mother Blink example still from the Animate an Old Photo page",
  heroCaption: "A still from an example run: silent, 9:16, four seconds.",
  previewAlt: "Mother Blink as the trend clip output",
  generatorNote:
    "Own-photo runs go through the provider's private-likeness review before generation: usually a few seconds, occasionally up to about 90 — the page holds the request open while it finishes, so do not close the tab. If a photo is refused, nothing is charged; retry with a clearer front-facing photo of someone who gave permission, or switch to the no-photo AI mode. The mp4 always comes back silent.",
  stepsTitle: "How it works",
  steps: [
    {
      title: "Upload one old photo and confirm permission",
      body: "One clear photo, scanned or shot flat. Tick the confirmation that you have permission and that the person is not a public figure or celebrity — the form will not run without it.",
    },
    {
      title: "Wait for the provider review, then the render",
      body: "The video provider reviews the photo for private-likeness approval before generation starts — usually a few seconds, occasionally longer. An approved photo becomes the run's reference image; if it is refused, no credits are charged.",
    },
    {
      title: "Add the trend sound before posting",
      body: "Seedance 2.0 returns one silent four-second 9:16 clip. Take it into TikTok, Reels, or Shorts, pick the trend sound from the in-app library, trim the entrance so the motion lands on the beat, then publish.",
    },
  ],
  examplesTitle: "Example runs",
  examplesNote: "Each clip below used this page's prompt. Silent, 9:16, four seconds.",
  captions: {
    "mother-blink": "Mother Blink",
    "daughter-smile": "Daughter Smile",
  } satisfies Record<AnimateOldPhotosExampleId, string>,
  publishingTitle: "Before you post",
  publishing: [
    {
      title: "Add the sound in the app, not in the file",
      body: "The render is silent on purpose. Picking the trend audio inside TikTok or Reels keeps your clip on the same beat as everyone else's and links it to the live sound page.",
    },
    {
      title: "Stay at 9:16",
      body: "The clip is composed full-height. Cropping to square, or a tight crop that cuts the subjects at the waist, loses the framing that makes the format readable.",
    },
    {
      title: "Name the subjects in the caption",
      body: "Short and plain works: who is in the clip, the trend hashtag, and nothing that claims a real brand, venue, or rights holder.",
    },
    {
      title: "Regenerate instead of repairing",
      body: "Four seconds is short enough to rerun. If a face drifts or a take is off, retry rather than editing around the mistake.",
    },
  ],
  faqTitle: "FAQ",
  faqs: [
    [
      "What is the Animate an Old Photo trend?",
      "A short-form video format where a subject or pair performs one short loop on screen while a viral audio track plays. This page renders only the silent video; the sound is added inside the social app.",
    ],
    [
      "Can I use my own photos?",
      "Yes, with permission. Upload one clear photo of the person you want to animate, tick the permission confirmation, and the provider's private-likeness review runs before generation. The review may refuse a photo.",
    ],
    [
      "Why is the clip four seconds long?",
      "It is the shortest run on this form and matches the loop length most trend audio is cut to. A four-second 480p 9:16 run is also the cheapest combination, which makes it cheap to rerun when a take is not right.",
    ],
    [
      "Why does the downloaded file have no sound?",
      "The render is silent on purpose. Trend audio is added in the social app so the clip uses the live sound page and stays inside the trend's reach.",
    ],
    [
      "What does one run cost?",
      "The generator shows the exact credit price for the selected model, length, ratio, and resolution before you submit. This page opens on 4 seconds, 9:16, 480p, which is the cheapest combination on the form.",
    ],
    [
      "How long does the photo review take?",
      "Usually a few seconds. The page holds the request open while the provider review runs; if it is still processing after about 90 seconds the server asks you to try again. The review is not instant, so keep the tab open until the status clears.",
    ],
    [
      "What happens if the review refuses my photos?",
      "Nothing is charged. You see a refusal message and can retry with clearer, front-facing photos of someone who gave permission, or switch to the no-photo AI mode.",
    ],
  ],
  relatedTitle: "Related pages",
  related: [
    ["Restore old photos first (AI Photo Restoration)", "/photo-restoration"],
    ["Image to Image AI hub", "/image-to-image"],
    ["AI video generator", "/ai-video-generator"],
    ["Seedance 2.0 model page", "/seedance-2-0"],
    ["Seedream 5.5 model page", "/seedream-5-5"],
  ],
} as const;

export const meta: MetaFunction = (args) =>
  createPublicPageMeta({
    availableLocales: ["en"],
    canonicalPath: route,
    description: copy.description,
    imagePath: animateOldPhotosOg.src,
    title: copy.title,
  })(args);

export default function AnimateOldPhotosPage() {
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
  const hero = animateOldPhotosAssets.motherBlink;

  return (
    <div className="min-h-screen text-foreground">
      <PublicHeader locale="en" />
      <main
        className="mx-auto max-w-352 px-4 pt-6 pb-12 md:px-6 md:pt-8"
        data-testid="animate-old-photos"
        id="main-content"
        tabIndex={-1}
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
          data-testid="animate-old-photos-hero"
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
            poster: animateOldPhotosAssets.motherBlink.poster,
            src: animateOldPhotosAssets.motherBlink.src,
          }}
          promptPresets={presets}
          privateAvatar={privateAvatar}
          slug="animate-old-photos"
          title={"Animate an Old Photo video"}
        />
        <p className="mt-3 max-w-3xl text-muted-foreground text-sm leading-6">
          {copy.generatorNote}
        </p>

        <section
          className="mt-16 border-border border-t pt-10"
          data-testid="animate-old-photos-steps"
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
          data-testid="animate-old-photos-examples"
          id="examples"
        >
          <div className="flex flex-col gap-2 md:flex-row md:items-end md:justify-between">
            <h2 className="font-serif text-3xl md:text-4xl">{copy.examplesTitle}</h2>
            <p className="max-w-xl text-muted-foreground text-sm">{copy.examplesNote}</p>
          </div>
          <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:max-w-3xl">
            {animateOldPhotosExamples.map((example) => (
              <figure className="min-w-0" key={example.id}>
                <video
                  aria-label={copy.captions[example.id]}
                  className="aspect-[9/16] w-full rounded-2xl border border-border bg-black object-cover"
                  controls
                  muted
                  playsInline
                  poster={marketingAssetUrl(example.poster)}
                  preload="metadata"
                  src={marketingAssetUrl(example.src)}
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
          data-testid="animate-old-photos-publishing"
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
          data-testid="animate-old-photos-related"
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
