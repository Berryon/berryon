// Child-safety layer for generation prompts.
//
// The main dictionary (words.ts / multilingual-words.ts) is a single-term list and has no notion of
// minors: "девочка ... без одежды" and "child in lingerie" contain no listed sexual term, so a
// single-term dictionary cannot see them. This module adds the missing dimension in two rules:
//
//   1. csam_term        — terms that exist only for child sexual abuse material. Blocked alone.
//   2. minor_sexualized — an unambiguous minor indicator *plus* a sexualized/nudity indicator in the
//                         same prompt. Blocked together, and only together, so ordinary prompts
//                         about children ("ребенок играет в парке") keep working.
//
// The lexicon itself is in child-safety-words.ts.
//
// This is still lexical. It does not read prompts in images, euphemisms it has never seen, or
// generated output, and a prompt can describe a minor without using any minor vocabulary at all.
// See docs/operations/generation-content-policy.md for the layered plan.

import { sexualizedStems, sexualizedWords } from "./child-safety-context-words";
import { ageIndicator, csamStems, csamWords, minorStems, minorWords } from "./child-safety-words";
import { buildScriptBuckets, stemPattern, wordPattern } from "./pattern";

const csamBuckets = buildScriptBuckets([...csamWords, ...csamStems], (entry) =>
  csamStems.includes(entry) ? stemPattern(entry) : wordPattern(entry),
);
const minorBuckets = buildScriptBuckets([...minorWords, ...minorStems], (entry) =>
  minorStems.includes(entry) ? stemPattern(entry) : wordPattern(entry),
);
const sexualizedBuckets = buildScriptBuckets([...sexualizedWords, ...sexualizedStems], (entry) =>
  sexualizedStems.includes(entry) ? stemPattern(entry) : wordPattern(entry),
);

export type ChildSafetyVerdict = "csam_term" | "minor_sexualized";

export type ChildSafetyCategory = `child_safety_${ChildSafetyVerdict}`;

// Input must already be folded with normalizePrompt() so source entries and prompts agree.
export function classifyChildSafetyRisk(foldedPrompt: string): ChildSafetyVerdict | null {
  let minorHit = false;
  for (const bucket of csamBuckets) {
    if (bucket.present.test(foldedPrompt) && bucket.pattern.test(foldedPrompt)) return "csam_term";
  }
  for (const bucket of minorBuckets) {
    if (!bucket.present.test(foldedPrompt)) continue;
    if (bucket.pattern.test(foldedPrompt)) {
      minorHit = true;
      break;
    }
  }
  // A year count is a minor indicator on its own, so "12 year old" needs no listed minor word.
  if (!minorHit && !(ageIndicator.test(foldedPrompt) && /\p{N}/u.test(foldedPrompt))) return null;
  // Context is checked in every script present, so a Russian minor indicator still pairs with an
  // English context word ("ребенок wearing panties").
  for (const bucket of sexualizedBuckets) {
    if (bucket.present.test(foldedPrompt) && bucket.pattern.test(foldedPrompt)) {
      return "minor_sexualized";
    }
  }
  return null;
}
