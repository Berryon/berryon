import type { MetaFunction } from "react-router";
import { CdnImage } from "@/components/common/cdn-image";
import { PublicFooter } from "@/components/layout/public-footer";
import { PublicHeader } from "@/components/layout/public-header";
import { createPublicPageMeta } from "@/lib/public-page-meta";
import { MarketingVideoGenerator } from "../../../marketing/components/marketing/MarketingVideoGenerator";
import {
  type SantaCaughtOnCameraExampleId,
  santaCaughtOnCameraAssets,
  santaCaughtOnCameraExamples,
  santaCaughtOnCameraOg,
} from "../../../marketing/data/santa-caught-on-camera-assets";
import { santaCaughtOnCameraPresets } from "../../../marketing/data/santa-caught-on-camera-prompts";
import { marketingAssetUrl } from "../../../marketing/lib/marketing-assets";
import { createFaqJsonLd } from "../../../marketing/lib/page-meta";
import { SITE_BASE_URL } from "../../../marketing/lib/routes";

export const handle = { indexable: true };

const route = "/santa-caught-on-camera";
const canonical = `${SITE_BASE_URL}${route}`;

const trendPrompt = santaCaughtOnCameraPresets[0].prompt;
const presets = santaCaughtOnCameraPresets;

const copy = {
  title: "Santa Caught on Camera AI: Put Santa in Your Own Home Video | Berryon",
  description:
    "Upload a photo of your living room, tree, or front door and get a silent 5-second clip that looks like your home camera caught Santa delivering gifts.",
  h1: "Santa Caught on Camera AI Video",
  eyebrow: "Christmas clip · Santa on your camera",
  lede: "Take one photo of the room where the gifts go, or of your front door, and the page turns it into footage that looks like your own security or doorbell camera caught Santa in the act. Your room, your tree and your furniture stay where they are; Santa is the only thing that moves through the frame. Show it to the kids on Christmas morning or post it as is.",
  facts: "1 room photo · Seedance 2.0 · 5s · 9:16 · 720p · silent mp4",
  primaryCta: "Upload your room",
  secondaryCta: "See the examples",
  heroAlt: "Night security-camera still of Santa kneeling by a Christmas tree in a living room",
  heroCaption:
    "A still from the living-room example: the room came from one uploaded photo, and Santa was added by the render. Silent, 9:16, five seconds.",
  previewAlt: "Santa caught on a living-room security camera",
  upload: {
    title: "Your room or front door",
    body: "One photo of the room with the tree, the fireplace, or your front door, taken from where a camera would sit: high in a corner, or at the door. Leave people and pets out of the photo; Santa should be the only one in the clip.",
  },
  generatorNote:
    "Upload the photo, pick the camera that matches it, and generate. The page opens on five seconds, 9:16 and 720p, the same settings as the examples; the credit price updates if you change them.",
  stepsTitle: "How it works",
  steps: [
    {
      title: "Photograph the room from the camera's spot",
      body: "Stand where a security camera or doorbell would be and take one photo: the tree and the floor in front of it, the fireplace, or the door from the outside. Wide and a little high reads most like real camera footage.",
    },
    {
      title: "Pick the camera and generate",
      body: "Choose the living-room camera, the doorbell, or the chimney preset so the motion matches your photo. Seedance 2.0 keeps your room and adds Santa in one silent five-second take.",
    },
    {
      title: "Play it on Christmas morning",
      body: "Download the mp4 and show it on a phone or the TV, or post it. Add a sound effect or music in your editor if you want one; the file itself is silent.",
    },
  ],
  examplesTitle: "Example runs",
  examplesNote:
    "Each clip started from one photo of an empty room or porch and used this page's preset. Silent, 9:16, five seconds.",
  captions: {
    "living-room": "Living-room camera: Santa leaves a gift and shushes the camera",
    doorbell: "Doorbell camera: a gift on the doormat and a wave",
  } satisfies Record<SantaCaughtOnCameraExampleId, string>,
  sourceLabel: "Left: the uploaded photo",
  sourceAlt: {
    "living-room":
      "The uploaded photo: an empty living room with a lit Christmas tree, seen from a high corner",
    doorbell: "The uploaded photo: a front door with a wreath, seen from doorbell height",
  } satisfies Record<SantaCaughtOnCameraExampleId, string>,
  publishingTitle: "Make it look like real footage",
  publishing: [
    {
      title: "Shoot from high in a corner",
      body: "Home cameras sit near the ceiling and look down. A photo taken from eye level reads as a movie shot; one taken from a shelf or the top of a door frame reads as security footage.",
    },
    {
      title: "Use the room as it looks at night",
      body: "Turn the tree lights on and the big lights off before you take the photo. The render keeps your lighting, so a dim room with glowing lights gives the most convincing clip.",
    },
    {
      title: "Keep people and pets out of the photo",
      body: "An empty room leaves space for Santa to walk through. If someone is in the photo, the model may move them or change their face, which breaks the illusion.",
    },
    {
      title: "Regenerate instead of repairing",
      body: "Five seconds is short enough to rerun. If Santa walks through the sofa or the tree changes, generate again rather than editing around it.",
    },
  ],
  faqTitle: "FAQ",
  faqs: [
    [
      "What is the Santa caught on camera video?",
      "A short clip that looks like your own security camera or doorbell recorded Santa delivering presents. Families play it for kids on Christmas morning as proof that Santa came. This page builds it from one photo of your real room.",
    ],
    [
      "Will it keep my actual room?",
      "Yes. Your photo is the reference for the room: walls, furniture, tree and lighting are kept, and the prompt tells the model not to redesign anything. Small details can still shift, so rerun if something important moves.",
    ],
    [
      "Can I put my kids or my family in the clip?",
      "Not on this page. Upload an empty room so Santa is the only person in the frame. For a clip built from photos of people, use the AI avatar video page, which runs the provider's private-likeness review first.",
    ],
    [
      "Why does the downloaded file have no sound?",
      "The render is silent on purpose, so it carries no audio you do not have the rights to. Add sleigh bells, a creak, or music in your editor or social app before you share it.",
    ],
    [
      "What does one run cost?",
      "The generator shows the exact credit price for the selected length, ratio and resolution before you submit. This page opens on 5 seconds, 9:16 and 720p; switch to 480p for a cheaper draft.",
    ],
  ],
  relatedTitle: "Related pages",
  related: [
    ["AI Christmas video generator", "/ai-christmas-video"],
    ["AI Christmas photo", "/ai-christmas-photo"],
    ["Seedance 2.0 model page", "/seedance-2-0"],
    ["AI video generator", "/ai-video-generator"],
  ],
} as const;

export const meta: MetaFunction = (args) =>
  createPublicPageMeta({
    availableLocales: ["en"],
    canonicalPath: route,
    description: copy.description,
    imagePath: santaCaughtOnCameraOg.src,
    title: copy.title,
  })(args);

export default function SantaCaughtOnCameraPage() {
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
  const hero = santaCaughtOnCameraAssets.livingRoom;

  return (
    <div className="min-h-screen text-foreground">
      <PublicHeader locale="en" />
      <main
        id="main-content"
        tabIndex={-1}
        className="mx-auto max-w-352 px-4 pt-6 pb-12 md:px-6 md:pt-8"
        data-testid="santa-caught-on-camera"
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
          data-testid="santa-caught-on-camera-hero"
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
          initialDuration={5}
          initialPrompt={trendPrompt}
          initialResolution="720p"
          locale="en"
          modelIds={["seedance-2.0"]}
          preview={{
            alt: copy.previewAlt,
            poster: santaCaughtOnCameraAssets.livingRoom.poster,
            src: santaCaughtOnCameraAssets.livingRoom.src,
          }}
          promptPresets={presets}
          referenceUpload={{ ...copy.upload, max: 1, required: true }}
          slug="santa-caught-on-camera"
          attributeToSlug
          title={"Santa caught on camera"}
        />
        <p className="mt-3 max-w-3xl text-muted-foreground text-sm leading-6">
          {copy.generatorNote}
        </p>

        <section
          className="mt-16 border-border border-t pt-10"
          data-testid="santa-caught-on-camera-steps"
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
          data-testid="santa-caught-on-camera-examples"
          id="examples"
        >
          <div className="flex flex-col gap-2 md:flex-row md:items-end md:justify-between">
            <h2 className="font-serif text-3xl md:text-4xl">{copy.examplesTitle}</h2>
            <p className="max-w-xl text-muted-foreground text-sm">{copy.examplesNote}</p>
          </div>
          <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:max-w-3xl">
            {santaCaughtOnCameraExamples.map((example) => (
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
                <figcaption className="mt-3 flex items-start gap-3 text-sm leading-6">
                  <CdnImage
                    alt={copy.sourceAlt[example.id]}
                    className="aspect-[9/16] w-14 shrink-0 rounded-lg border border-border object-cover"
                    height={example.sourceHeight}
                    loading="lazy"
                    src={example.source}
                    width={example.sourceWidth}
                  />
                  <span className="min-w-0">
                    <span className="block font-medium">{copy.captions[example.id]}</span>
                    <span className="mt-1 block text-muted-foreground">
                      {copy.sourceLabel} · Seedance 2.0 · 5s · 9:16 · silent
                    </span>
                  </span>
                </figcaption>
              </figure>
            ))}
          </div>
        </section>

        <section
          className="mt-16 border-border border-t pt-10"
          data-testid="santa-caught-on-camera-publishing"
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
          data-testid="santa-caught-on-camera-related"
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
