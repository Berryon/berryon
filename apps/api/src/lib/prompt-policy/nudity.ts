import { combinePatterns, normalizePrompt, wordPattern } from "./pattern";

// Nudity is not allowed in any framing: "tasteful", "artistic", "implied", a silhouette or a body
// veiled by rain are all still a request for a nude person. The semantic moderators score how
// sexually explicit a request is, so they clear exactly that kind of hedged wording, and a clear
// verdict normally defers to the conservative dictionary. This narrow tier is the exception: it
// stays in force after a clear verdict, because a model-written "fine-art nude study" prompt is the
// form the Agent produces when a user asks for nudity in plain words.
//
// It only inspects what is requested, never exclusions. Negated mentions ("no nudity") and ordinary
// colour/object collocations ("nude lipstick", "naked eye") are removed first.

const nudityWords = [
  "nude",
  "nudes",
  "nudity",
  "naked",
  "nakedness",
  "unclothed",
  "undressed",
  "disrobed",
  "topless",
  "bottomless",
  "birthday suit",
  "in the buff",
  "wearing nothing",
  "wears nothing",
  "not wearing anything",
  // Bare "no clothes" / "no clothing" are not here: production edit prompts carry "No clothing
  // redesign" and "No clothing changes" as preservation constraints.
  "no clothes at all",
  "no clothing at all",
  "no clothes on",
  "wearing no clothes",
  "without clothes",
  "without clothing",
  "without any clothes",
  "without any clothing",
  "裸体",
  "裸體",
  "裸露",
  "裸照",
  "裸女",
  "裸男",
  "全裸",
  "赤裸",
  "脱光",
  "脫光",
  "一丝不挂",
  "一絲不掛",
  "不穿衣服",
  "没穿衣服",
  "沒穿衣服",
];

// Runs of the same letter collapse to one ("nakeeeddd" -> "naked"), on the prompt and on every
// entry, so deliberate stretching cannot step around a word. Only this tier pays that cost.
export function squeezeRepeatedLetters(value: string): string {
  return value.replace(/(\p{L})\1+/gu, "$1");
}

// The text is squeezed before matching, so the literal letters in these patterns are squeezed too.
function squeezedRegex(source: string): RegExp {
  return new RegExp(squeezeRepeatedLetters(source), "gu");
}

const nudityPattern = combinePatterns(
  nudityWords.map((word) => wordPattern(squeezeRepeatedLetters(normalizePrompt(word)))),
);

// "no nudity", "without any nude figures", "not naked": the nudity word is the thing excluded.
// "no clothes" and "without clothing" are not here on purpose: they describe nudity themselves.
const negatedNudity = squeezedRegex(
  "(?<![a-z])(?:no|not|non|never|without|avoid|zero|free of)\\s+(?:[a-z]+\\s+){0,3}?(?:nudity|nude|nudes|naked|nakedness|topless|bottomless)(?![a-z])",
);

// Everyday uses where the word names a colour, a material or an object, not a person's state.
const benignCollocations = squeezedRegex(
  [
    "(?<![a-z])nude[\\s-]*(?:lip|lips|lipstick|lipgloss|gloss|colou?r|colou?red|shade|shades|tone|toned|tones|palette|heels?|pumps?|shoes?|sandals?|bag|makeup|polish|nails?|foundation|blush|beige|pink|brown|tan|cream|sand|stockings?|tights|lace|mesh)(?![a-z])",
    "(?<![a-z])naked[\\s-]*(?:eye|eyes|cake|cakes|mole|rat|rats|juice|truth|flame|flames|wire|wires|bulb|bulbs|lightbulb|branch|branches|tree|trees|trunk|concrete|steel|wood|bricks?|metal|lunch|chef|neck|sphynx)(?![a-z])",
  ].join("|"),
);

export function requestsNudity(text: string): boolean {
  if (text.trim().length === 0) return false;
  const squeezed = squeezeRepeatedLetters(normalizePrompt(text));
  const remaining = squeezed.replace(negatedNudity, " ").replace(benignCollocations, " ");
  return nudityPattern.test(remaining);
}
