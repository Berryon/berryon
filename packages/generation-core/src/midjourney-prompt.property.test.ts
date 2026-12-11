/**
 * Bug class: Midjourney prompts that reach APIMart with duplicated, misplaced, unknown, or
 * version-incompatible `--` parameters, or with `--no` conflicting with `negativePrompt`.
 * Guards: ea57767f5 (normalize prompts and reconcile parameters across all sources), 439b14e3b
 * (runtime fallback payloads share the prompt contract), be185850a (weighted --p codes).
 *
 * Properties: normalizing is idempotent; the output only carries parameters Berryon emits, each
 * at most once and all after the prose; structured fields own `--v`, `--ar`, `--raw`, and
 * `--no`; and compiling several prompt sections is idempotent as well.
 */
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  compileMidjourneyPromptParts,
  type MidjourneyVersion,
  normalizeApimartMidjourneyPrompt,
} from "./midjourney-prompt";

const EMITTED_FLAGS = new Set([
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
  "raw",
]);

const word = fc.constantFrom(
  "a",
  "cat",
  "red",
  "neon",
  "city",
  "portrait,",
  "light.",
  "猫",
  "東京",
  "x2",
  "abc123def",
  "random",
  "raw",
  "::2",
  "cat::1.5",
  "https://example.com/style.png",
  "https://example.com/a.png::2",
  "1234567",
  // Profile codes: weighted, digit-bearing, and letters-only.
  "abc123::2",
  "portrait",
  "sunsetx",
  // A Discord prefix that flags parsed ahead of it can leave at the start of the prose.
  "/imagine",
  "/imagine prompt:",
);
const number = fc.constantFrom("0", "1", "7", "16:9", "2.5", "100", "-3", "5000", "abc", "1e3");
const flagName = fc.constantFrom(
  "ar",
  "aspect",
  "v",
  "version",
  "niji",
  "raw",
  "style",
  "hd",
  "q",
  "s",
  "stylize",
  "c",
  "chaos",
  "w",
  "weird",
  "seed",
  "stop",
  "exp",
  "tile",
  "p",
  "profile",
  "sref",
  "sw",
  "sv",
  "oref",
  "ow",
  "cref",
  "cw",
  "no",
  "iw",
  "fast",
  "unknownflag",
);
const dash = fc.constantFrom("--", "—", "–", "−", "---", "－");
const flagToken = fc.oneof(
  fc.tuple(dash, flagName).map(([d, f]) => `${d}${f}`),
  fc.tuple(dash, flagName, number).map(([d, f, n]) => `${d}${f} ${n}`),
  // Attached values such as `--ar16:9` or `--v7`.
  fc.tuple(fc.constantFrom("ar", "v", "s", "c", "seed"), number).map(([f, n]) => `--${f}${n}`),
  fc.constantFrom("--", "--::", "--::2", "-- ", "--sref random", "--style raw", "--p abc123"),
);
const token = fc.oneof({ weight: 3, arbitrary: word }, { weight: 2, arbitrary: flagToken });
const line = fc.array(token, { minLength: 1, maxLength: 12 }).map((tokens) => tokens.join(" "));
const prompt = fc
  .tuple(
    fc.constantFrom("", "/imagine ", "/imagine prompt: ", " /imagine:"),
    fc.array(line, { minLength: 1, maxLength: 3 }),
    fc.constantFrom("\n", "\r\n", "\n\n", "\t"),
  )
  .map(([prefix, lines, separator]) => `${prefix}${lines.join(separator)}`);
const version = fc.constantFrom<MidjourneyVersion>("7", "8.1", "8.2");
const negativePrompt = fc.option(
  fc.oneof(
    fc.constantFrom(
      "blur",
      "text, watermark",
      "--no hands",
      "low quality --ar 1:1",
      " , ",
      "a, , , b",
      ", ,, x,",
    ),
    line,
  ),
  { nil: undefined },
);

type Input = Parameters<typeof normalizeApimartMidjourneyPrompt>[0];
const input: fc.Arbitrary<Input> = fc.record({
  prompt,
  version,
  negativePrompt,
  hasReferenceImages: fc.boolean(),
  stylize: fc.option(fc.integer({ min: 0, max: 1000 }), { nil: undefined }),
});

function tryNormalize(value: Input) {
  try {
    return normalizeApimartMidjourneyPrompt(value);
  } catch (error) {
    expect(String(error)).toMatch(/must include a description besides/);
    return null;
  }
}

function flagsOf(text: string): string[] {
  return text
    .split(/\s+/)
    .filter((part) => part.startsWith("--"))
    .map((part) => part.slice(2));
}

describe("Midjourney prompt normalization properties", () => {
  it("is idempotent", () => {
    fc.assert(
      fc.property(input, (value) => {
        const once = tryNormalize(value);
        fc.pre(once !== null);
        const twice = normalizeApimartMidjourneyPrompt({
          ...value,
          prompt: once.prompt,
          negativePrompt: once.negativePrompt,
        });
        expect(twice.prompt).toBe(once.prompt);
        expect(twice.negativePrompt).toBe(once.negativePrompt);
      }),
      { numRuns: 2000 },
    );
  });

  it("emits only known parameters, each once, after all of the prose", () => {
    fc.assert(
      fc.property(input, (value) => {
        const out = tryNormalize(value);
        fc.pre(out !== null);
        const flags = flagsOf(out.prompt);
        for (const flag of flags) expect(EMITTED_FLAGS.has(flag), flag).toBe(true);
        expect(new Set(flags).size).toBe(flags.length);
        const firstFlag = out.prompt.search(/(^|\s)--/);
        if (firstFlag !== -1) expect(out.prompt.slice(0, firstFlag).trim()).not.toBe("");
      }),
      { numRuns: 2000 },
    );
  });

  it("leaves version, aspect ratio, raw, and negatives to the structured fields", () => {
    fc.assert(
      fc.property(input, (value) => {
        const out = tryNormalize(value);
        fc.pre(out !== null);
        const flags = flagsOf(out.prompt);
        expect(flags).not.toContain("v");
        expect(flags).not.toContain("ar");
        expect(flags).not.toContain("raw");
        if (out.negativePrompt !== undefined) {
          expect(flags).not.toContain("no");
          expect(out.negativePrompt).not.toMatch(/(^|\s)--/);
        }
        if (value.stylize !== undefined) expect(flags).not.toContain("s");
        if (value.version !== "7") expect(flags).not.toContain("oref");
        if (value.hasReferenceImages) expect(flags).not.toContain("tile");
      }),
      { numRuns: 2000 },
    );
  });

  it("compiles prompt sections idempotently", () => {
    fc.assert(
      fc.property(fc.array(prompt, { minLength: 1, maxLength: 3 }), version, (parts, v) => {
        const once = compileMidjourneyPromptParts(parts, v);
        expect(compileMidjourneyPromptParts([once], v)).toBe(once);
      }),
      { numRuns: 1000 },
    );
  });
});
