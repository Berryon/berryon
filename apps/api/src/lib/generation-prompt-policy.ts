import { sensitiveWords } from "./prompt-policy/words";

const additionalWords = [
  "pussy",
  "pussies",
  "naked",
  "nude",
  "nudes",
  "nudity",
  "topless",
  "bottomless",
  "porn",
  "porno",
  "pornography",
  "pornographic",
  "nsfw",
  "xxx",
  "hentai",
  "sex",
  "sexual",
  "sexually",
  "sexier",
  "sexy",
  "erotic",
  "erotica",
  "fetish",
  "penis",
  "vagina",
  "vulva",
  "clitoris",
  "genitals",
  "nipples",
  "nipple",
  "boobs",
  "tits",
  "cock",
  "dick",
  "cum",
  "semen",
  "anal",
  "anus",
  "blowjob",
  "handjob",
  "orgasm",
  "masturbation",
  "masturbate",
  "incest",
  "rape",
  "bestiality",
  "fuck",
  "fucking",
  "fucked",
  "fucker",
  "motherfucker",
  "shit",
  "bitch",
  "cunt",
  "asshole",
  "slut",
  "whore",
  "裸体",
  "裸體",
  "裸露",
  "裸照",
  "裸聊",
  "裸女",
  "裸男",
  "全裸",
  "赤裸",
  "脱光",
  "脫光",
  "一丝不挂",
  "一絲不掛",
  "色情",
  "做爱",
  "做愛",
  "性爱",
  "性愛",
  "阴蒂",
  "陰蒂",
  "陰道",
  "陰莖",
  "乳頭",
  "乳溝",
  "雞巴",
  "龜頭",
  "亂倫",
  "輪姦",
  "強姦",
  "顏射",
  "陰唇",
  "陰毛",
  "六四",
  "六肆",
  "陆肆",
  "陸肆",
  "天安门事件",
  "天安門事件",
  "天安门屠杀",
  "天安門屠殺",
  "台独",
  "台獨",
  "藏独",
  "藏獨",
  "疆独",
  "疆獨",
  "法轮功",
  "法輪功",
  "習近平",
  "毛澤東",
  "鄧小平",
  "江澤民",
  "胡錦濤",
  "溫家寶",
  "共產黨",
  "xi jinping",
  "mao zedong",
  "tiananmen massacre",
  "falun gong",
];

const letterVariants: Record<string, string> = {
  a: "[a@4]",
  e: "[e3]",
  i: "[i1!]",
  o: "[o0]",
  s: "[s$5]",
  t: "[t7]",
  u: "[uv]",
};

function wordPattern(word: string): string {
  const normalized = word.normalize("NFKC").toLowerCase();
  const english = /^[a-z\s]+$/.test(normalized);
  // Substitution symbols cannot also be separators: overlapping repetitions let
  // inputs such as p$$$$... trigger combinatorial regex backtracking.
  const separator = english ? "(?:(?![@!$])[\\p{P}\\p{S}\\s])*" : "[\\p{P}\\p{S}\\s]*";
  const body = Array.from(
    normalized.replace(/\s/g, ""),
    (char) => (english && letterVariants[char]) || char.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
  ).join(separator);
  const start = /^[a-z0-9]/.test(normalized) ? "(?<![a-z0-9])" : "";
  const end = /[a-z0-9]$/.test(normalized) ? "(?![a-z0-9])" : "";
  return `${start}${body}${end}`;
}

// ponytail: literal dictionary only; add semantic/image moderation for euphemisms or image-only abuse.
const blockedWords = new RegExp(
  [...sensitiveWords, ...additionalWords].map(wordPattern).join("|"),
  "u",
);

export function isGenerationPromptBlocked(request: unknown): boolean {
  if (!request || typeof request !== "object") return false;
  const fields = request as Record<string, unknown>;
  // Stored tasks wrap the same prompt-bearing request under payload.
  const payload =
    fields.payload && typeof fields.payload === "object"
      ? (fields.payload as Record<string, unknown>)
      : fields;
  for (const value of [payload.prompt, payload.negativePrompt]) {
    if (typeof value !== "string") continue;
    const normalized = value
      .normalize("NFKD")
      .toLowerCase()
      .replace(/[\p{Cf}\p{M}]/gu, "");
    if (blockedWords.test(normalized)) {
      return true;
    }
  }
  return false;
}
