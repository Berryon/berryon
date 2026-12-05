import type { AIModel } from "@repo/shared";

export const klingLongImageRoute = "/kling-image-4-0-long-image";
export const klingLongImageModelId = "kling-v4-long-image" satisfies AIModel;

/** Kling Image 4.0 user guide, the page with the November 18, 2026 byline. */
export const klingLongImageGuide = "https://kling.ai/quickstart/kling-image-4-user-guide";

export const klingLongImageSources = [
  {
    href: "https://kling.ai/document-api/api/image/4-0/long-image-generation.md",
    id: "api",
  },
  {
    href: "https://kling.ai/document-api/api/usage-guide/kling-image-4-0.md",
    id: "manual",
  },
  { href: klingLongImageGuide, id: "guide" },
  {
    href: "https://kling.ai/blog/kling-image-4-stunningly-realistic-sharp-precise",
    id: "launch",
  },
] as const;

/**
 * Files published on the Kling Image 4.0 user guide.
 * Measured from the downloaded originals: product reference 1254×1254,
 * product-detail long image 1800×24552, ceramic webpage 2880×16380.
 * These are Kling's examples, not Berryon generations.
 */
export const klingLongImageExamples = {
  ceramic: {
    height: 16380,
    prompt: "Create an English-language e-commerce website for a ceramic manufacturer’s brand.",
    src: "https://static-0.klingai-cdn-aws.com/kling-blog/content/doc-import/239774686675201/images/87f728b1eb6f0387aa4ec80e7859ef0f98f1e5f0b2ec57dee1c2f2ea85f6d4d8.png",
    width: 2880,
  },
  pot: {
    height: 24552,
    prompt: "Generate an English e-commerce product page for a pot",
    src: "https://static-74.klingai-cdn-aws.com/kling-blog/content/doc-import/239774686675201/images/26aaeae5c73130e9aa9e19db3cf15551d51508cb562fa5b1f06ced0169a69903.png",
    width: 1800,
  },
  potReference: {
    height: 1254,
    src: "https://static-0.klingai-cdn-aws.com/kling-blog/content/doc-import/239774686675201/images/cd97f5557698fac163fa14df66d096ad58a98c048eea9811e4afed2fcb629d1d.png",
    width: 1254,
  },
} as const;
