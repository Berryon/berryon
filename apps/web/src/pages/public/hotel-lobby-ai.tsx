import type { MetaFunction } from "react-router";
import { CdnImage } from "@/components/common/cdn-image";
import { PublicFooter } from "@/components/layout/public-footer";
import { PublicHeader } from "@/components/layout/public-header";
import { createPublicPageMeta } from "@/lib/public-page-meta";
import { MarketingVideoGenerator } from "../../../marketing/components/marketing/MarketingVideoGenerator";
import {
  type HotelLobbyAiExampleId,
  hotelLobbyAiAssets,
  hotelLobbyAiExamples,
  hotelLobbyAiOg,
} from "../../../marketing/data/hotel-lobby-ai-assets";
import { marketingAssetUrl } from "../../../marketing/lib/marketing-assets";
import { createFaqJsonLd } from "../../../marketing/lib/page-meta";
import { SITE_BASE_URL } from "../../../marketing/lib/routes";

export const handle = { indexable: true };

const route = "/hotel-lobby-ai";
const canonical = `${SITE_BASE_URL}${route}`;

/** Fixed trend prompt: two subjects, one all-orange studio set, one suspended microphone. */
const trendPrompt =
  "Vertical 9:16 photoreal clip, one continuous take, wide full-body framing: two people stand side by side in a large seamless orange studio set, a single vintage microphone hanging from the ceiling by a thin cable between them at chest height, no microphone stand, performing a synchronized rap routine with hand gestures, shoulder bobs and small steps. Low chest-height wide-angle lens, slow dolly-in, flat orange wall and floor filling the frame, no ceiling fixture, no door, no wall corners, no enclosure. Silent clip, no text, no captions, no logos.";

const duoPresets = [
  {
    id: "two-friends",
    title: "Two friends",
    prompt: trendPrompt,
  },
  {
    id: "mixed-duo",
    title: "Mixed duo",
    prompt:
      "Vertical 9:16 photoreal clip, one continuous take, wide full-body framing: two performers cast as a mismatched pair — one in a crisp tailoring look, one in loose streetwear — stand close together in a large all-orange studio set, a single vintage microphone hanging from the ceiling by a thin cable between them, no microphone stand, trading an energetic rap routine with big hand gestures and shoulder bobs. Low chest-height wide-angle lens, slow dolly-in, flat orange wall and floor filling the frame. Silent clip, no text, no captions, no logos.",
  },
  {
    id: "two-pets",
    title: "Two pets",
    prompt:
      "Vertical 9:16 photoreal clip, one continuous take, wide framing: two cats sit close together in a large all-orange studio set, a single vintage microphone hanging from the ceiling by a thin cable between them at whisker height, no stand, both cats bobbing their heads and opening their mouths rhythmically as if rapping to the camera. Low chest-height wide-angle lens, slow dolly-in, flat orange wall and floor filling the frame. Silent clip, no text, no captions, no logos, no people.",
  },
] as const;

const privateAvatar = {
  max: 2,
  required: true,
  title: "Upload two photos",
  body: "One clear front-facing photo per person or pet.",
  photosModeLabel: "Use your own photos",
  presetsModeLabel: "No photos — AI duo",
  consentLabel:
    "I have permission to use both photos, and neither person is a public figure or celebrity. I understand the provider reviews them before generation.",
  photosNote:
    "Photos are used for the provider's private-likeness review and your clip only. Nothing from this form is added to the examples on this page.",
  reviewingLabel: "Reviewing photos…",
  reviewingNote:
    "Running the provider's private-likeness review. This usually takes a few seconds and can take longer — keep this tab open; the attempt stops after about 90 seconds if the review has not finished.",
  refusedMessage:
    "The provider's private-likeness review refused these photos, so nothing was generated and no credits were charged. Try clearer front-facing photos of someone who gave permission, or switch to the no-photo AI duo mode.",
  timeoutMessage:
    "The review was still running when this attempt timed out. No credits were charged — keep the same photos and press the button again.",
  providerErrorMessage:
    "The provider's review could not be completed, so nothing was generated and no credits were charged. Try again in a moment.",
} as const;

const copy = {
  title: "Hotel Lobby AI: Two Photos to a 4-Second Clip | Berryon",
  description:
    "Upload two photos, clear the provider's private-likeness review, and generate a silent 4-second 9:16 hotel-lobby trend clip. Add the trend sound, then post.",
  h1: "Hotel Lobby AI Video Generator",
  eyebrow: "Trend clip · your photos",
  lede: "Upload one clear photo of each person or pet and the page sends the pair through the video provider's private-likeness review before it renders. Once approved, the two subjects stand together on the trend's all-orange studio set with one suspended microphone between them, performing a synchronized rap routine while the camera eases forward. The render is a silent vertical clip — the trend audio gets added in TikTok, Reels, or Shorts before you post.",
  facts: "2 photos · provider review · 4s · 9:16 · silent mp4",
  primaryCta: "Generate from your photos",
  secondaryCta: "See two real examples",
  heroAlt:
    "Two friends performing on an all-orange studio set with one suspended microphone between them",
  heroCaption:
    "A still from an example run: all-orange studio set, one suspended microphone, full-body framing. The examples cast AI-generated fictional people, not user uploads.",
  generatorNote:
    "Own-photo runs go through the provider's private-likeness review before generation: usually a few seconds, occasionally up to about 90 — the page holds the request open while it finishes, so do not close the tab. If a photo is refused, nothing is charged; retry with a clearer front-facing photo of someone who gave permission, or switch to the no-photo AI duo mode. The mp4 always comes back silent and nothing from this form is added to the examples on this page.",
  stepsTitle: "How it works",
  steps: [
    {
      title: "Upload two photos and confirm permission",
      body: "One clear front-facing photo per person or pet. Tick the confirmation that you have their permission and that they are not a public figure or celebrity — the form will not run without it.",
    },
    {
      title: "Wait for the provider review, then the render",
      body: "The video provider reviews both photos for private-likeness approval before generation starts — usually a few seconds, occasionally longer. Approved photos become provider asset references for this run; if either is refused, no credits are charged and you can retry with different photos.",
    },
    {
      title: "Add the trend sound before posting",
      body: "Seedance 2.0 returns one silent four-second 9:16 clip. Take it into TikTok, Reels, or Shorts, pick the trend sound from the in-app library, trim the entrance so both subjects land on the beat, then publish.",
    },
  ],
  variantsTitle: "Three ways to fill the two slots",
  variants: [
    {
      title: "Couple",
      body: "One portrait each, both people aware of the upload. Matching light and camera height keep the pair reading as one scene; each face still has to pass the provider review on its own.",
    },
    {
      title: "Pets",
      body: "Two animal portraits, or one person plus a pet. Crop to the head and shoulders; pets need the owner's permission just like people do.",
    },
    {
      title: "One shared photo",
      body: "A frame that already holds both subjects can fill both slots — crop each one out first. The review judges each photo separately, so one clear face per slot beats an untouched group shot.",
    },
  ],
  examplesTitle: "Two real runs",
  examplesNote:
    "Both clips used this page's prompt and reference stills of AI-generated fictional people. Silent, 9:16, four seconds.",
  captions: {
    couple:
      "Two friends on the orange set — wide full-body framing, slow push-in, both on the beat.",
    pets: "Two pets on the same orange set — one suspended microphone between them, heads bobbing.",
  } satisfies Record<HotelLobbyAiExampleId, string>,
  publishingTitle: "Before you post",
  publishing: [
    {
      title: "Add the sound in the app, not in the file",
      body: "The render is silent on purpose. Picking the trend audio inside TikTok or Reels keeps your clip on the same beat as everyone else's and links it to the live sound page.",
    },
    {
      title: "Stay at 9:16",
      body: "The set is composed full-height and full-body. Cropping to square, or a tight crop that cuts at the waist, loses the microphone line and the flat orange backdrop that makes the format readable.",
    },
    {
      title: "Name the subjects in the caption",
      body: "Short and plain works: who is in the clip, the trend hashtag, and nothing that claims a real hotel or brand.",
    },
    {
      title: "Regenerate instead of repairing",
      body: "Four seconds is short enough to rerun. If a face drifts or the review refuses a photo, retry with a clearer portrait rather than editing around the mistake.",
    },
    {
      title: "Keep permission current",
      body: "The provider review is not a permission check. Only upload photos of people, and pets, whose owner agreed to appear, and take the clip down if someone later changes their mind.",
    },
  ],
  songTitle: "The song, the set, and the audio",
  songIntro:
    'The name is the song. "Hotel Lobby" is the 2022 track the format is named after, and the all-orange set with one suspended microphone comes from a live performance of it — the clip is not set in a hotel lobby. That is why a prompt that literally asks for a hotel lobby hands back a reception desk and marble floors instead of this set.',
  songBody:
    "Berryon does not provide the recording, and the clip generated here has no audio track. Post it silent and attach a sound you are allowed to use inside TikTok, Reels, or Shorts: the in-app sound page for the trend, a licensed track, or your own recording. If you replace the audio, regenerate the performance around that rhythm instead of laying an unrelated beat over the clip.",
  songBullets: [
    {
      title: "Where the sound comes from",
      body: "Attach it in the social app, not in the file. Posting through the trend's sound page is what puts the clip in front of the audience already watching the format.",
    },
    {
      title: "Why the render is silent",
      body: "The page requests a silent render on purpose. One clean silent clip can be paired with the trend sound, your own music, or a voiceover later without editing around a baked-in track.",
    },
    {
      title: "What never goes in the clip",
      body: "No original recording, no lyrics, no celebrity likeness, no copyrighted character. Trend audio is licensed by the platform you post on, not by this page.",
    },
  ],
  faqTitle: "Hotel Lobby AI FAQ",
  faqs: [
    [
      "What is the Hotel Lobby AI trend?",
      "A short-form video bit: two people or pets are placed together on an all-orange studio set with a single suspended microphone, moving to a viral audio track. Viewers usually recognize the format before they read the caption, so the clip only needs to land the rhythm.",
    ],
    [
      "Can I use my own photos?",
      "Yes, with permission. Upload one clear photo per person or pet, then tick the confirmation that you have their permission and that they are not a public figure or celebrity. The provider's private-likeness review decides whether each photo can be used, and it may refuse.",
    ],
    [
      "How long does the photo review take?",
      "Usually a few seconds. The page holds the request open while the provider review runs; if it is still processing after about 90 seconds the server asks you to try again. The review is not instant, so keep the tab open until the status clears.",
    ],
    [
      "What happens if the review refuses my photos?",
      "Nothing is charged. You see a refusal message and can retry with clearer, front-facing photos of someone who gave permission, or switch to the no-photo AI duo mode and generate fictional performers instead.",
    ],
    [
      "What happens to my uploaded photos?",
      "They are used to run the provider's review and the clip you asked for. They are not added to the public examples on this page, and the generated clip is not published here. Use only photos you have the right to share, and retake the clip if someone withdraws permission.",
    ],
    [
      "Why is the clip four seconds long?",
      "It is the shortest run on this form and matches the loop length of the trend audio. A four-second 480p 9:16 run is also the lowest-credit combination, which makes it cheap to rerun when a take is not right.",
    ],
    [
      "What song is the Hotel Lobby AI trend?",
      'It is named after the 2022 track "Hotel Lobby", and the visual format borrows an orange-studio live performance of it. This page does not include the recording: the clip renders silent and the sound is attached inside TikTok, Reels, or Shorts from a source you have the right to use.',
    ],
    [
      "Can I use the original song in the clip?",
      "Not through this page. The original recording is licensed material, so the generator returns a silent mp4 and leaves the audio choice to you. Use the in-app sound page, a licensed track, or your own recording.",
    ],
    [
      "Why does the downloaded file have no sound?",
      "The render is silent on purpose. Trend audio is added in the social app so the clip uses the live sound page and stays inside the trend's reach.",
    ],
    [
      "Can I choose who is in the clip?",
      'Choose "Use your own photos" to cast people or pets whose photos you are allowed to upload — the review decides whether they can be used. Choose the no-photo mode to generate an AI duo from a pairing preset instead.',
    ],
    [
      "Do pets work on the orange set?",
      "Yes. Upload two pet photos, or one person plus a pet, as long as you have the owner's permission. The no-photo mode also has a two-pets preset.",
    ],
    [
      "What does one run cost?",
      "The generator shows the exact credit price for the selected model, length, ratio, and resolution before you submit. This page opens on 4 seconds, 9:16, 480p, which is the cheapest combination on the form. A refused or timed-out review does not charge credits.",
    ],
  ],
  relatedTitle: "Related pages",
  related: [
    ["AI video generator", "/ai-video-generator"],
    ["Seedance 2.5", "/seedance-2-5"],
    ["Seedance 2.0 model page", "/seedance-2-0"],
    ["Kling 4.0 guide", "/kling-4-0"],
    ["Photo to anime", "/photo-to-anime"],
    ["AI film shots", "/ai-film-generator"],
  ],
} as const;

export const meta: MetaFunction = (args) =>
  createPublicPageMeta({
    availableLocales: ["en"],
    canonicalPath: route,
    description: copy.description,
    imagePath: hotelLobbyAiOg.src,
    title: copy.title,
  })(args);

export default function HotelLobbyAiPage() {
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
  const hero = hotelLobbyAiAssets.couple;

  return (
    <div className="min-h-screen text-foreground">
      <PublicHeader locale="en" />
      <main
        id="main-content"
        tabIndex={-1}
        className="mx-auto max-w-352 px-4 pt-6 pb-12 md:px-6 md:pt-8"
        data-testid="hotel-lobby-ai"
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
          data-testid="hotel-lobby-ai-hero"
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
          initialAspectRatio="9:16"
          initialDuration={4}
          initialPrompt={trendPrompt}
          initialResolution="480p"
          locale="en"
          generateAudio={false}
          modelIds={["seedance-2.0"]}
          privateAvatar={privateAvatar}
          preview={{
            alt: "Two friends as the Hotel Lobby AI clip output",
            poster: hotelLobbyAiAssets.couple.poster,
            src: hotelLobbyAiAssets.couple.src,
          }}
          promptPresets={duoPresets}
          slug="hotel-lobby-ai"
          title="Hotel Lobby AI video"
        />
        <p className="mt-3 max-w-3xl text-muted-foreground text-sm leading-6">
          {copy.generatorNote}
        </p>

        <section
          className="mt-16 border-border border-t pt-10"
          data-testid="hotel-lobby-ai-steps"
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
          data-testid="hotel-lobby-ai-variants"
        >
          <h2 className="font-serif text-3xl md:text-4xl">{copy.variantsTitle}</h2>
          <div className="mt-8 grid gap-6 md:grid-cols-3">
            {copy.variants.map((variant) => (
              <article className="rounded-2xl border border-border p-5" key={variant.title}>
                <h3 className="font-serif text-2xl">{variant.title}</h3>
                <p className="mt-2 text-muted-foreground text-sm leading-6">{variant.body}</p>
              </article>
            ))}
          </div>
        </section>

        <section
          className="mt-16 border-border border-t pt-10"
          data-testid="hotel-lobby-ai-examples"
          id="examples"
        >
          <div className="flex flex-col gap-2 md:flex-row md:items-end md:justify-between">
            <h2 className="font-serif text-3xl md:text-4xl">{copy.examplesTitle}</h2>
            <p className="max-w-xl text-muted-foreground text-sm">{copy.examplesNote}</p>
          </div>
          <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:max-w-3xl">
            {hotelLobbyAiExamples.map((example) => (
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
          data-testid="hotel-lobby-ai-publishing"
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

        <section
          className="mt-16 border-border border-t pt-10"
          data-testid="hotel-lobby-ai-song"
          id="song"
        >
          <h2 className="font-serif text-3xl md:text-4xl">{copy.songTitle}</h2>
          <p className="mt-4 max-w-3xl text-muted-foreground leading-7">{copy.songIntro}</p>
          <p className="mt-3 max-w-3xl text-muted-foreground leading-7">{copy.songBody}</p>
          <div className="mt-8 grid gap-6 md:grid-cols-3">
            {copy.songBullets.map((item) => (
              <article key={item.title}>
                <h3 className="font-semibold">{item.title}</h3>
                <p className="mt-2 text-muted-foreground text-sm leading-6">{item.body}</p>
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

        <section className="mt-16 border-border border-t pt-8" data-testid="hotel-lobby-ai-related">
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
