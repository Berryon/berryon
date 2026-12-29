import type { StudioLocalizedText } from "@/components/studio/studio-models";

export interface SampleProject {
  key: "serum" | "coffee" | "orbit" | "campaign";
  editor: "canvas" | "flow";
  title: StudioLocalizedText;
  cover: string;
}

export const SAMPLE_PROJECTS: readonly SampleProject[] = [
  {
    key: "serum",
    editor: "canvas",
    title: { en: "Skincare poster", "zh-CN": "护肤海报" },
    cover: "/examples/media/serum.webp",
  },
  {
    key: "orbit",
    editor: "flow",
    title: { en: "Space short", "zh-CN": "太空短片" },
    cover: "/examples/media/orbit.webp",
  },
  {
    key: "coffee",
    editor: "canvas",
    title: { en: "Coffee poster", "zh-CN": "咖啡海报" },
    cover: "/examples/media/coffee.webp",
  },
  {
    key: "campaign",
    editor: "flow",
    title: { en: "Product film", "zh-CN": "产品短片" },
    cover: "/examples/media/serum.webp",
  },
];

export function sampleProjectHref(key: SampleProject["key"]): string {
  return `/examples/?${new URLSearchParams({ open: key })}`;
}
