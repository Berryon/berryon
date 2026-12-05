import type { MetaFunction } from "react-router";
import { createPublicPageMeta } from "@/lib/public-page-meta";
import {
  type AngryDanceFilterExampleId,
  angryDanceFilterAssets,
  angryDanceFilterExamples,
  angryDanceFilterOg,
} from "../../../marketing/data/angry-dance-filter-assets";
import { SITE_BASE_URL } from "../../../marketing/lib/routes";
import {
  DanceTrendPage,
  type DanceTrendPageConfig,
} from "../../components/public/dance-trend-page";

export const handle = { indexable: true };

const route = "/angry-dance-filter";
const canonical = `${SITE_BASE_URL}${route}`;

const trendPrompt =
  "Vertical 9:16 photoreal clip, one continuous take, wide full-body framing: two people stand side by side and perform an exaggerated angry dance routine, stomping, pointing and snapping in time, faces intense. Low chest-height wide-angle lens, slow push-in, flat studio backdrop, no cuts. Silent clip, no text, no captions, no logos.";

const presets = [
  {
    id: "pair",
    title: "Two friends",
    prompt:
      "Vertical 9:16 photoreal clip, one continuous take, wide full-body framing: two performers stand side by side and perform an exaggerated angry dance routine, stomping, pointing and snapping in time. Low chest-height wide-angle lens, slow push-in, flat studio backdrop. Silent clip, no text, no captions, no logos.",
  },
  {
    id: "mixed-pair",
    title: "Mixed pair",
    prompt:
      "Vertical 9:16 photoreal clip, one continuous take, wide full-body framing: two mismatched performers — one in crisp tailoring, one in loose streetwear — trade an exaggerated angry dance routine, stomping and snapping in time to camera. Low chest-height wide-angle lens, slow push-in, flat studio backdrop. Silent clip, no text, no captions, no logos.",
  },
] as const;

const privateAvatar = {
  max: 2,
  required: true,
  title: "Upload two photos",
  body: "One clear front-facing photo per person or pet.",
  photosModeLabel: "Use your own photos",
  presetsModeLabel: "No photos — AI pair",
  consentLabel:
    "I have permission to use both photos, and neither person is a public figure or celebrity. I understand the provider reviews them before generation.",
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
  title: "Angry Dance AI Filter: Two Photos to a 4-Second Clip | Berryon",
  description:
    "Upload two photos and generate a silent 4-second 9:16 clip of the pair hitting an angry dance routine. Add the trend sound, then post it.",
  h1: "Angry Dance AI Video Generator",
  eyebrow: "Trend clip · angry dance",
  lede: "Upload one clear photo of each person, confirm permission, and the page sends the pair through the video provider's private-likeness review before it renders. Approved photos become one silent four-second vertical clip of the pair stomping through the angry dance routine, ready for the trend audio.",
  facts: "2 photos · provider review · 4s · 9:16 · silent mp4",
  primaryCta: "Generate the clip",
  secondaryCta: "See the examples",
  heroAlt: "Duo example still from the Angry Dance AI Video Generator page",
  heroCaption:
    "A still from an example run: silent, 9:16, four seconds. The sound is added inside TikTok, Reels, or Shorts.",
  previewAlt: "Duo as the trend clip output",
  generatorNote:
    "Own-photo runs go through the provider's private-likeness review before generation: usually a few seconds, occasionally up to about 90 — the page holds the request open while it finishes, so do not close the tab. If a photo is refused, nothing is charged; retry with a clearer front-facing photo of someone who gave permission, or switch to the no-photo AI mode. The mp4 always comes back silent.",
  stepsTitle: "How it works",
  steps: [
    {
      title: "Upload two photos and confirm permission",
      body: "One clear front-facing photo per person or pet. Tick the confirmation that you have their permission and that they are not a public figure or celebrity — the form will not run without it.",
    },
    {
      title: "Wait for the provider review, then the render",
      body: "The video provider reviews both photos for private-likeness approval before generation starts — usually a few seconds, occasionally longer. Approved photos become provider asset references for this run; if either is refused, no credits are charged.",
    },
    {
      title: "Add the trend sound before posting",
      body: "Seedance 2.0 returns one silent four-second 9:16 clip. Take it into TikTok, Reels, or Shorts, pick the trend sound from the in-app library, trim the entrance so both subjects land on the beat, then publish.",
    },
  ],
  examplesTitle: "Example runs",
  examplesNote: "Each clip below used this page's prompt. Silent, 9:16, four seconds.",
  captions: {
    duo: "Two-person run — the pair stomps through the routine in sync.",
    solo: "One-person run — the same routine with a single subject on camera.",
  } satisfies Record<AngryDanceFilterExampleId, string>,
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
      "What is the Angry Dance trend?",
      "A short-form video format where a subject or pair performs one short loop on screen while a viral audio track plays. This page renders only the silent video; the sound is added inside the social app.",
    ],
    [
      "Can I use my own photos?",
      "Yes, with permission. Upload one clear photo per person or pet, tick the permission confirmation, and the provider's private-likeness review runs before generation. The review may refuse a photo.",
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
    ["AI dance generator", "/ai-dance-generator"],
    ["AI video generator", "/ai-video-generator"],
    ["Seedance 2.5", "/seedance-2-5"],
    ["Seedance 2.0 model page", "/seedance-2-0"],
    ["Photo to anime", "/photo-to-anime"],
  ],
} as const;

const config: DanceTrendPageConfig = {
  canonical,
  copy,
  examples: angryDanceFilterExamples,
  generator: {
    presets,
    privateAvatar,
    prompt: trendPrompt,
    title: "Angry Dance video",
  },
  hero: angryDanceFilterAssets.duo,
  slug: "angry-dance-filter",
  testId: "angry-dance-filter",
};

export const meta: MetaFunction = (args) =>
  createPublicPageMeta({
    availableLocales: ["en"],
    canonicalPath: route,
    description: copy.description,
    imagePath: angryDanceFilterOg.src,
    title: copy.title,
  })(args);

export default function AngryDanceFilterPage() {
  return <DanceTrendPage config={config} />;
}
