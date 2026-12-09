import type { MarketingLocale } from "../lib/i18n";

export type LocalizedText = {
  en: string;
  zhCN: string;
};

export type StoryImage = {
  src: string;
  srcSet?: string;
  sizes?: string;
  width: number;
  height: number;
  alt: LocalizedText;
  caption?: LocalizedText;
};

type StorySectionBase = {
  eyebrow: LocalizedText;
  title: LocalizedText;
  body: LocalizedText;
};

export type StoryGallerySection = StorySectionBase & {
  kind: "gallery";
  images: StoryImage[];
};

export type StoryWorkflowStep = {
  label: LocalizedText;
  image: StoryImage;
};

export type StoryWorkflowSection = StorySectionBase & {
  kind: "workflow";
  steps: StoryWorkflowStep[];
};

export type StoryComparisonSection = StorySectionBase & {
  kind: "comparison";
  before: StoryImage;
  after: StoryImage;
  beforeLabel: LocalizedText;
  afterLabel: LocalizedText;
  ariaLabel: LocalizedText;
};

export type ChangelogStorySection =
  | StoryGallerySection
  | StoryWorkflowSection
  | StoryComparisonSection;

export type ChangelogStory = {
  lead: StoryImage;
  sections: ChangelogStorySection[];
  cta: LocalizedText;
};

export function getLocalizedStoryText(value: LocalizedText, locale: MarketingLocale): string {
  if (locale === "zh-CN") {
    return value.zhCN;
  }

  return value.en;
}

function getResponsiveSourcePaths(srcSet: string | undefined): string[] {
  if (!srcSet) {
    return [];
  }

  return srcSet.split(",").map((candidate) => candidate.trim().split(/\s+/)[0] ?? "");
}

function getImageAssetPaths(image: StoryImage): string[] {
  return [image.src, ...getResponsiveSourcePaths(image.srcSet)].filter(Boolean);
}

function getSectionImages(section: ChangelogStorySection): StoryImage[] {
  switch (section.kind) {
    case "gallery":
      return section.images;
    case "workflow":
      return section.steps.map((step) => step.image);
    case "comparison":
      return [section.before, section.after];
  }
}

export function getStoryImages(story: ChangelogStory): StoryImage[] {
  return [story.lead, ...story.sections.flatMap(getSectionImages)];
}

export function getStoryAssetPaths(story: ChangelogStory): string[] {
  const paths = getStoryImages(story).flatMap(getImageAssetPaths);

  return [...new Set(paths)];
}
