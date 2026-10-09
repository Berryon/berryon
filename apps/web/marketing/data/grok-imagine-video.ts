export const grokImagineVideoRoute = "/grok-imagine-video";

/** Official announcement still. xAI’s MP4 URLs returned 403 here, so they are not embedded. */
export const grokImagineVideoPoster = {
  src: "https://data.x.ai/releases/imagine/video-1-5/odyssey-trailer-poster.jpg",
  width: 1280,
  height: 720,
} as const;

export const grokImagineVideoAnnouncement = "https://x.ai/news/grok-imagine-video-1-5";

export const grokImagineVideoSources = [
  {
    href: "https://docs.x.ai/developers/model-capabilities/video/overview",
    title: "xAI · Video overview",
  },
  {
    href: "https://docs.x.ai/developers/model-capabilities/video/generation",
    title: "xAI · Video generation",
  },
  {
    href: grokImagineVideoAnnouncement,
    title: "xAI · Grok Imagine Video 1.5 announcement",
  },
  {
    href: "https://docs.x.ai/developers/models/grok-imagine-video-1.5-lite",
    title: "xAI · grok-imagine-video-1.5-lite",
  },
] as const;

export const grokImagineVideoModelIds = [
  "grok-imagine-video-1.5",
  "grok-imagine-video-1.5-lite",
  "grok-imagine-video",
] as const;
