import type { MetaFunction } from "react-router";
import { createPublicPageMeta } from "@/lib/public-page-meta";
import {
  type AiDanceGeneratorExampleId,
  aiDanceGeneratorAssets,
  aiDanceGeneratorExamples,
  aiDanceGeneratorOg,
} from "../../../marketing/data/ai-dance-generator-assets";
import { SITE_BASE_URL } from "../../../marketing/lib/routes";
import {
  DanceTrendPage,
  type DanceTrendPageConfig,
} from "../../components/public/dance-trend-page";

export const handle = { indexable: true };

const route = "/ai-dance-generator";
const canonical = `${SITE_BASE_URL}${route}`;

const trendPrompt =
  "Vertical 9:16 photoreal clip, one continuous take, medium-full body framing: one or two people perform a short, energetic dance routine on the beat, with natural footwork, arm hits and hair movement, bright studio with a warm floor and soft daylight, camera locked with a slow push-in. Silent clip, no text, no captions, no logos.";

const presets = [
  {
    id: "solo",
    title: "Solo freestyle",
    prompt:
      "Vertical 9:16 photoreal clip, one continuous take, medium-full body framing: a single dancer in everyday clothes performs a confident freestyle routine, stepping, turning and pointing on the beat, natural clothing and hair movement, bright studio with a warm wooden floor, camera locked with a slow push-in. Silent clip, no text, no captions, no logos.",
  },
  {
    id: "duo",
    title: "Duo routine",
    prompt:
      "Vertical 9:16 photoreal clip, one continuous take, medium-full body framing: two friends in everyday clothes stand shoulder to shoulder and perform the same short dance routine in sync, mirroring footwork and arm hits, natural faces and hair movement, bright studio with soft daylight, camera locked with a slow push-in. Silent clip, no text, no captions, no logos.",
  },
] as const;

const privateAvatar = {
  max: 2,
  required: true,
  title: "Upload one or two photos",
  body: "One clear front-facing photo per person or pet.",
  photosModeLabel: "Use your own photos",
  presetsModeLabel: "No photos — AI dancers",
  consentLabel:
    "I have permission to use these photos, and nobody in them is a public figure or celebrity. I understand the provider reviews them before generation.",
  photosNote:
    "Photos are used for the provider's private-likeness review and your clip only. Nothing from this form is added to the examples on this page.",
  reviewingLabel: "Reviewing photos…",
  reviewingNote:
    "Running the provider's private-likeness review. This usually takes a few seconds and can take longer — keep this tab open; the attempt stops after about 90 seconds if the review has not finished.",
  refusedMessage:
    "The provider's private-likeness review refused these photos, so nothing was generated and no credits were charged. Try clearer front-facing photos of someone who gave permission, or switch to the no-photo AI mode.",
  timeoutMessage:
    "The review was still running when this attempt timed out. No credits were charged — keep the same photos and press the button again.",
  providerErrorMessage:
    "The provider's review could not be completed, so nothing was generated and no credits were charged. Try again in a moment.",
} as const;

const copy = {
  title: "AI Dance Generator: Photos or Presets to a 4-Second Clip | Berryon",
  description:
    "Turn one or two photos, or a no-photo preset, into a silent 4-second 9:16 dance clip. Own photos pass the provider's private-likeness review first; the credit price is shown before you submit.",
  h1: "AI Dance Generator",
  eyebrow: "Trend clip · dance",
  lede: "Start from a preset or upload one clear photo per dancer. Own photos go through the provider's private-likeness review before anything renders, then Seedance 2.0 returns one silent four-second vertical clip you can take into TikTok, Reels, or Shorts for the sound.",
  facts: "1–2 photos or presets · provider review · 4s · 9:16 · silent mp4",
  primaryCta: "Generate the clip",
  secondaryCta: "See the examples",
  heroAlt: "Solo dancer still from the AI Dance Generator page",
  heroCaption:
    "A still from an example run: silent, 9:16, four seconds. The sound is added inside the social app.",
  previewAlt: "Solo dancer as the clip output",
  generatorNote:
    "Own-photo runs go through the provider's private-likeness review before generation: usually a few seconds, occasionally up to about 90 — the page holds the request open while it finishes, so keep the tab open. If a photo is refused, nothing is charged; retry with a clearer front-facing photo of someone who gave permission, or use the no-photo AI mode. Every clip comes back silent.",
  stepsTitle: "How to make a dance clip",
  steps: [
    {
      title: "Pick a preset or upload photos",
      body: "The no-photo presets are the fastest start. For your own people, upload one clear front-facing photo each and tick the permission confirmation — the form will not run without it.",
    },
    {
      title: "Review, then render",
      body: "The provider checks own photos for private-likeness approval before generation. Approved photos become references for this run only; a refusal costs nothing.",
    },
    {
      title: "Add the sound, then post",
      body: "The file is silent by design. Choose the track inside TikTok, Reels, or Shorts, trim the entrance so the first move lands on the beat, and publish at 9:16.",
    },
  ],
  examplesTitle: "Example runs",
  examplesNote: "Both clips used this page's presets. Silent, 9:16, four seconds.",
  captions: {
    solo: "Solo run — one dancer, freestyle preset, no photos uploaded.",
    duo: "Duo run — two dancers in sync from the no-photo preset.",
  } satisfies Record<AiDanceGeneratorExampleId, string>,
  publishingTitle: "Before you post",
  publishing: [
    {
      title: "Keep the render silent",
      body: "Adding the sound inside the social app links the clip to the live audio page and keeps it on the same beat as everyone else using that track.",
    },
    {
      title: "Shoot the source photos straight on",
      body: "A front-facing photo with even light and the whole upper body visible gives the provider review and the render the best chance of keeping the person recognizable.",
    },
    {
      title: "One routine per clip",
      body: "Four seconds fits one short loop. Two moves cut together usually read as a glitch, so regenerate instead of stacking takes.",
    },
    {
      title: "Only upload people who agreed",
      body: "No public figures, celebrities, or photos of children. The provider may refuse a photo that fails its likeness review, and repeated attempts can be blocked.",
    },
  ],
  faqTitle: "FAQ",
  faqs: [
    [
      "What does an AI dance generator do?",
      "It renders a short dance clip from a text brief, optionally using your own photos as references. This page opens on Seedance 2.0 at four seconds, 9:16, 480p, silent — the cheapest combination that still reads on a phone screen.",
    ],
    [
      "Do I need two photos?",
      "No. The no-photo presets generate AI dancers from the brief alone. Upload photos only when you want specific people in the clip.",
    ],
    [
      "Can I choose the dance style?",
      "You can rewrite the prompt: freestyle, hip-hop, waacking, a slow groove, or a mirrored pair. The model interprets the direction; it does not reproduce an exact choreography or a named artist's routine.",
    ],
    [
      "Why is the clip silent?",
      "Trend audio is added in the social app so the clip uses the live sound page. Rendering sound here would also raise the price and fight the app's audio mixing.",
    ],
    [
      "What happens if the review refuses a photo?",
      "Nothing is generated and no credits are charged. Retry with a clearer front-facing photo of someone who gave permission, or switch to the no-photo mode.",
    ],
    [
      "How much does one clip cost?",
      "The generator shows the exact credit price for the selected model, length, ratio, and resolution before you submit. Four seconds at 480p is the cheapest option on the form.",
    ],
    [
      "Can I continue the clip in the canvas?",
      "Yes. Send the result to the Berryon canvas to keep it with the rest of a campaign, compare takes side by side, or build a longer edit from several four-second runs.",
    ],
  ],
  relatedTitle: "Related pages",
  related: [
    ["Angry dance filter", "/angry-dance-filter"],
    ["AI video generator", "/ai-video-generator"],
    ["Seedance 2.5", "/seedance-2-5"],
    ["AI avatar video", "/ai-avatar-video"],
  ],
} as const;

const config: DanceTrendPageConfig = {
  canonical,
  copy,
  examples: aiDanceGeneratorExamples,
  generator: {
    presets,
    privateAvatar,
    prompt: trendPrompt,
    title: "AI dance video",
  },
  hero: aiDanceGeneratorAssets.solo,
  slug: "ai-dance-generator",
  testId: "ai-dance-generator",
};

export const meta: MetaFunction = (args) =>
  createPublicPageMeta({
    availableLocales: ["en"],
    canonicalPath: route,
    description: copy.description,
    imagePath: aiDanceGeneratorOg.src,
    title: copy.title,
  })(args);

export default function AiDanceGeneratorPage() {
  return <DanceTrendPage config={config} />;
}
