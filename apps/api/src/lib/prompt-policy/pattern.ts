// Shared pattern builders for the generation prompt policy.
// Both the policy dictionary and the child-safety lexicon compile through these, so source
// entries and incoming prompts are folded identically. See SOURCES.md.

const letterVariants: Record<string, string> = {
  a: "[a@4]",
  e: "[e3]",
  i: "[i1!]",
  o: "[o0]",
  s: "[s$5]",
  t: "[t7]",
  u: "[uv]",
};

const separator = "[\\p{P}\\p{S}\\s]*";

// Fold a source entry the same way prompts are folded: NFKD, lowercase, drop format/combining
// marks. This is what lets a source entry written as "niña" or "ребёнок" match folded prompts.
export function foldForPattern(value: string): string {
  return value
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[\p{Cf}\p{M}]/gu, "");
}

export function normalizePrompt(value: string): string {
  return foldForPattern(value);
}

export function normalizePromptPreservingScriptMarks(value: string): string {
  return value
    .normalize("NFC")
    .toLowerCase()
    .replace(/\p{Cf}/gu, "");
}

export function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// A literal word: separator-tolerant between characters, bounded on both sides for scripts that
// use word separation. Latin words also tolerate the common character substitutions.
export function wordPattern(word: string): string {
  const normalized = foldForPattern(word);
  const latin = /^[a-z\s]+$/.test(normalized);
  const needsWordBoundary =
    /^[\p{L}\p{N}\s]+$/u.test(normalized) &&
    !/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\p{Script=Thai}]/u.test(
      normalized,
    );
  // Substitution symbols cannot also be separators: overlapping repetitions let
  // inputs such as p$$$$... trigger combinatorial regex backtracking.
  const filler = latin ? "(?:(?![@!$])[\\p{P}\\p{S}\\s])*" : separator;
  const body = Array.from(
    normalized.replace(/\s/g, ""),
    (char) => (latin && letterVariants[char]) || escapeRegex(char),
  ).join(filler);
  const start = latin ? "(?<![a-z0-9])" : needsWordBoundary ? "(?<![\\p{L}\\p{N}])" : "";
  const end = latin ? "(?![a-z0-9])" : needsWordBoundary ? "(?![\\p{L}\\p{N}])" : "";
  return `${start}${body}${end}`;
}

// A stem: separator-tolerant between characters, anchored at a word start, with the inflected
// ending left open. "девочк" covers девочка/девочки/девочками; "podrast" style truncation keeps
// heavily inflected languages from needing every grammatical form listed.
export function stemPattern(stem: string): string {
  const normalized = foldForPattern(stem);
  const body = Array.from(normalized, (char) => escapeRegex(char)).join(separator);
  return `(?<![\\p{L}\\p{N}])${body}[\\p{L}\\p{N}]*`;
}

export function combinePatterns(patterns: readonly string[]): RegExp {
  return new RegExp([...new Set(patterns)].filter(Boolean).join("|"), "u");
}

// Same alternation with a cheap position guard in front. Every lexicon entry starts with a letter,
// so a position that does not begin a letter/number cannot start a match. Without the guard a
// separator-only run costs one failed first-character test per alternative per position, which turns
// a long separator run into seconds of CPU; with it the same input costs one character-class test.
export function combineGuardedPatterns(patterns: readonly string[]): RegExp {
  const alternatives = [...new Set(patterns)].filter(Boolean).join("|");
  return new RegExp(`(?=[\\p{L}\\p{N}@!$])(?:${alternatives})`, "u");
}

// Script scoping for the child-safety lexicon. An entry is compiled only into the bucket of the
// script it is written in, and a bucket is only tested when the prompt contains that script. A
// Cyrillic entry can never match a prompt without Cyrillic letters, so this reduces both the first
// compile and the steady-state scan to the scripts actually present.
export type ScriptBucket = { name: string; present: RegExp; pattern: RegExp };

const scriptGroups = [
  {
    name: "cyrillic",
    letters: /[\p{Script=Cyrillic}]/u,
  },
  {
    name: "cjk",
    letters: /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u,
  },
  {
    name: "arabic",
    letters: /[\p{Script=Arabic}]/u,
  },
  {
    name: "indic-thai",
    letters: /[\p{Script=Devanagari}\p{Script=Bengali}\p{Script=Thai}]/u,
  },
  {
    name: "latin",
    letters: /[\p{Script=Latin}]/u,
  },
] as const;

// A bucket's `present` test still has to be a necessary condition for its entries. Grouping is safe
// because every entry is written in one script: the pattern can only match where that script is.
// Digits and separator symbols stay in the latin bucket, which also carries the substitution
// variants such as n4k3d.
export function buildScriptBuckets(
  entries: readonly string[],
  build: (entry: string) => string,
): ScriptBucket[] {
  const buckets = new Map<string, string[]>();
  for (const entry of entries) {
    const folded = foldForPattern(entry);
    const group = scriptGroups.find((candidate) => candidate.letters.test(folded));
    const name = group?.name ?? "latin";
    const bucket = buckets.get(name) ?? [];
    bucket.push(build(entry));
    buckets.set(name, bucket);
  }
  return scriptGroups
    .filter((group) => buckets.has(group.name))
    .map((group) => ({
      name: group.name,
      present: group.letters,
      pattern: combineGuardedPatterns(buckets.get(group.name) ?? []),
    }));
}
