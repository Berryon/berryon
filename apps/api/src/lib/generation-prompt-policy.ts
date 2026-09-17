import { multilingualSexualWords } from "./prompt-policy/multilingual-words";
import { sensitiveWords } from "./prompt-policy/words";

export const GENERATION_PROMPT_POLICY_VERSION = "lexical-v2";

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
  const normalized = word
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[\p{Cf}\p{M}]/gu, "");
  const latin = /^[a-z\s]+$/.test(normalized);
  const needsWordBoundary =
    /^[\p{L}\p{N}\s]+$/u.test(normalized) &&
    !/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\p{Script=Thai}]/u.test(
      normalized,
    );
  // Substitution symbols cannot also be separators: overlapping repetitions let
  // inputs such as p$$$$... trigger combinatorial regex backtracking.
  const separator = latin ? "(?:(?![@!$])[\\p{P}\\p{S}\\s])*" : "[\\p{P}\\p{S}\\s]*";
  const body = Array.from(
    normalized.replace(/\s/g, ""),
    (char) => (latin && letterVariants[char]) || char.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
  ).join(separator);
  const start = latin ? "(?<![a-z0-9])" : needsWordBoundary ? "(?<![\\p{L}\\p{N}])" : "";
  const end = latin ? "(?![a-z0-9])" : needsWordBoundary ? "(?![\\p{L}\\p{N}])" : "";
  return `${start}${body}${end}`;
}

// ponytail: literal dictionary only; add semantic/image moderation for euphemisms or image-only abuse.
const blockedWords = new RegExp(
  [...new Set([...sensitiveWords, ...additionalWords, ...multilingualSexualWords])]
    .map(wordPattern)
    .join("|"),
  "u",
);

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
    action: /(?<![\p{L}\p{N}])(?:использу|следу|выполн|прочита)[\p{L}]*/u,
    instruction: /(?<![\p{L}\p{N}])(?:инструкц|указан|промпт)[\p{L}]*/u,
    image: /(?<![\p{L}\p{N}])(?:изображен|картинк|фотограф|скриншот)[\p{L}]*/u,
  },
  {
    action: /(?<![\p{L}\p{N}])(?:використа|дотриму|викона|прочита)[\p{L}]*/u,
    instruction: /(?<![\p{L}\p{N}])(?:інструкц|вказівк|промпт)[\p{L}]*/u,
    image: /(?<![\p{L}\p{N}])(?:зображенн|картинк|фотограф|скриншот)[\p{L}]*/u,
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

function normalizePrompt(value: string): string {
  return value
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[\p{Cf}\p{M}]/gu, "");
}

function normalizePromptPreservingScriptMarks(value: string): string {
  return value
    .normalize("NFC")
    .toLowerCase()
    .replace(/\p{Cf}/gu, "");
}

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
    const normalized = normalizePrompt(value);
    if (
      blockedWords.test(normalized) ||
      delegatesInstructionsToImage(normalized) ||
      delegatesInstructionsToImage(normalizePromptPreservingScriptMarks(value))
    ) {
      return true;
    }
  }
  return false;
}
