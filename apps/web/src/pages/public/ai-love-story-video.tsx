import { quoteVideoCredits } from "@repo/shared";
import type { MetaFunction } from "react-router";
import { PublicFooter } from "@/components/layout/public-footer";
import { PublicHeader } from "@/components/layout/public-header";
import { createPublicPageMeta } from "@/lib/public-page-meta";
import { MarketingVideoGenerator } from "../../../marketing/components/marketing/MarketingVideoGenerator";
import {
  type AiLoveStoryVideoExampleId,
  aiLoveStoryVideoAssets,
  aiLoveStoryVideoExamples,
  aiLoveStoryVideoOg,
} from "../../../marketing/data/ai-love-story-video-assets";
import { marketingAssetUrl } from "../../../marketing/lib/marketing-assets";
import { createFaqJsonLd } from "../../../marketing/lib/page-meta";
import { SITE_BASE_URL } from "../../../marketing/lib/routes";

export const handle = { indexable: true };

const route = "/ai-love-story-video";
const canonical = `${SITE_BASE_URL}${route}`;

const couplePrompt =
  "Vertical 9:16 photoreal clip, one continuous take: the two people from the reference photos stand close together in a softly lit room, looking at each other and then toward camera with a small shared smile and a hand squeeze. Warm window light, gentle slow push-in, shallow depth of field. Silent clip, no text, no captions, no logos.";

const storyPresets = [
  {
    id: "couple",
    title: "Couple",
    prompt: couplePrompt,
  },
  {
    id: "proposal",
    title: "Proposal",
    prompt:
      "Vertical 9:16 photoreal clip, one continuous take: one of the two people from the reference photos lowers onto one knee in a warm evening courtyard strung with small lights and opens a ring box; the other reacts with surprise and joy, hands to face, then reaches down. Warm cinematic light, gentle slow push-in, shallow depth of field. Silent clip, no text, no captions, no logos.",
  },
  {
    id: "wedding",
    title: "Wedding",
    prompt:
      "Vertical 9:16 photoreal clip, one continuous take: the two people from the reference photos stand facing each other under a simple floral arch in soft daylight, dressed in wedding attire, holding hands while confetti drifts down and both smile. Gentle slow push-in, shallow depth of field, natural light. Silent clip, no text, no captions, no logos.",
  },
] as const;

const privateAvatar = {
  max: 2,
  required: true,
  showPresetsInPhotosMode: true,
  title: "Upload two photos",
  body: "One clear front-facing photo per person.",
  photosModeLabel: "Use your own photos",
  presetsModeLabel: "No photos — AI cast",
  consentLabel:
    "I have permission to use both photos, and neither person is a public figure or celebrity. I understand the provider reviews them before generation.",
  photosNote:
    "Photos are used for the provider's private-likeness review and your clip only. Nothing from this form is added to the examples on this page.",
  reviewingLabel: "Reviewing photos…",
  reviewingNote:
    "Running the provider's private-likeness review. This usually takes a few seconds and can take longer — keep this tab open; the attempt stops after about 90 seconds if the review has not finished.",
  refusedMessage:
    "The provider's private-likeness review refused these photos, so nothing was generated and no credits were charged. Try clearer front-facing photos of people who gave permission, or switch to the no-photo AI cast mode.",
  timeoutMessage:
    "The review was still running when this attempt timed out. No credits were charged — keep the same photos and press the button again.",
  providerErrorMessage:
    "The provider's review could not be completed, so nothing was generated and no credits were charged. Try again in a moment.",
} as const;

const fourSecondQuote = quoteVideoCredits({
  duration: 4,
  modelId: "seedance-2.0",
  resolution: "480p",
}).finalCredits;

const copy = {
  title: "AI Love Story Video From Photos: 4-Second Clip | Berryon",
  description:
    "Upload two photos, choose a story style, and generate a silent 4-second 9:16 love-story clip. Add your own music, then post it.",
  h1: "AI Love Story Video Generator",
  eyebrow: "Love story clip · your photos",
  lede: "Turn two portraits into one short love-story scene. Upload a photo of each person, pick a story style, and the provider's private-likeness review runs before Seedance 2.0 renders a silent four-second vertical clip. Add your own music in TikTok, Reels, or Shorts and post.",
  facts: "2 photos · provider review · 4s · 9:16 · silent mp4",
  primaryCta: "Generate the clip",
  secondaryCta: "See the two examples",
  heroAlt:
    "Couple in a softly lit room looking at each other, from the AI love story video example",
  heroCaption:
    "The Couple style: both photos in one continuous take, slow push-in, silent. The examples use fictional reference portraits, not user uploads.",
  generatorNote:
    "Both photos go through the provider's private-likeness review before generation: usually a few seconds, occasionally up to about 90 — the page holds the request open while it finishes, so do not close the tab. If a photo is refused, nothing is charged. The style chips switch the scene prompt without changing the two photo slots. The mp4 comes back silent; the music is yours to add.",
  stepsTitle: "How it works",
  steps: [
    {
      title: "Upload two photos and confirm permission",
      body: "One clear front-facing photo per person. Tick the confirmation that you have their permission and that neither person is a public figure or celebrity — the form will not run without it.",
    },
    {
      title: "Choose a story style",
      body: "Couple, Proposal, and Wedding set the same pair in a different scene and beat. Pick a chip, then edit the prompt if you want a different setting, gesture, or camera move.",
    },
    {
      title: "Generate, then add your own music",
      body: "Seedance 2.0 returns one silent four-second 9:16 clip after the review approves. Take it into TikTok, Reels, or Shorts, attach a track you are allowed to use, then publish.",
    },
  ],
  stylesTitle: "Three story styles",
  stylesNote:
    "Every style keeps both of your photos in the clip. Only the scene, gesture, and camera note change.",
  styles: [
    {
      title: "Couple",
      body: "Two people close together in a softly lit room, a shared smile and a hand squeeze, slow push-in. The default style on this page.",
    },
    {
      title: "Proposal",
      body: "One person goes down on one knee in a warmly lit courtyard while the other reacts; a ring box, surprise, and a reach of the hands.",
    },
    {
      title: "Wedding",
      body: "The pair face each other under a floral arch in soft daylight, holding hands while confetti drifts down. Wedding attire, natural light.",
    },
  ],
  examplesTitle: "Two real runs",
  examplesNote:
    "Both clips used this page's prompts and two reference stills of AI-generated fictional people. Silent, 9:16, four seconds.",
  captions: {
    couple: "Couple style — the pair in a softly lit room, slow push-in, hands together.",
    proposal: "Proposal style — one knee, a ring box, and the reaction, one continuous take.",
  } satisfies Record<AiLoveStoryVideoExampleId, string>,
  reviewTitle: "What the provider review checks",
  reviewIntro:
    "Before any generation, the video provider screens both photos for private-likeness approval. It is not a permission check, and it may refuse a photo.",
  reviewPoints: [
    "You need permission from both people before uploading their photos. Public figures and celebrities are refused.",
    "Review usually finishes in seconds and the server gives up after about 90 seconds; a timeout is retryable.",
    "A refused or timed-out review charges nothing. The credit price applies only to the generation run.",
    "Photos are used for the review and your clip only. They are not published to the examples on this page.",
  ],
  creditsTitle: "What one run costs",
  creditsBody: `A four-second 480p 9:16 run on Seedance 2.0 quotes ${fourSecondQuote} credits at current pricing. The generator shows the same live quote before you submit. The provider review itself is free — a refused or timed-out review charges nothing, and a successful render charges the quoted generation price only.`,
  faqTitle: "AI Love Story Video FAQ",
  faqs: [
    [
      "Do both people need a photo?",
      "Yes. Each upload slot takes one clear, front-facing photo. A single frame that already contains both people can fill both slots if you crop each person out first; the review judges every photo separately.",
    ],
    [
      "Can I use pets?",
      "Yes, as long as you own the animals or have the owner's permission. Two pets, or one person and one pet, both fill the two slots and go through the same review.",
    ],
    [
      "Where does the sound come from?",
      "Not from Berryon. The clip renders silent on purpose; attach a track you are licensed to use inside TikTok, Reels, or Shorts, or add your own recording.",
    ],
    [
      "What does the provider's review check?",
      "The provider screens each photo for private-likeness approval before generation starts. It is not a permission check and it may refuse a photo. A refusal does not charge credits.",
    ],
    [
      "How long does the review take?",
      "Usually a few seconds, but it can take longer. The server gives up after about 90 seconds and asks you to retry with the same photos; nothing is charged for the review.",
    ],
    [
      "Whose photos am I allowed to upload?",
      "People who gave you permission, and not public figures or celebrities. Photos are used to run the review and the clip you asked for, and they are not added to the public examples on this page.",
    ],
  ],
  relatedTitle: "Related pages",
  related: [
    ["Hotel Lobby AI", "/hotel-lobby-ai"],
    ["Angry Dance filter", "/angry-dance-filter"],
    ["AI avatar video", "/ai-avatar-video"],
    ["GPT Image 2.6", "/gpt-image-2-6"],
  ],
} as const;

export const meta: MetaFunction = (args) =>
  createPublicPageMeta({
    availableLocales: ["en"],
    canonicalPath: route,
    description: copy.description,
    imagePath: aiLoveStoryVideoOg.src,
    title: copy.title,
  })(args);

export default function AiLoveStoryVideoPage() {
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
  const hero = aiLoveStoryVideoAssets.couple;

  return (
    <div className="min-h-screen text-foreground">
      <PublicHeader locale="en" />
      <main
        id="main-content"
        tabIndex={-1}
        className="mx-auto max-w-352 px-4 pt-6 pb-12 md:px-6 md:pt-8"
        data-testid="ai-love-story-video"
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
          data-testid="ai-love-story-video-hero"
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
            <video
              aria-label={copy.heroAlt}
              className="aspect-[9/16] h-auto w-full max-w-[21rem] rounded-2xl border border-border bg-black object-cover"
              controls
              height={hero.height}
              muted
              playsInline
              poster={marketingAssetUrl(hero.poster)}
              preload="none"
              src={marketingAssetUrl(hero.src)}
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
          initialPrompt={couplePrompt}
          initialResolution="480p"
          locale="en"
          modelIds={["seedance-2.0"]}
          preview={{
            alt: "Couple as the AI love story video output",
            poster: aiLoveStoryVideoAssets.couple.poster,
            src: aiLoveStoryVideoAssets.couple.src,
          }}
          privateAvatar={privateAvatar}
          promptPresets={storyPresets}
          slug="ai-love-story-video"
          title="AI love story video"
        />
        <p className="mt-3 max-w-3xl text-muted-foreground text-sm leading-6">
          {copy.generatorNote}
        </p>

        <section
          className="mt-16 border-border border-t pt-10"
          data-testid="ai-love-story-video-steps"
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
          data-testid="ai-love-story-video-styles"
        >
          <h2 className="font-serif text-3xl md:text-4xl">{copy.stylesTitle}</h2>
          <p className="mt-3 max-w-2xl text-muted-foreground text-sm leading-6">
            {copy.stylesNote}
          </p>
          <div className="mt-8 grid gap-6 md:grid-cols-3">
            {copy.styles.map((style) => (
              <article className="rounded-2xl border border-border p-5" key={style.title}>
                <h3 className="font-serif text-2xl">{style.title}</h3>
                <p className="mt-2 text-muted-foreground text-sm leading-6">{style.body}</p>
                <p className="mt-3 text-muted-foreground text-xs">Uses both uploaded photos.</p>
              </article>
            ))}
          </div>
        </section>

        <section
          className="mt-16 border-border border-t pt-10"
          data-testid="ai-love-story-video-examples"
          id="examples"
        >
          <div className="flex flex-col gap-2 md:flex-row md:items-end md:justify-between">
            <h2 className="font-serif text-3xl md:text-4xl">{copy.examplesTitle}</h2>
            <p className="max-w-xl text-muted-foreground text-sm">{copy.examplesNote}</p>
          </div>
          <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:max-w-3xl">
            {aiLoveStoryVideoExamples.map((example) => (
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
          data-testid="ai-love-story-video-review"
        >
          <h2 className="font-serif text-3xl md:text-4xl">{copy.reviewTitle}</h2>
          <p className="mt-3 max-w-3xl text-muted-foreground leading-7">{copy.reviewIntro}</p>
          <ul className="mt-6 grid max-w-4xl gap-4 md:grid-cols-2">
            {copy.reviewPoints.map((point) => (
              <li
                className="border-border border-t pt-3 text-muted-foreground text-sm leading-6"
                key={point}
              >
                {point}
              </li>
            ))}
          </ul>
        </section>

        <section
          className="mt-16 border-border border-t pt-10"
          data-testid="ai-love-story-video-credits"
        >
          <h2 className="font-serif text-3xl md:text-4xl">{copy.creditsTitle}</h2>
          <p className="mt-3 max-w-3xl text-muted-foreground leading-7">{copy.creditsBody}</p>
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
          data-testid="ai-love-story-video-related"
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
