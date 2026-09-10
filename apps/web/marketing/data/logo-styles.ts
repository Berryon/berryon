import type { MarketingPrompt } from "./schemas";

const logoStylePrompts = [
  {
    slug: "logo-style-modular-geometric-wordmark",
    title: "Modular Geometric Wordmark",
    description:
      "A corporate wordmark system built from modular geometry, clear spacing, and a simple abstract mark.",
    thumbnail: "/tool-examples/logo-modular-after.svg",
    prompt:
      "Create a professional modular geometric corporate logo system from the brand brief. Build a distinctive abstract mark using simple repeatable modules, then pair it with a clean custom wordmark. Use flat vector styling, strong spacing, restrained color, and enough contrast for small-size use. Present the result on a plain neutral background, not on a poster, mockup, ad, or product photo.",
  },
  {
    slug: "logo-style-lettermark",
    title: "Lettermark",
    description: "A custom initial or monogram mark where the letters become the identity.",
    thumbnail: "/tool-examples/logo-lettermark-thumb.svg",
    prompt:
      "Create a professional lettermark logo from the brand brief. Use the brand initials or strongest letterforms to build a compact custom monogram. Prioritize legibility, balance, distinctive negative space, and clean vector construction. Include a restrained wordmark lockup when useful. Avoid generic initials, decorative clutter, stock icons, and photorealistic mockups.",
  },
  {
    slug: "logo-style-monoline-constructed-wordmark",
    title: "Monoline Constructed Wordmark",
    description:
      "A typography-led mark where the word is built from deliberate strokes and custom joins.",
    thumbnail: "/tool-examples/logo-monoline-after.svg",
    prompt:
      "Create a professional monoline constructed wordmark from the brand brief. Make the brand name itself the logo by using deliberate stroke rhythm, custom joins, and a memorable letter shape. Keep it simple, scalable, and readable at small sizes. Use a plain neutral background and avoid illustrations, mockups, gradients, and generic font-only output.",
  },
  {
    slug: "logo-style-app-icon",
    title: "App Icon",
    description: "A compact symbol optimized for favicons, app icons, and social avatars.",
    thumbnail: "/tool-examples/logo-app-icon-thumb.svg",
    prompt:
      "Create a compact app icon logo from the brand brief. Design one bold symbol that remains recognizable at favicon and mobile icon sizes. Use simple geometry, high contrast, few details, and an optional short wordmark below the icon. Present the icon flat on a plain background. Do not create a UI screen, splash screen, mascot scene, or 3D app mockup.",
  },
  {
    slug: "logo-style-landmark-typography",
    title: "Landmark Typography",
    description:
      "A place-based wordmark that integrates an architectural or geographic cue into the type.",
    thumbnail: "/tool-examples/logo-landmark-thumb.svg",
    prompt:
      "Create a professional landmark typography logo from the brand brief. Integrate one simplified architectural, geographic, or cultural cue into the wordmark without making it busy. Keep the result vector-like, readable, and suitable for signage, website headers, and merchandise. Avoid copying real city seals, protected landmarks as exact illustrations, or tourist-poster layouts.",
  },
  {
    slug: "logo-style-badge-emblem",
    title: "Badge Emblem",
    description: "A contained badge for studios, communities, events, cafes, and local brands.",
    thumbnail: "/tool-examples/logo-badge-emblem-thumb.svg",
    prompt:
      "Create a professional badge or emblem logo from the brand brief. Use a contained shape, a central symbol, and concise typography that feels intentional rather than decorative. Keep details simple enough for stickers, packaging, and social avatars. Avoid vintage clutter, tiny unreadable text, excessive ornaments, and photographic mockups.",
  },
  {
    slug: "logo-style-storybook-silhouette",
    title: "Storybook Silhouette",
    description:
      "A warm silhouette mark with simple character, strong shape memory, and retro color restraint.",
    thumbnail: "/tool-examples/logo-storybook-after.svg",
    prompt:
      "Create a professional storybook silhouette logo from the brand brief. Use one simple symbolic silhouette with warm restrained color and clear negative space. The mark should feel memorable, original, and usable at small sizes, with an optional readable wordmark. Avoid complex illustration scenes, cute clip-art, realistic characters, and excessive detail.",
  },
] as const;

export function getLogoStylePrompts(): MarketingPrompt[] {
  return logoStylePrompts.map((style) => ({
    slug: style.slug,
    title: style.title,
    description: style.description,
    mediaType: "image",
    category: ["ad-creative"],
    recommendedModel: "gpt-image-2.5-flare",
    compatibleModels: ["gpt-image-2.5-flare", "nano-banana-2"],
    thumbnail: style.thumbnail,
    aspectRatio: "1 / 1",
    featured: false,
    prompt: style.prompt,
    suggestedParams: { aspectRatio: "1:1", outputs: 1 },
  }));
}
