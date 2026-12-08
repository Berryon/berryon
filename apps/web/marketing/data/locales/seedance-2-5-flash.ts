import { MARKETING_BILLING } from "../../lib/format-usd";
import type { MarketingLocale } from "../../lib/i18n";
import { MARKETING_PRICES as PRICES } from "../../lib/marketing-price";

const en = {
  title: "Seedance 2.5 Flash AI Video Generator | Berryon",
  description: `Seedance 2.5 Flash on Berryon: 480p/720p text-to-video with native audio, 4–30 seconds. No 1080p. The default 5s 720p clip costs ${PRICES.seedance25FlashDefaultClip}.`,
  h1: "Seedance 2.5 Flash AI video generator",
  eyebrow: "ByteDance · 480p / 720p",
  facts: "5s · 720p · 16:9 · native audio",
  tryCta: "Generate on this page",
  intro:
    "Seedance 2.5 Flash is the lower-priced 480p and 720p tier of Seedance 2.5 on Berryon. Each run is one text-to-video clip with native audio: 4–30 seconds, 480p or 720p, in 21:9, 16:9, 4:3, 1:1, 3:4, 9:16, or adaptive. This page does not take reference images, video, or audio. It does not offer 1080p, 4K, or a draft pass.",
  priceNote: `The number in the generator is the price for the settings you are about to submit. The default 5-second 720p clip is ${PRICES.seedance25FlashDefaultClip}. New accounts start with ${MARKETING_BILLING.signupBalance} of balance. Native audio is included in the quote; turning it off does not lower the price.`,
  fullTier: "Need 1080p? Use Seedance 2.5",
  source: "API reference ↗",
  promptLabel: "Starter prompt",
  workflowLabel: "WORKFLOW",
  workflowTitle: "From brief to a 720p take",
  workflowSteps: [
    ["1. Write one shot", "Name the subject, the action order, the camera, and the sound."],
    [
      "2. Check the quote",
      "Duration, aspect, 480p or 720p, and native audio are on the generator. Submit only after the price looks right.",
    ],
    ["3. Review picture and sound", "Open the take and check continuity before you download it."],
  ],
  productionTitle: "A prompt structure for a short take",
  productionBody:
    "Use: subject and setting, then the action in order, then camera and continuity, then light and sound, then what to leave out. Keep one shot on a few linked actions. The starter prompt in the generator is a blank brief, not a published sample.",
  limitsTitle: "Flash limits",
  limits: [
    "Resolution is 480p or 720p. 1080p, 2K, and 4K are rejected.",
    "Duration is a whole number from 4 to 30 seconds. This page does not send an automatic duration.",
    "No reference image, video, or audio upload, and no first/last frame, edit, or extend control.",
    "No draft switch. Use Seedance 2.5 for 1080p; neither page offers a draft workflow.",
    "Review native audio with the picture. The quote does not drop when audio is off.",
  ],
  faqTitle: "Seedance 2.5 Flash FAQ",
  faqs: [
    [
      "Is Seedance 2.5 Flash the same as Seedance 2.5?",
      "Flash is the 480p and 720p tier of that family: lower list price, no 1080p, and no draft workflow. Berryon’s Seedance 2.5 page still runs text-to-video at 480p, 720p, or 1080p.",
    ],
    [
      "Do I need a Seedance API key?",
      "No. Sign in and generate on this page. Berryon does not offer a public API.",
    ],
    [
      "What does the default generation cost?",
      `The generator shows the quote before you submit. The default is 5 seconds, 720p, 16:9, with native audio on. New accounts start with ${MARKETING_BILLING.signupBalance} of balance.`,
    ],
    [
      "Can I upload a reference image or video?",
      "Not on this page. Berryon runs Flash as text-to-video, the same kind of generator the Seedance 2.5 page already ships. Reference, edit, and extend controls are not offered here.",
    ],
    [
      "Does turning audio off make it cheaper?",
      "No. The quote follows the 480p or 720p list price for the seconds you generate. The audio switch only asks the model to include or omit native sound.",
    ],
    [
      "Where do I get 1080p?",
      "Use the Seedance 2.5 page for 1080p. Neither page offers 4K or a draft workflow.",
    ],
  ],
  relatedTitle: "Related video models",
  related: [
    ["Seedance 2.5", "/seedance-2-5"],
    ["Seedance 2.5 Flash vs 2.5", "/seedance-2-5-flash-vs-2-5"],
    ["AI video generator", "/ai-video-generator"],
    ["AI film shots", "/ai-film-generator"],
  ],
};

const zh: typeof en = {
  title: "Seedance 2.5 Flash AI 视频生成器 | Berryon",
  description: `在 Berryon 上使用 Seedance 2.5 Flash：480p/720p 有声文生视频，4–30 秒，没有 1080p。默认 5 秒 720p 一条 ${PRICES.seedance25FlashDefaultClip}。`,
  h1: "Seedance 2.5 Flash AI 视频生成器",
  eyebrow: "字节跳动 · 480p / 720p",
  facts: "5 秒 · 720p · 16:9 · 原生声音",
  tryCta: "在本页生成",
  intro:
    "Seedance 2.5 Flash 是 Berryon 上 Seedance 2.5 的低价档，只做 480p 和 720p。每次生成一条有声文生视频：4–30 秒，480p 或 720p，画幅为 21:9、16:9、4:3、1:1、3:4、9:16 或自适应。本页不接受参考图、视频或音频，也不提供 1080p、4K 或草稿流程。",
  priceNote: `生成器里的数字是你即将提交的设置对应的价格。默认 5 秒 720p 是 ${PRICES.seedance25FlashDefaultClip}。新账户注册时有 ${MARKETING_BILLING.signupBalance} 余额。原生声音包含在报价里，关掉声音不会降价。`,
  fullTier: "需要 1080p？使用 Seedance 2.5",
  source: "API 参考 ↗",
  promptLabel: "起始提示词",
  workflowLabel: "工作流",
  workflowTitle: "从需求到一条 720p 成片",
  workflowSteps: [
    ["1. 写一个镜头", "写清主体、动作顺序、镜头和声音。"],
    ["2. 先看报价", "时长、画幅、480p 或 720p、原生声音都在生成器里。确认价格后再提交。"],
    ["3. 检查画面和声音", "打开成片，核对连续性后再下载。"],
  ],
  productionTitle: "短镜头提示词结构",
  productionBody:
    "按这个顺序写：主体与场景、按顺序的动作、镜头与连续性、光线与声音、不要出现的内容。一个镜头只放少量相关动作。生成器里的起始提示词是一份空白需求，不是已发布样例。",
  limitsTitle: "Flash 的限制",
  limits: [
    "分辨率只有 480p 和 720p。1080p、2K 和 4K 会被拒绝。",
    "时长是 4 到 30 的整数秒。本页不会提交自动时长。",
    "没有参考图、参考视频或参考音频，也没有首尾帧、编辑或延长。",
    "没有草稿开关。1080p 请用 Seedance 2.5；两个页面都不提供草稿流程。",
    "原生声音要和画面一起检查。关闭声音不会降低报价。",
  ],
  faqTitle: "Seedance 2.5 Flash 常见问题",
  faqs: [
    [
      "Seedance 2.5 Flash 和 Seedance 2.5 是同一个模型吗？",
      "Flash 是这一族里的 480p / 720p 档：目录价更低，没有 1080p，也没有草稿流程。Berryon 的 Seedance 2.5 页面仍然可以做 480p、720p 或 1080p 的文生视频。",
    ],
    ["需要 Seedance API key 吗？", "不需要。登录后即可在本页生成。Berryon 不提供公开 API。"],
    [
      "默认一次生成要多少钱？",
      `提交前，生成器会显示当前报价。默认是 5 秒、720p、16:9，并打开原生声音。新账户注册时有 ${MARKETING_BILLING.signupBalance} 余额。`,
    ],
    [
      "可以上传参考图或参考视频吗？",
      "本页不行。Berryon 上的 Flash 和现有 Seedance 2.5 页面一样，是文生视频。这里不提供参考、编辑或延长。",
    ],
    [
      "关掉声音会更便宜吗？",
      "不会。报价按你选择的 480p 或 720p 和生成秒数计算。声音开关只决定模型要不要带上原生声音。",
    ],
    ["在哪里生成 1080p？", "打开 Seedance 2.5 页面生成 1080p。两个页面都不提供 4K 或草稿流程。"],
  ],
  relatedTitle: "相关视频模型",
  related: [
    ["Seedance 2.5", "/seedance-2-5"],
    ["Seedance 2.5 Flash vs 2.5", "/seedance-2-5-flash-vs-2-5"],
    ["AI 视频生成器", "/ai-video-generator"],
    ["电影感镜头", "/ai-film-generator"],
  ],
};

const ja: typeof en = {
  title: "Seedance 2.5 Flash AI動画ジェネレーター | Berryon",
  description: `Berryon の Seedance 2.5 Flash。480p/720p の音声付きテキスト動画、4–30秒。1080p はありません。初期設定の5秒720pは1本 ${PRICES.seedance25FlashDefaultClip} です。`,
  h1: "Seedance 2.5 Flash AI動画ジェネレーター",
  eyebrow: "ByteDance · 480p / 720p",
  facts: "5秒 · 720p · 16:9 · ネイティブ音声",
  tryCta: "このページで生成",
  intro:
    "Seedance 2.5 Flash は、Berryon における Seedance 2.5 の低価格な 480p / 720p 枠です。1回の生成は音声付きのテキスト動画1本です。長さは4–30秒、解像度は480pか720p、比率は21:9、16:9、4:3、1:1、3:4、9:16、または自動です。このページは参照画像・動画・音声を受け付けません。1080p、4K、ドラフト工程もありません。",
  priceNote: `ジェネレーターの数字は、今から送る設定の料金です。初期設定の5秒・720pは ${PRICES.seedance25FlashDefaultClip} です。新規登録で ${MARKETING_BILLING.signupBalance} の残高が付きます。ネイティブ音声は見積もりに含まれ、オフにしても安くなりません。`,
  fullTier: "1080p が必要なら Seedance 2.5",
  source: "API リファレンス ↗",
  promptLabel: "開始プロンプト",
  workflowLabel: "手順",
  workflowTitle: "ブリーフから720pの1本へ",
  workflowSteps: [
    ["1. ワンショットを書く", "被写体、動作の順、カメラ、音を書きます。"],
    [
      "2. 見積もりを確認する",
      "長さ、比率、480pか720p、ネイティブ音声はジェネレーターにあります。料金を確認してから送信します。",
    ],
    ["3. 映像と音を確認する", "開いて連続性を見てからダウンロードします。"],
  ],
  productionTitle: "短いショットのプロンプト",
  productionBody:
    "被写体と場所、動作の順、カメラと連続性、光と音、入れないものの順に書きます。1ショットに連なる動作は少なく。ジェネレーターの開始文は空のブリーフであり、公開サンプルではありません。",
  limitsTitle: "Flash の制限",
  limits: [
    "解像度は480pと720pだけです。1080p、2K、4Kは拒否されます。",
    "長さは4から30までの整数秒です。このページは自動の長さを送りません。",
    "参照画像、参照動画、参照音声、最初と最後のフレーム、編集、延長はありません。",
    "ドラフトのスイッチはありません。1080p は Seedance 2.5 を使ってください。どちらのページもドラフト工程には対応していません。",
    "ネイティブ音声は映像と一緒に確認します。音声を切っても見積もりは下がりません。",
  ],
  faqTitle: "Seedance 2.5 Flash の質問",
  faqs: [
    [
      "Seedance 2.5 Flash は Seedance 2.5 と同じですか？",
      "Flash はその系列の 480p / 720p 枠です。カタログ価格は低く、1080p とドラフトはありません。Berryon の Seedance 2.5 は 480p、720p、1080p のテキスト動画を引き続き生成できます。",
    ],
    [
      "Seedance の API キーは必要ですか？",
      "不要です。ログインしてこのページで生成します。Berryon は公開 API を提供していません。",
    ],
    [
      "初期設定はいくらですか？",
      `送信前にジェネレーターが見積もりを出します。初期値は5秒、720p、16:9、ネイティブ音声オンです。新規登録で ${MARKETING_BILLING.signupBalance} の残高が付きます。`,
    ],
    [
      "参照画像や参照動画はアップロードできますか？",
      "このページではできません。Berryon の Flash は、公開中の Seedance 2.5 ページと同じくテキストから動画を作ります。参照、編集、延長はありません。",
    ],
    [
      "音声を切ると安くなりますか？",
      "なりません。見積もりは 480p か 720p と生成秒数のカタログ価格です。スイッチはネイティブ音声を付けるかどうかだけを決めます。",
    ],
    [
      "1080p はどこで生成できますか？",
      "1080p は Seedance 2.5 のページで生成できます。どちらのページも 4K やドラフト工程には対応していません。",
    ],
  ],
  relatedTitle: "関連する動画モデル",
  related: [
    ["Seedance 2.5", "/seedance-2-5"],
    ["AI動画ジェネレーター", "/ai-video-generator"],
    ["映画のショット", "/ai-film-generator"],
  ],
};

const ko: typeof en = {
  title: "Seedance 2.5 Flash AI 영상 생성기 | Berryon",
  description: `Berryon의 Seedance 2.5 Flash. 480p/720p 사운드 텍스트 영상, 4–30초. 1080p 없음. 기본 5초 720p는 한 편에 ${PRICES.seedance25FlashDefaultClip}입니다.`,
  h1: "Seedance 2.5 Flash AI 영상 생성기",
  eyebrow: "ByteDance · 480p / 720p",
  facts: "5초 · 720p · 16:9 · 네이티브 오디오",
  tryCta: "이 페이지에서 생성",
  intro:
    "Seedance 2.5 Flash는 Berryon에서 Seedance 2.5의 낮은 가격대인 480p와 720p입니다. 한 번은 네이티브 오디오가 있는 텍스트 영상 한 편입니다. 길이는 4–30초, 해상도는 480p 또는 720p, 비율은 21:9, 16:9, 4:3, 1:1, 3:4, 9:16 또는 자동입니다. 이 페이지는 참고 이미지, 영상, 오디오를 받지 않습니다. 1080p, 4K, 드래프트도 없습니다.",
  priceNote: `생성기의 숫자는 지금 제출할 설정의 가격입니다. 기본 5초 720p는 ${PRICES.seedance25FlashDefaultClip}입니다. 신규 계정은 가입 시 ${MARKETING_BILLING.signupBalance} 잔액을 받습니다. 네이티브 오디오는 견적에 포함되고, 꺼도 가격은 내려가지 않습니다.`,
  fullTier: "1080p가 필요하면 Seedance 2.5",
  source: "API 레퍼런스 ↗",
  promptLabel: "시작 프롬프트",
  workflowLabel: "작업 순서",
  workflowTitle: "브리프에서 720p 한 편으로",
  workflowSteps: [
    ["1. 한 쇼트를 쓴다", "대상, 동작 순서, 카메라, 소리를 적습니다."],
    [
      "2. 견적을 확인한다",
      "길이, 비율, 480p 또는 720p, 네이티브 오디오는 생성기에 있습니다. 가격을 확인하고 제출합니다.",
    ],
    ["3. 화면과 소리를 본다", "결과의 연속성을 확인한 뒤 다운로드합니다."],
  ],
  productionTitle: "짧은 쇼트의 프롬프트",
  productionBody:
    "대상과 장소, 동작 순서, 카메라와 연속성, 빛과 소리, 빼야 할 것 순서로 씁니다. 한 쇼트에는 이어지는 동작만 적게 둡니다. 생성기의 시작 문장은 빈 브리프이며, 공개된 샘플이 아닙니다.",
  limitsTitle: "Flash 제한",
  limits: [
    "해상도는 480p와 720p뿐입니다. 1080p, 2K, 4K는 거부됩니다.",
    "길이는 4초에서 30초 사이의 정수입니다. 이 페이지는 자동 길이를 보내지 않습니다.",
    "참고 이미지, 참고 영상, 참고 오디오, 첫·끝 프레임, 편집, 연장이 없습니다.",
    "드래프트 스위치는 없습니다. 1080p는 Seedance 2.5를 사용하세요. 두 페이지 모두 드래프트 워크플로를 제공하지 않습니다.",
    "네이티브 오디오는 화면과 함께 확인합니다. 오디오를 꺼도 견적은 줄지 않습니다.",
  ],
  faqTitle: "Seedance 2.5 Flash 질문",
  faqs: [
    [
      "Seedance 2.5 Flash는 Seedance 2.5와 같나요?",
      "Flash는 그 제품군의 480p / 720p 등급입니다. 목록 가격이 더 낮고 1080p와 드래프트가 없습니다. Berryon의 Seedance 2.5 페이지는 여전히 480p, 720p, 1080p 텍스트 영상을 만듭니다.",
    ],
    [
      "Seedance API 키가 필요한가요?",
      "아닙니다. 로그인한 뒤 이 페이지에서 생성합니다. Berryon은 공개 API를 제공하지 않습니다.",
    ],
    [
      "기본 생성은 얼마인가요?",
      `제출 전에 생성기가 견적을 보여 줍니다. 기본값은 5초, 720p, 16:9, 네이티브 오디오 켜짐입니다. 신규 계정은 가입 시 ${MARKETING_BILLING.signupBalance} 잔액을 받습니다.`,
    ],
    [
      "참고 이미지나 참고 영상을 올릴 수 있나요?",
      "이 페이지에서는 안 됩니다. Berryon의 Flash는 지금 공개된 Seedance 2.5 페이지와 같이 텍스트로 영상을 만듭니다. 참고, 편집, 연장은 없습니다.",
    ],
    [
      "오디오를 끄면 더 싸지나요?",
      "아닙니다. 견적은 선택한 480p 또는 720p와 생성 초의 목록 가격입니다. 스위치는 네이티브 오디오를 넣을지만 바꿉니다.",
    ],
    [
      "1080p는 어디에서 생성하나요?",
      "1080p는 Seedance 2.5 페이지에서 생성하세요. 두 페이지 모두 4K나 드래프트 워크플로를 제공하지 않습니다.",
    ],
  ],
  relatedTitle: "관련 영상 모델",
  related: [
    ["Seedance 2.5", "/seedance-2-5"],
    ["AI 영상 생성기", "/ai-video-generator"],
    ["영화 샷", "/ai-film-generator"],
  ],
};

const copies = { en, "zh-CN": zh, ja, ko } as const satisfies Record<MarketingLocale, typeof en>;

export const seedance25FlashPageLocales = [
  "en",
  "zh-CN",
  "ja",
  "ko",
] as const satisfies readonly MarketingLocale[];

export function getSeedance25FlashCopy(locale: MarketingLocale) {
  return copies[locale] ?? en;
}
