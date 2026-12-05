import type { MetaFunction } from "react-router";
import { CdnImage } from "@/components/common/cdn-image";
import { PublicFooter } from "@/components/layout/public-footer";
import { PublicHeader } from "@/components/layout/public-header";
import { Button } from "@/components/ui/button";
import { createPublicPageMeta } from "@/lib/public-page-meta";
import {
  aiAvatarVideoAssets,
  aiAvatarVideoOg,
} from "../../../marketing/data/ai-avatar-video-assets";
import { marketingAssetUrl } from "../../../marketing/lib/marketing-assets";
import { createFaqJsonLd } from "../../../marketing/lib/page-meta";
import { SITE_BASE_URL } from "../../../marketing/lib/routes";

export const handle = { indexable: true };

const route = "/liminal-ai-alternative";
const canonical = `${SITE_BASE_URL}${route}`;

const comparison = [
  {
    label: "What it is",
    liminal:
      "An agent that turns one sentence or a website link into a full UGC, influencer or product video.",
    berryon:
      "A canvas-first AI studio: generate stills and clips, then edit them together with images, text and audio.",
  },
  {
    label: "Avatar video",
    liminal: "Digital twins and AI avatars with voice cloning, minute-based avatar rendering.",
    berryon:
      "One clear photo to a silent 4-second talking-head clip; add your own voiceover or music in the canvas.",
  },
  {
    label: "Control",
    liminal: "Agent decides script, scenes and avatar; you approve or regenerate.",
    berryon: "You pick the model, prompt, references, aspect ratio and duration for each piece.",
  },
  {
    label: "Pricing model",
    liminal:
      "Monthly subscription: Creator $24/mo, Pro $82/mo, Studio $249/mo, Agency $749/mo; Enterprise custom. Avatar minutes estimated at 160 credits/min at normal quality.",
    berryon:
      "Credit packs with no subscription required; every generation quotes its exact credit cost before you run it.",
  },
  {
    label: "Voice",
    liminal: "Built-in speech generator and voice cloning as part of the agent pipeline.",
    berryon:
      "Voiceover generation with Kokoro, ElevenLabs v4 or MiniMax Speech 2.8; voice cloning is not offered.",
  },
  {
    label: "Best for",
    liminal: "Brands that want a hands-off UGC/influencer ad pipeline at volume.",
    berryon:
      "Creators and small teams who want to art-direct each trend clip, model test or campaign frame.",
  },
] as const;

const faqs = [
  [
    "Is Berryon a drop-in replacement for Liminal AI?",
    "Not exactly. Liminal is an agent that produces a complete UGC or influencer video from a sentence or a link. Berryon is a canvas where you generate each asset and keep control of the edit. If you want a hands-off pipeline, Liminal is the closer fit; if you want to direct the look and reuse the pieces, Berryon is.",
  ],
  [
    "How does pricing compare?",
    "Liminal sells monthly subscriptions from $24 to $749 per month depending on plan and credits. Berryon sells credit packs with no subscription, and the generator shows the exact credit cost before every run. For occasional trend clips, pay-as-you-go is usually cheaper; for high-volume daily output, compare against the Liminal plan that matches your minutes.",
  ],
  [
    "Can Berryon make talking avatar videos like Liminal?",
    "Yes, at short-form length. Upload one clear, front-facing photo with permission and Berryon generates a silent 4-second 9:16 talking-head clip; add a voiceover or music in the canvas. Photos go through a private-likeness review, and public figures or celebrities are not allowed.",
  ],
  [
    "Does Berryon clone voices?",
    "No. Berryon offers text-to-speech with curated voices from Kokoro, ElevenLabs v4 and MiniMax Speech 2.8, but it does not clone a specific person's voice. Liminal includes voice cloning in its pipeline.",
  ],
  [
    "Which should I choose for ecommerce ads?",
    "If you need dozens of UGC-style ads per week and want the agent to write, cast and edit them, start with Liminal. If you need product stills, campaign frames, GIFs and a few trend clips that you art-direct yourself, start with Berryon.",
  ],
  [
    "Can I try Berryon without a subscription?",
    "Yes. New accounts include credits, and every paid run shows its exact cost first. There is no monthly commitment to use the canvas or the public trend pages.",
  ],
] as const;

const related = [
  ["AI avatar video", "/ai-avatar-video"],
  ["AI love story video", "/ai-love-story-video"],
  ["GPT Image 2.6", "/gpt-image-2-6"],
  ["Best AI image models for fashion", "/ai-image-models-for-fashion"],
] as const;

export const meta: MetaFunction = (args) =>
  createPublicPageMeta({
    availableLocales: ["en"],
    canonicalPath: route,
    description:
      "Liminal AI alternative for avatar and UGC video: compare Liminal's agentic pipeline with Berryon's canvas, pricing, avatar clips, voice, and ideal fit.",
    imagePath: aiAvatarVideoOg.src,
    title: "Liminal AI Alternative (2026): Liminal AI vs Berryon | Berryon",
  })(args);

export default function LiminalAiAlternativePage() {
  const articleJsonLd = {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: "Liminal AI alternative: Liminal AI vs Berryon for avatar and UGC video",
    description:
      "A practical comparison of Liminal AI and Berryon for avatar video, UGC ads, pricing and control.",
    image: [marketingAssetUrl(aiAvatarVideoAssets.presenter.poster)],
    dateModified: "2026-11-06",
    author: { "@type": "Organization", name: "Berryon" },
    publisher: { "@type": "Organization", name: "Berryon" },
    mainEntityOfPage: canonical,
  };
  const faqJsonLd = createFaqJsonLd(faqs.map(([question, answer]) => ({ question, answer })));

  return (
    <div className="min-h-screen text-foreground">
      <PublicHeader locale="en" />
      <main id="main-content" tabIndex={-1} data-testid="liminal-ai-alternative">
        <script
          // biome-ignore lint/security/noDangerouslySetInnerHtml: static structured page data
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(articleJsonLd).replaceAll("<", "\\u003c"),
          }}
          type="application/ld+json"
        />
        <script
          // biome-ignore lint/security/noDangerouslySetInnerHtml: static structured page data
          dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd).replaceAll("<", "\\u003c") }}
          type="application/ld+json"
        />

        <section className="mx-auto max-w-5xl px-4 pt-10 md:px-6 md:pt-14">
          <p className="text-sm text-muted-foreground">
            Comparison · Avatar & UGC video · Updated November 2026
          </p>
          <h1 className="mt-3 text-balance font-serif text-4xl leading-tight md:text-6xl">
            Liminal AI alternative: Liminal AI vs Berryon
          </h1>
          <p className="mt-4 max-w-3xl text-pretty text-lg leading-8 text-muted-foreground">
            Liminal AI is an agent that turns one sentence or a website link into a finished UGC,
            influencer or product video, with digital-twin avatars and voice cloning. Berryon is a
            canvas-first studio: you generate the pieces and direct the edit. This page compares the
            two honestly, so you can pick by how much control you want and how you prefer to pay.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Button asChild>
              <a href="/ai-avatar-video">Try Berryon avatar video</a>
            </Button>
            <Button asChild variant="secondary">
              <a href="#comparison">See the comparison</a>
            </Button>
          </div>
          <div className="mt-10 overflow-hidden rounded-2xl border border-border">
            <CdnImage
              alt="Presenter talking to camera, generated from one uploaded photo"
              className="w-full object-cover"
              fetchPriority="high"
              height={aiAvatarVideoAssets.presenter.height}
              src={marketingAssetUrl(aiAvatarVideoAssets.presenter.poster)}
              width={aiAvatarVideoAssets.presenter.width}
            />
            <p className="px-4 py-3 text-xs text-muted-foreground">
              Berryon example: one uploaded photo, one 4-second 9:16 talking-head clip, silent by
              default so you add your own sound.
            </p>
          </div>
        </section>

        <section className="mx-auto max-w-5xl px-4 py-14 md:px-6" data-testid="liminal-what">
          <h2 className="font-serif text-3xl md:text-4xl">What Liminal AI does</h2>
          <p className="mt-3 max-w-3xl leading-7 text-muted-foreground">
            Liminal positions itself as a no-prompt video agent. You give it a sentence or paste a
            website or social link, and it builds a brand profile, writes a script, casts an AI
            avatar or digital twin, renders voice, and returns a vertical video for TikTok, Reels or
            ads. Plans include monthly credits, and avatar rendering is measured in minutes.
          </p>
          <p className="mt-3 max-w-3xl leading-7 text-muted-foreground">
            It is a strong fit when the bottleneck is production volume: a large batch of UGC-style
            ads with consistent presenters and voices, produced with very little manual direction.
          </p>
        </section>

        <section
          className="mx-auto max-w-6xl px-4 py-14 md:px-6"
          data-testid="comparison"
          id="comparison"
        >
          <h2 className="font-serif text-3xl md:text-4xl">Liminal AI vs Berryon</h2>
          <div className="mt-6 overflow-x-auto">
            <table className="w-full min-w-[46rem] text-left text-sm">
              <caption className="sr-only">Liminal AI and Berryon comparison</caption>
              <thead>
                <tr className="border-border border-b text-muted-foreground">
                  <th className="py-3 pr-5 font-medium" scope="col">
                    Dimension
                  </th>
                  <th className="py-3 pr-5 font-medium" scope="col">
                    Liminal AI
                  </th>
                  <th className="py-3 pr-5 font-medium" scope="col">
                    Berryon
                  </th>
                </tr>
              </thead>
              <tbody>
                {comparison.map((row) => (
                  <tr className="border-border border-b" key={row.label}>
                    <td className="py-3 pr-5 font-medium">{row.label}</td>
                    <td className="py-3 pr-5 text-muted-foreground">{row.liminal}</td>
                    <td className="py-3 pr-5 text-muted-foreground">{row.berryon}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-4 max-w-3xl text-muted-foreground text-xs">
            Liminal pricing and feature details were taken from its public pricing page in November
            2026 and can change; check liminal.plus for current terms.
          </p>
        </section>

        <section className="mx-auto max-w-5xl px-4 py-14 md:px-6" data-testid="choose">
          <h2 className="font-serif text-3xl md:text-4xl">Which one fits your work</h2>
          <div className="mt-8 grid gap-6 md:grid-cols-2">
            <article className="rounded-2xl border border-border p-5">
              <h3 className="font-semibold">Choose Liminal AI if…</h3>
              <ul className="mt-3 space-y-2 text-muted-foreground text-sm leading-6">
                <li>You want a complete UGC or influencer ad from a sentence or link.</li>
                <li>Digital twins and cloned voices are a hard requirement.</li>
                <li>You would rather subscribe to monthly credits than pay per asset.</li>
                <li>Volume matters more than art-directing every frame.</li>
              </ul>
            </article>
            <article className="rounded-2xl border border-border p-5">
              <h3 className="font-semibold">Choose Berryon if…</h3>
              <ul className="mt-3 space-y-2 text-muted-foreground text-sm leading-6">
                <li>You want to choose the image or video model for each shot.</li>
                <li>You need trend clips, product stills, GIFs and edits in one canvas.</li>
                <li>You prefer pay-as-you-go credits over a monthly plan.</li>
                <li>You want a short avatar clip from one photo and will add your own sound.</li>
              </ul>
            </article>
          </div>
        </section>

        <section className="mx-auto max-w-5xl px-4 py-14 md:px-6" data-testid="how-to-switch">
          <h2 className="font-serif text-3xl md:text-4xl">How to make avatar video with Berryon</h2>
          <ol className="mt-6 space-y-4">
            {[
              "Upload one clear, front-facing photo of a person who gave permission.",
              "Describe the scene and the line they deliver; the provider's private-likeness review runs before generation.",
              "Generate a silent 4-second 9:16 clip, then add voiceover or music in the canvas.",
            ].map((step, index) => (
              <li className="flex gap-3 leading-7 text-muted-foreground" key={step}>
                <span className="flex size-6 shrink-0 items-center justify-center rounded-full border border-border text-xs font-medium text-foreground">
                  {index + 1}
                </span>
                {step}
              </li>
            ))}
          </ol>
          <div className="mt-6 flex flex-wrap gap-3">
            <Button asChild>
              <a href="/ai-avatar-video">Open the avatar tool</a>
            </Button>
            <Button asChild variant="secondary">
              <a href="/ai-love-story-video">See the two-photo love story flow</a>
            </Button>
          </div>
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
