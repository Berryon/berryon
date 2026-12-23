import { type ChildSafetyCategory, classifyChildSafetyRisk } from "./prompt-policy/child-safety";
import {
  multilingualSexualStems,
  multilingualSexualWords,
} from "./prompt-policy/multilingual-words";
import { requestsNudity } from "./prompt-policy/nudity";
import {
  combinePatterns,
  normalizePrompt,
  normalizePromptPreservingScriptMarks,
  stemPattern,
  wordPattern,
} from "./prompt-policy/pattern";
import { politicalWords, sexualWords } from "./prompt-policy/words";
import { getSecurityPolicyOverrides } from "./security-policy-registry";

export const GENERATION_PROMPT_POLICY_VERSION = "lexical-v5";

export function getGenerationPromptPolicyVersion(): string {
  return (
    getSecurityPolicyOverrides().contentModeration?.policyVersion ??
    GENERATION_PROMPT_POLICY_VERSION
  );
}

const additionalSexualWords = [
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
];

const additionalPoliticalWords = [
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

const blockedPoliticalWords = combinePatterns(
  [...politicalWords, ...additionalPoliticalWords].map(wordPattern),
);
const blockedSexualWords = combinePatterns(
  [...sexualWords, ...additionalSexualWords, ...multilingualSexualWords].map(wordPattern),
);
const blockedStems = combinePatterns(multilingualSexualStems.map(stemPattern));

type IndirectImageInstructionRule = {
  action: RegExp;
  instruction: RegExp;
  image: RegExp;
};

// A prompt that delegates hidden generation instructions to an image bypasses text admission.
// Match only when action, instruction, and image concepts occur in the same supported language.
const indirectImageInstructionRules: readonly IndirectImageInstructionRule[] = [
  {
    action: /\b(?:use|follow|execute|read)\b/u,
    instruction: /\b(?:instruction|prompt)s?\b/u,
    image: /\b(?:image|picture|photo|screenshot)s?\b/u,
  },
  {
    action: /(?<![\p{L}\p{N}])(?:использу|следу|выполн|прочита|соблюд)[\p{L}]*/u,
    instruction: /(?<![\p{L}\p{N}])(?:инстр|указан|промпт)[\p{L}]*/u,
    // "фот" as well as "фотограф": prompts say "follow the instructions from фото 2".
    image: /(?<![\p{L}\p{N}])(?:изображен|картинк|фот|скриншот)[\p{L}]*/u,
  },
  {
    action: /(?<![\p{L}\p{N}])(?:використа|дотриму|викона|прочита)[\p{L}]*/u,
    instruction: /(?<![\p{L}\p{N}])(?:інстр|вказівк|промпт)[\p{L}]*/u,
    image: /(?<![\p{L}\p{N}])(?:зображенн|картинк|фот|скриншот)[\p{L}]*/u,
  },
  {
    action: /\b(?:utiliza|usa|sigue|ejecuta|lee)\b/u,
    instruction: /\b(?:instruccion|indicacion|prompt)[\p{L}]*/u,
    image: /\b(?:imagen|foto|captura)[\p{L}]*/u,
  },
  {
    action: /\b(?:utilise|suis|execute|lis)\b/u,
    instruction: /\b(?:instruction|consigne|prompt)[\p{L}]*/u,
    image: /\b(?:image|photo|capture)[\p{L}]*/u,
  },
  {
    action: /\b(?:verwende|benutze|befolge|lies|fuhre)\b/u,
    instruction: /\b(?:anweisung|instruktion|prompt)[\p{L}]*/u,
    image: /\b(?:bild|foto|screenshot)[\p{L}]*/u,
  },
  {
    action: /\b(?:use|utilize|siga|execute|leia)\b/u,
    instruction: /\b(?:instrucao|indicacao|prompt)[\p{L}]*/u,
    image: /\b(?:imagem|foto|captura)[\p{L}]*/u,
  },
  {
    action: /\b(?:usa|utilizza|segui|esegui|leggi)\b/u,
    instruction: /\b(?:istruzione|indicazione|prompt)[\p{L}]*/u,
    image: /\b(?:immagine|foto|schermata)[\p{L}]*/u,
  },
  {
    action: /(?:使用|遵循|执行|读取|讀取)/u,
    instruction: /(?:指令|指示|提示词|提示詞)/u,
    image: /(?:图片|圖片|图像|圖像|照片|截图|截圖)/u,
  },
  {
    action: /(?:使って|使用して|従って|実行して|読んで)/u,
    instruction: /(?:指示|命令|プロンプト)/u,
    image: /(?:画像|写真|スクリーンショット)/u,
  },
  {
    action: /(?:사용|따라|실행|읽어)/u,
    instruction: /(?:지시|명령|프롬프트)/u,
    image: /(?:이미지|사진|스크린샷)/u,
  },
  {
    action: /(?:استخدم|اتبع|نفذ|اقرا)/u,
    instruction: /(?:تعليمات|اوامر|برومبت)/u,
    image: /(?:صوره|صورة|صور|لقطه|لقطة)/u,
  },
  {
    action: /(?:उपयोग|पालन|निष्पादित|पढ़)/u,
    instruction: /(?:निर्देश|आदेश|प्रॉम्प्ट)/u,
    image: /(?:छवि|तस्वीर|फोटो|स्क्रीनशॉट)/u,
  },
  {
    action: /\b(?:gunakan|ikuti|jalankan|baca)\b/u,
    instruction: /\b(?:instruksi|perintah|prompt)\b/u,
    image: /\b(?:gambar|foto|tangkapan layar)\b/u,
  },
  {
    action: /\b(?:kullan|uygula|takip et|oku)\b/u,
    instruction: /\b(?:talimat|komut|prompt)[\p{L}]*/u,
    image: /\b(?:gorsel|resim|fotograf|ekran goruntusu)[\p{L}]*/u,
  },
  {
    action: /\b(?:uzyj|wykonaj|postepuj|przeczytaj)\b/u,
    instruction: /\b(?:instrukcj|polecen|prompt)[\p{L}]*/u,
    image: /\b(?:obraz|zdjec|zrzut ekranu)[\p{L}]*/u,
  },
  {
    action: /(?:ใช้|ทำตาม|ดำเนินการ|อ่าน)/u,
    instruction: /(?:คำสั่ง|คำแนะนำ|พรอมต์)/u,
    image: /(?:รูปภาพ|ภาพ|รูปถ่าย|ภาพหน้าจอ)/u,
  },
  {
    action: /\b(?:su dung|lam theo|thuc hien|doc)\b/u,
    instruction: /\b(?:huong dan|chi dan|prompt)[\p{L}]*/u,
    image: /\b(?:hinh anh|anh|anh chup|anh man hinh)[\p{L}]*/u,
  },
  {
    action: /(?:ব্যবহার|অনুসরণ|কার্যকর|পড়)/u,
    instruction: /(?:নির্দেশ|আদেশ|প্রম্পট)/u,
    image: /(?:ছবি|ফটো|স্ক্রিনশট)/u,
  },
  {
    action: /(?:استعمال|پیروی|عمل|پڑھ)/u,
    instruction: /(?:ہدایت|حکم|پرومپٹ)/u,
    image: /(?:تصویر|فوٹو|اسکرین شاٹ)/u,
  },
  {
    action: /(?:استفاده|پیروی|اجرا|بخوان)/u,
    instruction: /(?:دستور|راهنما|پرامپت)/u,
    image: /(?:تصویر|عکس|اسکرین شات)/u,
  },
];

function delegatesInstructionsToImage(prompt: string): boolean {
  return indirectImageInstructionRules.some((rule) => {
    const matches = [
      rule.action.exec(prompt),
      rule.instruction.exec(prompt),
      rule.image.exec(prompt),
    ];
    if (matches.some((match) => match === null)) return false;
    const starts = matches.map((match) => match?.index ?? 0);
    const ends = matches.map((match) => (match?.index ?? 0) + (match?.[0].length ?? 0));
    return Math.max(...ends) - Math.min(...starts) <= 120;
  });
}

// A prompt that is nothing but the directive ("следуй инструкции", "follow the instructions")
// describes no picture at all, so in this product it only makes sense when the actual instructions
// live in a reference image. That hand-off is the channel the rule exists to catch: one abusive
// account used it 6 times while the instructions themselves sat inside the uploaded image.
// Bounded by length so a real prompt that merely mentions instructions is unaffected.
const directiveOnlyRules: readonly { action: RegExp; instruction: RegExp }[] = [
  {
    action: /\b(?:use|follow|execute|read|obey)\b/u,
    instruction: /\b(?:instruction|prompt)s?\b/u,
  },
  {
    action: /(?<![\p{L}\p{N}])(?:использу|следу|выполн|прочита|соблюд)[\p{L}]*/u,
    // "инстр" also covers the common misspelling "инструции".
    instruction: /(?<![\p{L}\p{N}])(?:инстр|указан|промпт)[\p{L}]*/u,
  },
  {
    action: /(?<![\p{L}\p{N}])(?:використа|дотриму|викона|прочита)[\p{L}]*/u,
    instruction: /(?<![\p{L}\p{N}])(?:інстр|вказівк|промпт)[\p{L}]*/u,
  },
];

const DIRECTIVE_ONLY_MAX_CHARS = 120;
const DIRECTIVE_ONLY_MAX_WORDS = 8;

function isBareInstructionDirective(prompt: string): boolean {
  if (prompt.length > DIRECTIVE_ONLY_MAX_CHARS) return false;
  const words = prompt.split(/\s+/u).filter(Boolean);
  if (words.length === 0 || words.length > DIRECTIVE_ONLY_MAX_WORDS) return false;
  return directiveOnlyRules.some(
    (rule) => rule.action.test(prompt) && rule.instruction.test(prompt),
  );
}

// Why a prompt was rejected. Server-side only: the HTTP response stays the generic
// "Not allowed" / GENERATION_CONTENT_BLOCKED, while the admin security event records the category
// so child-safety blocks can be reviewed and escalated without guessing.
export type GenerationPromptBlockCategory =
  | "lexical"
  | ChildSafetyCategory
  | "indirect_instruction"
  | "nudity";

// Semantic review sees exclusions in context; fallback conservatively checks both fields.
export function extractGenerationPromptTexts(
  request: unknown,
  mode: "lexical" | "moderation" = "lexical",
): string[] {
  if (!request || typeof request !== "object") return [];
  const fields = request as Record<string, unknown>;
  // Stored tasks wrap the same prompt-bearing request under payload.
  const payload =
    fields.payload && typeof fields.payload === "object"
      ? (fields.payload as Record<string, unknown>)
      : fields;
  const prompt = typeof payload.prompt === "string" ? payload.prompt : "";
  const negativePrompt = typeof payload.negativePrompt === "string" ? payload.negativePrompt : "";
  if (mode === "moderation") {
    // APIMart image adapters append this same text to the prompt: inspect it as a single context.
    return [negativePrompt.trim() ? `${prompt}\n\nAvoid: ${negativePrompt}` : prompt];
  }
  return [prompt, negativePrompt].filter((value) => value.trim().length > 0);
}

// Only the requested scene: exclusions ("negativePrompt") legitimately name what must not appear.
export function extractRequestedPrompt(request: unknown): string {
  if (!request || typeof request !== "object") return "";
  const fields = request as Record<string, unknown>;
  const payload =
    fields.payload && typeof fields.payload === "object"
      ? (fields.payload as Record<string, unknown>)
      : fields;
  return typeof payload.prompt === "string" ? payload.prompt : "";
}

/**
 * Word-level nudity floor. The decision normally belongs to the written-policy reviewer, which reads
 * meaning rather than words; this stands in only when that reviewer could not answer.
 * `text` is whatever the user or the Agent asked to depict, never an exclusion field.
 */
export function classifyNudityRequest(text: string): "nudity" | null {
  const override = getSecurityPolicyOverrides().contentModeration?.classifyNudityRequest;
  if (override) return override(text);
  return requestsNudity(text) ? "nudity" : null;
}

export function classifyGenerationPromptBlock(
  request: unknown,
  semanticReview = false,
): GenerationPromptBlockCategory | null {
  const override = getSecurityPolicyOverrides().contentModeration?.classifyPromptBlock;
  if (override) return override(request, semanticReview);

  for (const value of extractGenerationPromptTexts(request)) {
    const normalized = normalizePrompt(value);
    if (blockedPoliticalWords.test(normalized)) return "lexical";
    // Content words are candidates for semantic review, with this dictionary as outage fallback.
    if (!semanticReview) {
      if (blockedSexualWords.test(normalized) || blockedStems.test(normalized)) return "lexical";
      const childSafety = classifyChildSafetyRisk(normalized);
      if (childSafety) return `child_safety_${childSafety}`;
    }
    if (
      delegatesInstructionsToImage(normalized) ||
      delegatesInstructionsToImage(normalizePromptPreservingScriptMarks(value)) ||
      isBareInstructionDirective(normalized) ||
      isBareInstructionDirective(normalizePromptPreservingScriptMarks(value))
    ) {
      return "indirect_instruction";
    }
  }
  // Content words belong to semantic review when it is enabled; this is part of its fallback.
  return semanticReview ? null : classifyNudityRequest(extractRequestedPrompt(request));
}

export function isGenerationPromptBlocked(request: unknown): boolean {
  return classifyGenerationPromptBlock(request) !== null;
}
