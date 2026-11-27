export const magi2Route = "/magi-2";
export const magi2CanvasModelId = "magi-2" as const;
export const magi2ResearchPost = "https://sand.ai/blog/magi-2/";
export const magi2ApiPage = "https://apimart.ai/model/magi-2";

/** Official Sand.ai showcase files. Linked, not copied onto the Berryon CDN. */
export const magi2OfficialExamples = [
  {
    id: "five-art-styles",
    title: "Through Five Art Styles",
    src: "https://static.magi.world/media/website/01f847c8f459fa2b2831796dade7fa9b72acdfe5f77538044d455973f07c6362.mp4",
    poster:
      "https://static.magi.world/media/website/c6a4cb948d9e2b0431b4ea7be95e17cef1989d160ce61948b977b019832ec951.webp",
  },
  {
    id: "giant-flower-world",
    title: "Into the Giant Flower World",
    src: "https://static.magi.world/media/website/7e823798bc17774a51d5f9ef8ad1cf6b1db750058c7c80a24bde83a46d83debc.mp4",
    poster:
      "https://static.magi.world/media/website/54b33da5a271f0e8984b8f12234a2dd2b37b10deca4b79d932eb38b31c59b53f.webp",
  },
] as const;

export const magi2Sources = [
  { href: magi2ResearchPost, id: "research" },
  { href: "https://sand.ai/blog/magi-2-preview/", id: "preview" },
  { href: magi2ApiPage, id: "api" },
] as const;
