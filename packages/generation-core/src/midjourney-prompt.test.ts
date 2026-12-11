import { describe, expect, it } from "vitest";
import {
  compileMidjourneyPromptParts,
  midjourneyVersionFromModel,
  normalizeApimartMidjourneyPrompt,
} from "./midjourney-prompt";

describe("midjourneyVersionFromModel", () => {
  it("maps supported Midjourney models to APIMart version strings", () => {
    expect(midjourneyVersionFromModel("midjourney-v7")).toBe("7");
    expect(midjourneyVersionFromModel("midjourney-v8.1")).toBe("8.1");
    expect(midjourneyVersionFromModel("midjourney-v8.2")).toBe("8.2");
    expect(midjourneyVersionFromModel(undefined)).toBe("8.2");
  });
});

describe("normalizeApimartMidjourneyPrompt", () => {
  it("strips Discord /imagine command prefixes while preserving prose and valid flags", () => {
    expect(
      normalizeApimartMidjourneyPrompt({
        prompt:
          "/imagine prompt: Editorial café portrait with naïve grain (35mm) --no blurry, text",
        version: "8.2",
      }),
    ).toEqual({
      prompt: "Editorial café portrait with naïve grain (35mm) --no blurry, text",
      rawFromPrompt: false,
    });

    expect(
      normalizeApimartMidjourneyPrompt({
        prompt: "  /IMAGINE: Minimalist ceramic vase on stone",
        version: "8.2",
      }),
    ).toEqual({
      prompt: "Minimalist ceramic vase on stone",
      rawFromPrompt: false,
    });
  });

  it("reconciles conflicting version, niji, aspect ratio, iw, hd, and raw flags from production failures", () => {
    // Conflicting version/ar/iw flags, non-URL --oref, and orphan --ow on v8.2
    expect(
      normalizeApimartMidjourneyPrompt({
        prompt:
          "赛博朋克雨夜街头海报 --ar 3:4 --iw 0.8 --oref character_ref --ow 150 --s 250 --no watermark, text --v 7",
        version: "8.2",
        hasReferenceImages: true,
      }),
    ).toEqual({
      prompt: "赛博朋克雨夜街头海报 --s 250 --no watermark, text",
      rawFromPrompt: false,
    });

    // --niji 6 + --style raw + conflicting --ar 2:3 alongside structured v8.2 fields
    expect(
      normalizeApimartMidjourneyPrompt({
        prompt: "Anime rooftop sunset --niji 6 --style raw --s 50 --ar 2:3 --no text, signature",
        version: "8.2",
      }),
    ).toEqual({
      prompt: "Anime rooftop sunset --s 50 --no text, signature",
      rawFromPrompt: true,
    });
  });

  it("repairs malformed --::weight syntax into valid Midjourney multi-prompt weights", () => {
    // Malformed --::weight syntax across multiple lines
    expect(
      normalizeApimartMidjourneyPrompt({
        prompt:
          "neon glass atrium --::2\nmorning mist --::3 warm sunlight --::1.5 soft shadows --::1",
        version: "8.2",
      }),
    ).toEqual({
      prompt: "neon glass atrium::2\nmorning mist::3 warm sunlight::1.5 soft shadows::1",
      rawFromPrompt: false,
    });

    expect(
      normalizeApimartMidjourneyPrompt({
        prompt: "--::2 floating lantern --::-0.5",
        version: "8.2",
      }),
    ).toEqual({
      prompt: "floating lantern::-0.5",
      rawFromPrompt: false,
    });
  });

  it("normalizes smart-dash flags and missing-space numeric flags without altering prose dashes", () => {
    expect(
      normalizeApimartMidjourneyPrompt({
        prompt: "2020–2025 archive — quiet coastal light —ar16:9 –v7 —style raw —s250 --c20.",
        version: "8.2",
      }),
    ).toEqual({
      prompt: "2020–2025 archive — quiet coastal light --s 250 --c 20",
      rawFromPrompt: true,
    });
  });

  it("sanitizes stray double hyphens, unknown flags, and legacy/incompatible parameters", () => {
    expect(
      normalizeApimartMidjourneyPrompt({
        prompt:
          "Studio watch -- dramatic shadow --1024 --lighting crisp --cref https://img.example.com/a.png --cw 80 --q 2 --fast --hd --style cute --r 4 --seed 42,",
        version: "8.2",
      }),
    ).toEqual({
      prompt: "Studio watch — dramatic shadow lighting crisp --seed 42",
      rawFromPrompt: false,
    });
  });

  it("keeps prose after mid-sentence flags instead of swallowing it as parameters", () => {
    expect(
      normalizeApimartMidjourneyPrompt({
        prompt: "A minimalist watch --ar 16:9 on a marble table --s 300 with morning light",
        version: "8.2",
      }),
    ).toEqual({
      prompt: "A minimalist watch on a marble table with morning light --s 300",
      rawFromPrompt: false,
    });
  });

  it("keeps valid --oref/--ow only on v7 and strips them on v8.x", () => {
    const input =
      "Editorial fashion shot --oref https://img.berryon.ai/ref.webp --ow 150 --sref https://img.berryon.ai/style.webp --sw 200 --sv 4";
    expect(normalizeApimartMidjourneyPrompt({ prompt: input, version: "7" })).toEqual({
      prompt:
        "Editorial fashion shot --sref https://img.berryon.ai/style.webp --sw 200 --sv 4 --oref https://img.berryon.ai/ref.webp --ow 150",
      rawFromPrompt: false,
    });
    expect(normalizeApimartMidjourneyPrompt({ prompt: input, version: "8.2" })).toEqual({
      prompt: "Editorial fashion shot --sref https://img.berryon.ai/style.webp --sw 200 --sv 4",
      rawFromPrompt: false,
    });
  });

  it("reconciles inline --no with structured negativePrompt and drops empty --no", () => {
    expect(
      normalizeApimartMidjourneyPrompt({
        prompt: "Glass perfume bottle --no text, watermark --no blurry",
        negativePrompt: "--no watermark, distorted hands\nlow quality",
        version: "8.2",
      }),
    ).toEqual({
      prompt: "Glass perfume bottle",
      negativePrompt: "watermark, distorted hands, low quality, text, watermark, blurry",
      rawFromPrompt: false,
    });

    expect(
      normalizeApimartMidjourneyPrompt({
        prompt: "Glass perfume bottle --no --ar 16:9",
        version: "8.2",
      }),
    ).toEqual({
      prompt: "Glass perfume bottle",
      rawFromPrompt: false,
    });
  });

  it("respects structured stylize, clamps numeric bounds, handles weighted --p codes, and drops bare --p", () => {
    expect(
      normalizeApimartMidjourneyPrompt({
        prompt: "Botanical wallpaper --s 5000 --c 200 --w 4000 --p abc1234 --tile",
        version: "8.2",
        stylize: 400,
        hasReferenceImages: true,
      }),
    ).toEqual({
      prompt: "Botanical wallpaper --c 100 --w 3000 --p abc1234",
      rawFromPrompt: false,
    });

    expect(
      normalizeApimartMidjourneyPrompt({
        prompt: "Botanical wallpaper --tile --p",
        version: "8.2",
        hasReferenceImages: false,
      }),
    ).toEqual({
      prompt: "Botanical wallpaper --tile",
      rawFromPrompt: false,
    });

    expect(
      normalizeApimartMidjourneyPrompt({
        prompt: "Cinematic courtyard --p 1ncd8ze::1 26kqxbj::1 --s 300 --raw",
        version: "8.2",
        hasReferenceImages: true,
      }),
    ).toEqual({
      prompt: "Cinematic courtyard --s 300 --p 1ncd8ze::1 26kqxbj::1",
      rawFromPrompt: true,
    });

    expect(
      normalizeApimartMidjourneyPrompt({
        prompt: "Cinematic courtyard --p abcdefg::2 1ncd8ze::0.5 --p abcdefg 26kqxbj",
        version: "8.2",
      }),
    ).toEqual({
      prompt: "Cinematic courtyard --p abcdefg::2 1ncd8ze::0.5 abcdefg 26kqxbj",
      rawFromPrompt: false,
    });
  });

  it("keeps weighted --p codes after appended moodboard guidance without leaking into prose", () => {
    const compiled = compileMidjourneyPromptParts(
      [
        "Gothic courtyard at midnight, 35mm Kodak Vision3 500T --p 1ncd8ze::1 26kqxbj::1 --s 300 --raw",
        "Selected moodboard: Dark Film\nUse the selected moodboard reference image(s) as the primary visual style reference.",
      ],
      "8.2",
    );
    expect(compiled).toBe(
      [
        "Gothic courtyard at midnight, 35mm Kodak Vision3 500T",
        "Selected moodboard: Dark Film\nUse the selected moodboard reference image(s) as the primary visual style reference. --s 300 --p 1ncd8ze::1 26kqxbj::1 --raw",
      ].join("\n\n"),
    );

    const normalized = normalizeApimartMidjourneyPrompt({
      prompt: compiled,
      version: "8.2",
      hasReferenceImages: true,
    });
    expect(normalized).toEqual({
      prompt: [
        "Gothic courtyard at midnight, 35mm Kodak Vision3 500T",
        "Selected moodboard: Dark Film\nUse the selected moodboard reference image(s) as the primary visual style reference. --s 300 --p 1ncd8ze::1 26kqxbj::1",
      ].join("\n\n"),
      rawFromPrompt: true,
    });
  });

  it("rejects prompts that have no description left after parameter extraction", () => {
    expect(() =>
      normalizeApimartMidjourneyPrompt({ prompt: "--style raw", version: "8.2" }),
    ).toThrow("Midjourney prompt must include a description besides Raw parameters");

    expect(() =>
      normalizeApimartMidjourneyPrompt({
        prompt: "/imagine prompt: --ar 16:9 --v 7",
        version: "8.2",
      }),
    ).toThrow("Midjourney prompt must include a description besides parameters");
  });
});

describe("compileMidjourneyPromptParts", () => {
  it("moves parameters from prompt, brand kit, and moodboard after all prose and stays idempotent", () => {
    const compiled = compileMidjourneyPromptParts(
      [
        "/imagine prompt: Cinematic portrait --style raw --seed 42 --ar 2:3 --no text logos",
        "Brand prompt prefix --v 7",
        "Moodboard visual direction: Soft light --s 250",
        'Add only these exact lines of lettering, in order: ["BERRYON"]',
      ],
      "8.2",
    );

    expect(compiled).toBe(
      [
        "Cinematic portrait",
        "Brand prompt prefix",
        "Moodboard visual direction: Soft light",
        'Add only these exact lines of lettering, in order: ["BERRYON"] --s 250 --seed 42 --raw --no text logos',
      ].join("\n\n"),
    );

    const normalized = normalizeApimartMidjourneyPrompt({
      prompt: compiled,
      version: "8.2",
    });
    expect(normalized).toEqual({
      prompt: [
        "Cinematic portrait",
        "Brand prompt prefix",
        "Moodboard visual direction: Soft light",
        'Add only these exact lines of lettering, in order: ["BERRYON"] --s 250 --seed 42 --no text logos',
      ].join("\n\n"),
      rawFromPrompt: true,
    });
    // Running normalization a second time produces the exact same prompt.
    expect(normalizeApimartMidjourneyPrompt({ prompt: normalized.prompt, version: "8.2" })).toEqual(
      {
        prompt: normalized.prompt,
        rawFromPrompt: false,
      },
    );
  });
});

describe("Midjourney corpus and output invariants", () => {
  const DISALLOWED_OUTPUT_FLAGS = new Set([
    "v",
    "version",
    "niji",
    "ar",
    "aspect",
    "iw",
    "hd",
    "raw",
    "style",
    "fast",
    "relax",
    "turbo",
    "draft",
    "q",
    "quality",
    "r",
    "repeat",
    "cref",
    "cw",
    "sameseed",
    "stealth",
    "public",
    "video",
  ]);
  const ALLOWED_OUTPUT_FLAGS = new Set([
    "s",
    "c",
    "w",
    "exp",
    "stop",
    "seed",
    "tile",
    "p",
    "sref",
    "sw",
    "sv",
    "oref",
    "ow",
    "no",
  ]);

  const corpus: Array<{
    name: string;
    parts: string[];
    version: "7" | "8.1" | "8.2";
    negativePrompt?: string;
    hasReferenceImages?: boolean;
    stylize?: number;
  }> = [
    {
      name: "Discord copy with weighted personalization codes and moodboard",
      parts: [
        "/imagine prompt: Moody film still --p 1ncd8ze::1 26kqxbj::1 --ar 16:9 --v 7 --style raw --s 300 --no text",
        "Selected moodboard: Noir\nMatch lighting and palette.",
      ],
      version: "8.2",
      hasReferenceImages: true,
    },
    {
      name: "bare --p with conflicting niji and aspect ratio",
      parts: ["Studio portrait --niji 6 --p --ar 2:3 --style raw --s 50 --no watermark"],
      version: "8.2",
    },
    {
      name: "v8.2 with non-URL oref, orphan ow, duplicate iw and v7",
      parts: ["赛博朋克海报 --ar 3:4 --iw 0.8 --oref hero --ow 150 --s 250 --v 7 --no logo"],
      version: "8.2",
      hasReferenceImages: true,
    },
    {
      name: "v7 with valid oref URL, ow, sref random and weighted sref",
      parts: [
        "Product render --oref https://img.berryon.ai/a.webp::2 --ow 120 --sref random 123456::1.5 --sw 300 --sv 4",
      ],
      version: "7",
    },
    {
      name: "multiline malformed --::weight tokens and stray dashes",
      parts: [
        "rainy alley --::2\nwet asphalt --::3 -- dramatic reflections --1024 --unknownflag --::1.5",
      ],
      version: "8.2",
    },
    {
      name: "smart dashes, attached numeric flags, and structured stylize + negativePrompt",
      parts: ["2020–2025 editorial — quiet light —ar16:9 –v8.1 —s250 --c15 --no blur, text"],
      version: "8.1",
      stylize: 200,
      negativePrompt: "--no watermark\ndistorted",
    },
    {
      name: "legacy v5/v6 flags, mid-sentence flags, empty --no, and orphan --sw/--ow",
      parts: [
        "Minimalist watch --cref https://img.berryon.ai/c.png --cw 80 --sw 100 --ow 50 on stone --q 2 --fast --hd --r 4 --style cute --no",
      ],
      version: "8.2",
    },
  ];

  it.each(corpus)("satisfies all structural and idempotency invariants: $name", (entry) => {
    const compiled = compileMidjourneyPromptParts(entry.parts, entry.version);
    const first = normalizeApimartMidjourneyPrompt({
      prompt: compiled,
      version: entry.version,
      negativePrompt: entry.negativePrompt,
      hasReferenceImages: entry.hasReferenceImages,
      stylize: entry.stylize,
    });

    // 1. Never starts with Discord command or contains malformed --:: syntax.
    expect(first.prompt).not.toMatch(/^\s*\/imagine/i);
    expect(first.prompt).not.toContain("--::");

    // 2. Inspect every `--` token in the final prompt.
    const tokens = first.prompt.split(/\s+/);
    const seenFlags = new Set<string>();
    for (let i = 0; i < tokens.length; i += 1) {
      const tok = tokens[i]!;
      if (!tok.startsWith("--")) continue;
      const flag = tok.slice(2);
      expect(DISALLOWED_OUTPUT_FLAGS.has(flag)).toBe(false);
      expect(ALLOWED_OUTPUT_FLAGS.has(flag)).toBe(true);
      expect(seenFlags.has(flag)).toBe(false);
      seenFlags.add(flag);

      // Value-bearing flags must never be bare/empty.
      if (flag !== "tile") {
        const next = tokens[i + 1];
        expect(next).toBeDefined();
        expect(next!.startsWith("--")).toBe(false);
      }
      if (flag === "oref" || flag === "ow") {
        expect(entry.version).toBe("7");
      }
      if (flag === "s") {
        expect(entry.stylize).toBeUndefined();
      }
      if (flag === "no") {
        expect(first.negativePrompt).toBeUndefined();
      }
    }

    // 3. Strictly idempotent on second normalization pass.
    const second = normalizeApimartMidjourneyPrompt({
      prompt: first.prompt,
      version: entry.version,
      negativePrompt: first.negativePrompt,
      hasReferenceImages: entry.hasReferenceImages,
      stylize: entry.stylize,
    });
    expect(second).toEqual({
      prompt: first.prompt,
      ...(first.negativePrompt ? { negativePrompt: first.negativePrompt } : {}),
      rawFromPrompt: false,
    });
  });
});
