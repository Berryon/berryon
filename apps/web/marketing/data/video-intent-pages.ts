import {
  quoteVideoMicroUsd,
  type VideoAspectRatio,
  type VideoModel,
  type VideoResolution,
} from "@repo/shared";
import { toLegacyCreditUnits } from "../lib/legacy-credit-units";
import { grokImagineVideoProof } from "./grok-imagine-video";
import { seedanceComparisons } from "./seedance-comparison";

export const videoIntentPageLocales = ["en", "zh-CN"] as const;

export type VideoIntentPageId = "generator" | "film" | "trailer";

export type VideoIntentClip = {
  id: string;
  modelId: VideoModel;
  src: string;
  poster?: string;
  prompt: string;
  duration: number;
  aspectRatio: VideoAspectRatio;
  resolution?: VideoResolution;
  /** True only when this published frame actually shows readable berryon.ai. */
  showsBrand: boolean;
};

export type VideoIntentFormDefault = {
  id: string;
  modelId: VideoModel;
  prompt: string;
  duration: number;
  aspectRatio: VideoAspectRatio;
  resolution?: VideoResolution;
};

export type VideoIntentPage = {
  id: VideoIntentPageId;
  route: string;
  slug: string;
  modelIds: readonly VideoModel[];
  clips: readonly VideoIntentClip[];
  /** Opening form settings. Gallery order stays on `clips` when this is set. */
  formDefault?: VideoIntentFormDefault;
};

const starterPrompt =
  "One continuous four-second close shot of coffee pouring into a ceramic cup on a wooden table. Morning side light, a steady stream, quiet room tone. No text, no logos.";

const pottery = seedanceComparisons[1];
const volleyball = seedanceComparisons[0];

const ridgePrompt =
  "Wide landscape shot of a misty alpine ridge at golden hour. A small distant hiker in a red jacket walks along the rocky path toward camera, tiny against vast peaks and low clouds. Slow gentle crane-up revealing more valley below. Natural wind in grass, continuous cinematic take, photoreal travel film, no logos, no text overlays.";

const kitePrompt =
  "A dramatic wide shot of a red paper kite racing above a windswept salt flat at golden hour, graceful camera tracking, crisp shadows, no text, no logos.";

const boatPrompt =
  "One continuous low-angle tracking shot following a small red origami paper boat drifting along a shallow rain-filled cobblestone gutter. The boat turns gently as water flows around stones, reflections of warm shop windows ripple on the water. Believable water physics and paper folds, cinematic dusk lighting. Quiet rain ambience, no speech, no text, no cuts.";

const koiPrompt =
  "An elegant underwater ballet of a silver koi weaving through luminous blue reeds in a quiet pond, smooth lateral camera move, refined cinematic lighting, no text, no logos.";

const scooterPrompt =
  "A cinematic orbiting camera move around a matte black motor scooter parked at a rainy night market. Neon signs blur in the background, wet asphalt reflections, steam from a food stall. The camera slowly arcs from three-quarter rear to three-quarter front while raindrops bead on the chrome mirrors. Photoreal, continuous single take, shallow depth of field, no rider in frame, no text, no logos.";

const courtPrompt =
  "One continuous medium-wide shot inside a brightly lit indoor basketball court. A young athlete in a cobalt practice jersey dribbles a orange basketball, then executes a sharp crossover and drives past a cone. Readable footwork, ball bounce physics, sneakers squeaking lightly on polished wood. Steady handheld follow-cam at chest height, natural gym fluorescent plus high windows, no cuts, no text, no logos, no brand marks on clothing or ball.";

const robotPrompt =
  "A tiny orange field robot gently plants a sunflower seed in a raised garden bed at sunrise, then pats the soil flat with two small metal hands. One continuous close tracking shot from wheel height, realistic soil movement, warm natural light, quiet garden ambience, no text, no logos.";

const terrariumPrompt =
  "A cinematic macro shot of a tiny glass terrarium on a moonlit desk, fireflies drifting through moss while the camera makes a slow gentle orbit, no text, no logos.";

const workshopPrompt =
  "One continuous cinematic shot, slow dolly forward through a sunlit ceramic workshop. A potter turns a small clay bowl on a wheel, hands gently shaping the rim while fine water droplets catch the window light. Natural hand movement, realistic wet clay, shallow depth of field. Soft wheel hum and quiet room ambience. No speech, no text, no cuts.";

const peachPrompt =
  "A continuous smooth orbit around a single ripe peach dropping into a shallow pool of clear water, an elegant splash rises and falls around it, natural droplets and ripples, pale ivory seamless studio background, crisp high-speed commercial photography aesthetic. No text, no people, no cuts.";

const citrusPrompt =
  "Macro commercial product shot: a chilled clear glass of fresh orange juice on a sunlit marble counter. A bright orange half is squeezed just above the rim so juice sprays and droplets hang in slow motion, pulp visible, condensation on the glass. Smooth premium push-in, continuous take, photoreal food photography, no text, no logos, no brand names.";

const ferryPrompt =
  "One continuous medium-wide shot on an open ferry deck crossing a harbor at late afternoon. Wind moves hair and jacket fabric of a passenger leaning on the rail; distant skyline and other boats soft in the haze. An orange life ring mounted on a white bulkhead is stenciled with the readable lowercase text berryon.ai. Camera slowly pans from the life ring across the rail to the water wake, keeping berryon.ai readable early in the move. Photoreal travel film, natural wind and water sound. No other logos and no watermark.";

const skatePrompt =
  "One continuous tracking shot at a concrete skatepark in golden hour. A young skater in a plain charcoal hoodie ollies a low ledge then rolls toward camera, readable footwork and board physics. The underside of a parked skateboard on the coping shows a clear grip-tape stencil with the readable lowercase text berryon.ai. Warm low sun, long shadows, light dust in the air. Camera stays low and follows smoothly, keeping berryon.ai readable when the parked board is in frame. Photoreal. No clothing logos and no watermark.";

const grokPrompt =
  "Close product shot of a white mug on a pale table in soft daylight. The mug is printed with the readable lowercase text berryon.ai. Slow push-in, quiet room tone. No other logos and no watermark.";

const citrusSodaPrompt =
  "A polished commercial for a fictional artisan citrus soda: a chilled amber glass bottle stands on a sunlit marble counter as sparkling droplets form, a bright orange slice arcs into the frame, bubbles rise in slow motion, smooth premium product camera push-in, no text, no logos, no brand names.";

export const aiFilmGenerator: VideoIntentPage = {
  id: "film",
  route: "/ai-film-generator",
  slug: "ai-film-generator",
  modelIds: ["kling-v3-pro", "seedance-2.5", "seedance-v1.5-pro", "happy-horse"],
  clips: [
    {
      id: "ridge",
      modelId: "kling-v3-pro",
      src: "/model-profiles/kling-3-0-ridge-hiker.mp4",
      poster: "/model-profiles/kling-3-0-ridge-hiker-poster.webp",
      prompt: ridgePrompt,
      duration: 6,
      aspectRatio: "16:9",
      showsBrand: false,
    },
    {
      id: "kite",
      modelId: "kling-v3-pro",
      src: "/model-profiles/kling-3-0-pro-kite-new.mp4",
      poster: "/model-profiles/kling-3-0-pro-kite-new-poster.png",
      prompt: kitePrompt,
      duration: 4,
      aspectRatio: "16:9",
      showsBrand: false,
    },
    {
      id: "boat",
      modelId: "kling-v3-pro",
      src: "/model-profiles/kling-3-0-motion.mp4",
      poster: "/model-profiles/kling-3-0-motion-poster.webp",
      prompt: boatPrompt,
      duration: 5,
      aspectRatio: "16:9",
      showsBrand: false,
    },
    {
      id: "koi",
      modelId: "seedance-v1.5-pro",
      src: "/model-profiles/seedance-1-5-pro-koi-new.mp4",
      poster: "/model-profiles/seedance-1-5-pro-koi-new-poster.png",
      prompt: koiPrompt,
      duration: 4,
      aspectRatio: "16:9",
      showsBrand: false,
    },
    {
      id: "ferry",
      modelId: "happy-horse",
      src: "/model-profiles/happy-horse-ferry-deck.mp4",
      poster: "/model-profiles/happy-horse-ferry-deck-poster.webp",
      prompt: ferryPrompt,
      duration: 8,
      aspectRatio: "16:9",
      resolution: "720p",
      showsBrand: true,
    },
  ],
};

export const aiMovieTrailerGenerator: VideoIntentPage = {
  id: "trailer",
  route: "/ai-movie-trailer-generator",
  slug: "ai-movie-trailer-generator",
  modelIds: ["kling-v3-pro", "seedance-2.5", "happy-horse"],
  clips: [
    {
      id: "court",
      modelId: "kling-v3-pro",
      src: "/model-profiles/kling-3-0-court-crossover.mp4",
      poster: "/model-profiles/kling-3-0-court-crossover-poster.webp",
      prompt: courtPrompt,
      duration: 6,
      aspectRatio: "16:9",
      showsBrand: false,
    },
    {
      id: "volleyball",
      modelId: "seedance-2.5",
      src: volleyball.videos[1].src,
      poster: volleyball.videos[1].poster,
      prompt: volleyball.prompt,
      duration: volleyball.duration,
      aspectRatio: volleyball.aspectRatio,
      resolution: volleyball.resolution,
      showsBrand: false,
    },
    {
      id: "scooter",
      modelId: "kling-v3-pro",
      src: "/model-profiles/kling-3-0-scooter-orbit.mp4",
      poster: "/model-profiles/kling-3-0-scooter-orbit-poster.webp",
      prompt: scooterPrompt,
      duration: 7,
      aspectRatio: "16:9",
      showsBrand: false,
    },
    {
      id: "peach",
      modelId: "happy-horse",
      src: "/model-profiles/happy-horse-motion.mp4",
      poster: "/model-profiles/happy-horse-motion-poster.webp",
      prompt: peachPrompt,
      duration: 5,
      aspectRatio: "16:9",
      resolution: "720p",
      showsBrand: false,
    },
    {
      id: "citrus",
      modelId: "kling-v3-pro",
      src: "/model-profiles/kling-3-0-citrus-spray.mp4",
      poster: "/model-profiles/kling-3-0-citrus-spray-poster.webp",
      prompt: citrusPrompt,
      duration: 5,
      aspectRatio: "16:9",
      showsBrand: false,
    },
    {
      id: "skate",
      modelId: "happy-horse",
      src: "/model-profiles/happy-horse-skate-park.mp4",
      poster: "/model-profiles/happy-horse-skate-park-poster.webp",
      prompt: skatePrompt,
      duration: 7,
      aspectRatio: "16:9",
      resolution: "720p",
      showsBrand: true,
    },
  ],
};

export const aiVideoGenerator: VideoIntentPage = {
  id: "generator",
  route: "/ai-video-generator",
  slug: "ai-video-generator",
  modelIds: [
    "seedance-2.5",
    "seedance-2.0",
    "magi-2",
    "kling-v3-pro",
    "veo-3.1-generate-preview",
    "veo-3.1-fast-generate-preview",
    "happy-horse",
    "grok-imagine-video-1.5",
    "minimax-h3",
    "seedance-v1.5-pro",
  ],
  formDefault: {
    id: "starter",
    modelId: "seedance-v1.5-pro",
    prompt: starterPrompt,
    duration: 4,
    aspectRatio: "16:9",
  },
  clips: [
    {
      id: "pottery",
      modelId: "seedance-2.5",
      src: pottery.videos[1].src,
      poster: pottery.videos[1].poster,
      prompt: pottery.prompt,
      duration: pottery.duration,
      aspectRatio: pottery.aspectRatio,
      resolution: pottery.resolution,
      showsBrand: false,
    },
    {
      id: "robot",
      modelId: "happy-horse",
      src: "/model-profiles/happy-horse-robot-new.mp4",
      poster: "/model-profiles/happy-horse-robot-new-poster.png",
      prompt: robotPrompt,
      duration: 4,
      aspectRatio: "16:9",
      resolution: "720p",
      showsBrand: false,
    },
    {
      id: "workshop",
      modelId: "veo-3.1-fast-generate-preview",
      src: "/model-profiles/veo-3-1-motion.mp4",
      poster: "/model-profiles/veo-3-1-motion-poster.webp",
      prompt: workshopPrompt,
      duration: 4,
      aspectRatio: "16:9",
      showsBrand: false,
    },
    {
      id: "citrus-soda",
      modelId: "veo-3.1-generate-preview",
      src: "/model-profiles/veo-3-1-standard-citrus-soda.mp4",
      poster: "/model-profiles/veo-3-1-standard-citrus-soda-poster.png",
      prompt: citrusSodaPrompt,
      duration: 4,
      aspectRatio: "16:9",
      showsBrand: false,
    },
    {
      id: "terrarium",
      modelId: "veo-3.1-fast-generate-preview",
      src: "/model-profiles/veo-3-1-fast-terrarium-new.mp4",
      poster: "/model-profiles/veo-3-1-fast-terrarium-new-poster.png",
      prompt: terrariumPrompt,
      duration: 4,
      aspectRatio: "16:9",
      showsBrand: false,
    },
    {
      id: "grok-mug",
      modelId: "grok-imagine-video-1.5",
      src: grokImagineVideoProof.src,
      prompt: grokPrompt,
      duration: grokImagineVideoProof.duration,
      aspectRatio: grokImagineVideoProof.aspectRatio,
      resolution: "720p",
      showsBrand: true,
    },
  ],
};

export const videoIntentPages = [
  aiVideoGenerator,
  aiFilmGenerator,
  aiMovieTrailerGenerator,
] as const;

export function getVideoIntentPage(id: VideoIntentPageId): VideoIntentPage {
  const page = videoIntentPages.find((item) => item.id === id);
  if (!page) throw new Error(`Unknown video intent page: ${id}`);
  return page;
}

export function videoIntentDefaultClip(page: VideoIntentPage): VideoIntentClip {
  const clip = page.clips[0];
  if (!clip) throw new Error(`Missing clips for ${page.route}`);
  return clip;
}

export function videoIntentSampleQuote(page: VideoIntentPage): number {
  const clip = videoIntentDefaultClip(page);
  return toLegacyCreditUnits(
    quoteVideoMicroUsd({
      modelId: clip.modelId,
      duration: clip.duration,
      resolution: clip.resolution,
    }).microUsd,
  );
}

export function videoIntentOpeningQuote(page: VideoIntentPage): number {
  const opening = page.formDefault;
  if (!opening) return videoIntentSampleQuote(page);
  return toLegacyCreditUnits(
    quoteVideoMicroUsd({
      modelId: opening.modelId,
      duration: opening.duration,
      resolution: opening.resolution,
    }).microUsd,
  );
}

export function videoIntentOgPath(page: VideoIntentPage): string {
  const clip = videoIntentDefaultClip(page);
  return clip.poster ?? clip.src;
}
