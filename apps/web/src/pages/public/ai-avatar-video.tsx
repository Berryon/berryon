import type { MetaFunction } from "react-router";
import { CdnImage } from "@/components/common/cdn-image";
import { PublicFooter } from "@/components/layout/public-footer";
import { PublicHeader } from "@/components/layout/public-header";
import { createPublicPageMeta } from "@/lib/public-page-meta";
import { MarketingVideoGenerator } from "../../../marketing/components/marketing/MarketingVideoGenerator";
import {
  type AiAvatarVideoExampleId,
  aiAvatarVideoAssets,
  aiAvatarVideoExamples,
  aiAvatarVideoOg,
} from "../../../marketing/data/ai-avatar-video-assets";
import { marketingAssetUrl } from "../../../marketing/lib/marketing-assets";
import { createFaqJsonLd } from "../../../marketing/lib/page-meta";
import { SITE_BASE_URL } from "../../../marketing/lib/routes";

export const handle = { indexable: true };

const route = "/ai-avatar-video";
const canonical = `${SITE_BASE_URL}${route}`;

/** Fixed avatar prompt: one approved photo, one silent talking-head take. */
const avatarPrompt =
  "Vertical 9:16 photoreal talking-head clip from the uploaded photo: the same person speaks directly to camera in a bright neutral studio, medium close-up at eye level, natural blinking, small head tilts and restrained hand gestures as if delivering one short line, soft key light, shallow depth of field, one continuous take. Silent clip, no text, no captions, no logos.";

const avatarPresets = [
  {
    id: "presenter",
    title: "Presenter",
    prompt:
      "Vertical 9:16 photoreal talking-head clip from the uploaded photo: the same person presents to camera in a warm office with a softly blurred backdrop, framed from the chest up at eye level, calm presenter cadence, natural gestures, soft window light, one continuous take. Silent clip, no text, no captions, no logos.",
  },
  {
    id: "ugc-host",
    title: "UGC host",
    prompt:
      "Vertical 9:16 photoreal selfie-style talking-head clip from the uploaded photo: the same person holds the camera slightly above eye level in a casual home setting, energetic UGC ad host delivery to the lens, small hand gestures near the camera, natural indoor light, one continuous take. Silent clip, no text, no captions, no logos.",
  },
  {
    id: "explainer",
    title: "Explainer",
    prompt:
      "Vertical 9:16 photoreal explainer clip from the uploaded photo: the same person stands in a clean studio with a soft neutral backdrop, medium close-up at eye level, measured explainer delivery with occasional pointing gestures, even soft light, one continuous take. Silent clip, no text, no captions, no logos.",
  },
] as const;

const privateAvatar = {
  max: 1,
  required: true,
  title: "Upload one photo",
  body: "One clear, front-facing photo of one person.",
  photosModeLabel: "Use your own photo",
  presetsModeLabel: "No photo — AI avatar",
  consentLabel:
    "I have permission to use this photo, and the person is not a public figure or celebrity. I understand the provider reviews the photo before generation.",
  photosNote:
    "The photo is used for the provider's private-likeness review and your clip only. Nothing from this form is added to the examples on this page.",
  reviewingLabel: "Reviewing photo…",
  reviewingNote:
    "Running the provider's private-likeness review. This usually takes a few seconds and can take longer — keep this tab open; the attempt stops after about 90 seconds if the review has not finished.",
  refusedMessage:
    "The provider's private-likeness review refused this photo, so nothing was generated and no credits were charged. Try a clearer front-facing photo of someone who gave permission, or switch to the no-photo AI avatar mode.",
  timeoutMessage:
    "The review was still running when this attempt timed out. No credits were charged — keep the same photo and press the button again.",
  providerErrorMessage:
    "The provider's review could not be completed, so nothing was generated and no credits were charged. Try again in a moment.",
} as const;

const copy = {
  title: "AI Avatar Generator: Talking Avatar Video from a Photo | Berryon",
  description:
    "Upload one clear front-facing photo to generate a silent 4-second 9:16 talking-head clip. The provider reviews the photo first; add voice or music separately.",
  h1: "AI Avatar Generator",
  eyebrow: "Talking-head clip · one photo",
  lede: "Upload one clear front-facing photo of one person and this page sends it through the video provider's private-likeness review before rendering. Once approved, the photo becomes a moving talking-head take: the same person speaks to camera with natural head movement in a vertical 9:16 frame. The mp4 is silent on purpose — add a voiceover, your own recording, or music in your editor or the social app.",
  facts: "1 photo · provider review · 4s · 9:16 · silent mp4",
  primaryCta: "Generate from your photo",
  secondaryCta: "See two real examples",
  heroAlt: "Presenter delivering a talking-head line to camera in a bright neutral studio",
  heroCaption:
    "A still from an example run: one approved photo becomes a silent talking-head take. The examples cast AI-generated fictional people, not user uploads.",
  generatorNote:
    "Photo runs go through the provider's private-likeness review before generation: usually a few seconds, occasionally up to about 90 — the page holds the request open while it finishes, so do not close the tab. If the photo is refused, nothing is charged; retry with a clearer front-facing photo of someone who gave permission, or switch to the no-photo AI avatar mode. The mp4 always comes back silent and nothing from this form is added to the examples on this page.",
  whatTitle: "What this page makes",
  whatBody: [
    "One photo in, one silent four-second talking-head clip out. The model keeps the person from the photo — face, hair, and clothing — and animates a short, natural delivery to camera in a vertical 9:16 frame.",
    "You describe the scene and the line they are delivering so the performance reads as speaking; no audio is generated. Add a voiceover, an AI voice you have the rights to use, or music later in your editor or the social app.",
  ],
  useCasesTitle: "Where a silent avatar clip works",
  useCases: [
    {
      title: "Presenter",
      body: "A calm studio take for intros, announcements, and course modules. Pair it with a recorded voiceover so the delivery and the script stay in sync.",
    },
    {
      title: "UGC ad host",
      body: "A hand-held, selfie-style take that reads like a creator talking to the camera. Record the ad read yourself or use a licensed voice, then cut the clip into the rest of the spot.",
    },
    {
      title: "Explainer",
      body: "A clean studio take you can reuse across product pages and short explainers. Split one clip into segments or regenerate the same photo with a new line.",
    },
  ],
  stepsTitle: "How it works",
  steps: [
    {
      title: "Upload one clear front-facing photo",
      body: "One person, face clearly visible, even lighting. Tick the confirmation that you have their permission and that they are not a public figure or celebrity — the form will not run without it.",
    },
    {
      title: "Describe the scene and the line they deliver",
      body: "Write the setting, framing, and the short line they are saying so the mouth, eyes, and gestures read as natural speech. Pick one of the three presets if you want a ready-made framing.",
    },
    {
      title: "Generate a silent 4-second clip",
      body: "Seedance 2.0 returns one silent four-second 9:16 clip. Take it into your editor or social app, add a voiceover or music, then post or cut it into a longer video.",
    },
  ],
  presetsTitle: "Three framings for a talking-head take",
  presetsNote:
    "Working from a photo is the main path. If you do not want to upload one, switch to the no-photo mode and each preset generates an AI avatar in a fictional studio instead.",
  presets: [
    {
      title: "Presenter",
      body: "Warm office backdrop, chest-up framing, calm delivery. Closest to a corporate intro or training module.",
    },
    {
      title: "UGC host",
      body: "Hand-held selfie angle in a normal home setting, energetic delivery. Built for short-form ads and creator-style segments.",
    },
    {
      title: "Explainer",
      body: "Clean studio backdrop, medium close-up, measured delivery. A reusable take for product and how-to videos.",
    },
  ],
  examplesTitle: "Two real runs",
  examplesNote:
    "Both clips used this page's prompt and a reference still of an AI-generated fictional person. Silent, 9:16, four seconds.",
  captions: {
    presenter: "Presenter framing — chest-up, soft light, calm delivery to camera.",
    explainer: "Explainer framing — clean studio backdrop, measured delivery, small gestures.",
  } satisfies Record<AiAvatarVideoExampleId, string>,
  reviewTitle: "Permission and the private-likeness review",
  reviewIntro:
    "Uploading someone's face is a permission decision, not just a file upload. This page asks you to confirm both points before the form runs, and the video provider reviews the photo independently.",
  reviewBullets: [
    {
      title: "You need permission",
      body: "Only upload a photo of someone who agreed to appear in a generated clip. If they change their mind later, take the clip down.",
    },
    {
      title: "No public figures or celebrities",
      body: "Public figures, celebrities, and photos of people you do not have permission to use are refused by the provider review even when the file uploads successfully.",
    },
    {
      title: "About 90 seconds at most",
      body: "The review is not instant. The request is held open while it runs; if it is still processing after about 90 seconds the page asks you to try again with the same photo.",
    },
    {
      title: "Refusals are free",
      body: "A refused or timed-out review creates no clip and charges no credits. Only an approved review proceeds to the credit-priced render.",
    },
  ],
  creditsTitle: "What it costs",
  creditsBody:
    "This page opens on 4 seconds, 9:16, 480p, the cheapest combination on the form, and the generator shows the exact credit price for the selected settings before you submit. A refused or timed-out review does not charge credits. Longer clips and higher resolutions cost more; regenerate rather than paying to repair a take you do not like.",
  faqTitle: "AI avatar video FAQ",
  faqs: [
    [
      "How does the private-likeness review work?",
      "Upload one clear front-facing photo and tick the confirmation that you have permission. The video provider reviews the photo before anything is generated — usually a few seconds, occasionally up to about 90. An approved photo becomes the reference for your clip; a refusal charges nothing and lets you retry with a clearer photo.",
    ],
    [
      "Can one clip feature more than one person?",
      "No. This page is built for one talking-head take from one photo. To put two people in one clip, use the two-photo trend pages instead.",
    ],
    [
      "Can I upload a celebrity photo?",
      "No. Public figures, celebrities, and photos you do not have permission to use are refused. Upload only a photo of someone who agreed to appear, and tick the confirmation before submitting.",
    ],
    [
      "What about glasses, hats, or accessories?",
      "The face has to stay clearly visible for the review and the render. Thin frames and clear glasses usually work; heavy glare, masks, or hats that hide the face may be refused. A plain front-facing portrait with even light is the safest input.",
    ],
    [
      "Where does the audio come from?",
      "The render is silent. Record a voiceover, use a licensed or AI voice you have the rights to use, or add music in your editor or the social app. The page never bakes audio into the clip, so you can change the voice or track without regenerating.",
    ],
    [
      "Can I use the clip commercially?",
      "That depends on the rights you hold. You are responsible for the photo, the person's permission, the voice or music you add, and the platform rules where you advertise. This page only enforces permission and the provider's private-likeness review, not a licence for the final video.",
    ],
  ],
  relatedTitle: "Related pages",
  related: [
    ["AI love story video", "/ai-love-story-video"],
    ["Hotel Lobby AI video", "/hotel-lobby-ai"],
    ["GPT Image 2.6", "/gpt-image-2-6"],
    ["GPT Image 2.5", "/gpt-image-2-5"],
  ],
} as const;

export const meta: MetaFunction = (args) =>
  createPublicPageMeta({
    availableLocales: ["en"],
    canonicalPath: route,
    description: copy.description,
    imagePath: aiAvatarVideoOg.src,
    title: copy.title,
  })(args);

export default function AiAvatarVideoPage() {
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
  const hero = aiAvatarVideoAssets.presenter;

  return (
    <div className="min-h-screen text-foreground">
      <PublicHeader locale="en" />
      <main
        id="main-content"
        tabIndex={-1}
        className="mx-auto max-w-352 px-4 pt-6 pb-12 md:px-6 md:pt-8"
        data-testid="ai-avatar-video"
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
          data-testid="ai-avatar-video-hero"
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
          initialPrompt={avatarPrompt}
          initialResolution="480p"
          locale="en"
          modelIds={["seedance-2.0"]}
          preview={{
            alt: "Presenter avatar clip output",
            poster: aiAvatarVideoAssets.presenter.poster,
            src: aiAvatarVideoAssets.presenter.src,
          }}
          privateAvatar={privateAvatar}
          promptPresets={avatarPresets}
          slug="ai-avatar-video"
          title="AI avatar video"
        />
        <p className="mt-3 max-w-3xl text-muted-foreground text-sm leading-6">
          {copy.generatorNote}
        </p>

        <section
          className="mt-16 border-border border-t pt-10"
          data-testid="ai-avatar-video-what"
          id="what-it-is"
        >
          <h2 className="font-serif text-3xl md:text-4xl">{copy.whatTitle}</h2>
          {copy.whatBody.map((paragraph) => (
            <p className="mt-4 max-w-3xl text-muted-foreground leading-7" key={paragraph}>
              {paragraph}
            </p>
          ))}
        </section>

        <section
          className="mt-16 border-border border-t pt-10"
          data-testid="ai-avatar-video-use-cases"
        >
          <h2 className="font-serif text-3xl md:text-4xl">{copy.useCasesTitle}</h2>
          <div className="mt-8 grid gap-6 md:grid-cols-3">
            {copy.useCases.map((useCase) => (
              <article className="rounded-2xl border border-border p-5" key={useCase.title}>
                <h3 className="font-serif text-2xl">{useCase.title}</h3>
                <p className="mt-2 text-muted-foreground text-sm leading-6">{useCase.body}</p>
              </article>
            ))}
          </div>
        </section>

        <section
          className="mt-16 border-border border-t pt-10"
          data-testid="ai-avatar-video-steps"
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
          data-testid="ai-avatar-video-presets"
          id="presets"
        >
          <div className="flex flex-col gap-2 md:flex-row md:items-end md:justify-between">
            <h2 className="font-serif text-3xl md:text-4xl">{copy.presetsTitle}</h2>
            <p className="max-w-xl text-muted-foreground text-sm">{copy.presetsNote}</p>
          </div>
          <div className="mt-8 grid gap-6 md:grid-cols-3">
            {copy.presets.map((preset) => (
              <article className="rounded-2xl border border-border p-5" key={preset.title}>
                <h3 className="font-serif text-2xl">{preset.title}</h3>
                <p className="mt-2 text-muted-foreground text-sm leading-6">{preset.body}</p>
              </article>
            ))}
          </div>
        </section>

        <section
          className="mt-16 border-border border-t pt-10"
          data-testid="ai-avatar-video-examples"
          id="examples"
        >
          <div className="flex flex-col gap-2 md:flex-row md:items-end md:justify-between">
            <h2 className="font-serif text-3xl md:text-4xl">{copy.examplesTitle}</h2>
            <p className="max-w-xl text-muted-foreground text-sm">{copy.examplesNote}</p>
          </div>
          <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:max-w-3xl">
            {aiAvatarVideoExamples.map((example) => (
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
          data-testid="ai-avatar-video-review"
          id="permission"
        >
          <h2 className="font-serif text-3xl md:text-4xl">{copy.reviewTitle}</h2>
          <p className="mt-4 max-w-3xl text-muted-foreground leading-7">{copy.reviewIntro}</p>
          <div className="mt-8 grid gap-6 md:grid-cols-2">
            {copy.reviewBullets.map((item) => (
              <article key={item.title}>
                <h3 className="font-semibold">{item.title}</h3>
                <p className="mt-2 text-muted-foreground text-sm leading-6">{item.body}</p>
              </article>
            ))}
          </div>
        </section>

        <section
          className="mt-16 border-border border-t pt-10"
          data-testid="ai-avatar-video-credits"
        >
          <h2 className="font-serif text-3xl md:text-4xl">{copy.creditsTitle}</h2>
          <p className="mt-4 max-w-3xl text-muted-foreground leading-7">{copy.creditsBody}</p>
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
          data-testid="ai-avatar-video-related"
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
