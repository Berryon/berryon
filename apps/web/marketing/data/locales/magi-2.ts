import type { MarketingLocale } from "../../lib/i18n";
import { MARKETING_PRICES as PRICES } from "../../lib/marketing-price";

type Magi2Copy = {
  title: string;
  description: string;
  h1: string;
  eyebrow: string;
  facts: string;
  lede: string;
  canvasCta: string;
  onPageCta: string;
  officialTitle: string;
  officialBody: string;
  officialAttribution: string;
  generator: {
    audio: string;
    audioNote: string;
    continueCanvas: string;
    duration: string;
    firstFrame: string;
    generatorTitle: string;
    lastFrame: string;
    mode: string;
    modes: { text: string; image: string; reference: string };
    prompt: string;
    promptPlaceholder: string;
    ratio: string;
    referenceAudio: string;
    referenceImage: string;
    referenceNote: string;
    referenceVideo: string;
    remove: string;
    resolution: string;
    seconds: string;
  };
  brandPrompt: string;
  limitsTitle: string;
  limits: readonly string[];
  faqTitle: string;
  faqs: readonly (readonly [string, string])[];
  relatedTitle: string;
  related: readonly (readonly [string, string])[];
  sourcesTitle: string;
  sources: readonly string[];
};

const limits = {
  en: [
    "Text to video, a first frame with an optional last frame, or reference mode.",
    "Reference mode: up to 10 images, 5 videos, and 5 audio clips. Each clip is 2–30 seconds, and each media type totals at most 30 seconds.",
    "Duration is a whole number from 4 to 30 seconds. The default is 5. Output is 1080p only.",
    "Text and reference modes use 16:9, 9:16, 1:1, 4:3, 3:4, or 21:9. Image-to-video drops 21:9; auto follows the first frame.",
    "Sound is on by default and can be turned off. The price does not change.",
    `Gold list price is ${PRICES.magi2PerSecond} per output second. A 5 second clip is ${PRICES.magi2Clip5s}. References do not add a fee.`,
  ],
  "zh-CN": [
    "文生视频、首帧加可选尾帧，或参考模式。",
    "参考模式最多 10 张图、5 段视频和 5 段音频。每段 2–30 秒，同一类素材合计不超过 30 秒。",
    "时长为 4–30 的整数秒，默认 5 秒。输出只有 1080p。",
    "文生和参考模式支持 16:9、9:16、1:1、4:3、3:4、21:9。图生视频不支持 21:9，选 auto 会跟随首帧。",
    "声音默认打开，可以关掉，价格不变。",
    `Gold 牌价为每输出秒 ${PRICES.magi2PerSecond}。5 秒成片是 ${PRICES.magi2Clip5s}。参考素材不加价。`,
  ],
  ja: [
    "テキスト、最初のフレームと任意の最後のフレーム、または参照モード。",
    "参照は画像 10 枚、動画 5 本、音声 5 本まで。各クリップは 2–30 秒、種類ごとの合計は 30 秒まで。",
    "長さは 4–30 秒の整数。初期値は 5 秒。出力は 1080p のみ。",
    "テキストと参照は 16:9、9:16、1:1、4:3、3:4、21:9。画像から動画は 21:9 不可。auto は最初のフレームに従う。",
    "音声は初期状態でオン。オフにしても料金は同じ。",
    `Gold 価格は出力 1 秒 ${PRICES.magi2PerSecond}。5 秒は ${PRICES.magi2Clip5s}。参照の追加料金はない。`,
  ],
  ko: [
    "텍스트, 첫 프레임과 선택적 마지막 프레임, 또는 레퍼런스 모드.",
    "레퍼런스는 이미지 10장, 동영상 5개, 오디오 5개까지. 각 클립은 2–30초, 종류별 합계는 30초 이하.",
    "길이는 4–30초의 정수. 기본값은 5초. 출력은 1080p만.",
    "텍스트와 레퍼런스는 16:9, 9:16, 1:1, 4:3, 3:4, 21:9. 이미지-투-비디오는 21:9가 없고 auto는 첫 프레임을 따른다.",
    "소리는 기본으로 켜져 있고 꺼도 가격은 같다.",
    `Gold 가격은 출력 1초 ${PRICES.magi2PerSecond}. 5초는 ${PRICES.magi2Clip5s}. 레퍼런스 추가는 없다.`,
  ],
} as const;

function page(locale: MarketingLocale, text: Omit<Magi2Copy, "limits">): Magi2Copy {
  return { ...text, limits: limits[locale] };
}

const en = page("en", {
  title: "1080p video with native sound: MAGI-2 | Berryon",
  description: `Generate MAGI-2 on Berryon: 4–30 second 1080p clips with native audio. Text, first and last frames, or references. ${PRICES.magi2PerSecond} per second, ${PRICES.magi2Clip5s} for 5 seconds.`,
  h1: "MAGI-2",
  eyebrow: "Sand.ai · announced 24 November 2026",
  facts: "480B total · about 28B active · 1080p · 25 fps · 4–30s",
  lede: "MAGI-2 is Sand.ai’s flagship video model, distinct from the August 2026 MAGI-2 Preview. Berryon runs the APIMart model id magi-2: text to video, a first frame with an optional last frame, or multimodal references. This page submits that model.",
  canvasCta: "Open MAGI-2 on the canvas",
  onPageCta: "Generate on this page",
  officialTitle: "Official Sand.ai examples",
  officialBody:
    "These two clips are Sand.ai’s published MAGI-2 showcases, Through Five Art Styles and Into the Giant Flower World. They are not Berryon generations.",
  officialAttribution: "Official Sand.ai / MAGI-2 example. Not generated on Berryon.",
  generator: {
    audio: "Native audio",
    audioNote: "On by default. Turning it off does not change the price.",
    continueCanvas: "Continue on canvas",
    duration: "Duration",
    firstFrame: "First frame",
    generatorTitle: "Generate MAGI-2",
    lastFrame: "Last frame, optional",
    mode: "Mode",
    modes: { text: "Text", image: "First frame", reference: "References" },
    prompt: "Prompt",
    promptPlaceholder: "Describe the shot, motion, camera, and sound.",
    ratio: "Aspect ratio",
    referenceAudio: "Reference audio",
    referenceImage: "Reference images",
    referenceNote:
      "Up to 10 images, 5 videos, and 5 audio clips. Each clip is 2–30 seconds and each type totals at most 30 seconds. Reference video guides the shot; it is not spliced in. Reference audio is not kept verbatim.",
    referenceVideo: "Reference videos",
    remove: "Remove",
    resolution: "Resolution",
    seconds: "s",
  },
  brandPrompt:
    "A red paper boat drifts along a gutter on a rainy night. Macro shot, gentle rain, no titles.",
  limitsTitle: "What Berryon can run",
  faqTitle: "Questions",
  faqs: [
    [
      "What is MAGI-2?",
      "Sand.ai announced MAGI-2 on 24 November 2026. It is the 480 billion parameter flagship, with about 28 billion active parameters, and it is distinct from the August 2026 MAGI-2 Preview of about 114 billion total and 6 billion active parameters. Sand.ai reports pre-training data of about 4 trillion tokens and a 4-task average Elo of 1150.3 on Artificial Analysis Video Arena v2.1, up 151.8 from the preview.",
    ],
    [
      "Which model id does Berryon call?",
      "magi-2. Not magi-2.0 and not sand/magi-2. APIMart accepts POST /v1/videos/generations and the result is read from GET /v1/tasks/{task_id}.",
    ],
    [
      "Can I edit, extend, or set intermediate keyframes?",
      "No. The Sand.ai post describes timeline and shot-cut control and targeted editing. APIMart does not support video editing, extension, or intermediate keyframes, and Berryon does not offer them. Reference video guides a new generation rather than being spliced in, and reference audio is not preserved verbatim.",
    ],
    [
      "How much does a clip cost?",
      `Berryon charges the Gold list price of ${PRICES.magi2PerSecond} per output second. A 5 second clip is ${PRICES.magi2Clip5s} and a 30 second clip is ${PRICES.magi2Clip30s}. References and the audio toggle do not add a surcharge. Rejected submissions are not charged. Failed tasks are fully refunded.`,
    ],
    [
      "How long should I wait?",
      "APIMart says not to abandon a task after a fixed generation time. Berryon checks the task on the same renewable two-minute lease as other APIMart video models, and waits 20 minutes before it refunds the charge. A verified late result can still be delivered within 24 hours.",
    ],
  ],
  relatedTitle: "Other video models",
  related: [
    ["Seedance 2.5", "/seedance-2-5"],
    ["MiniMax H3", "/minimax-h3"],
    ["Grok Imagine Video", "/grok-imagine-video"],
  ],
  sourcesTitle: "Sources",
  sources: ["Sand.ai, MAGI-2 announcement", "Sand.ai, MAGI-2 Preview", "APIMart, magi-2"],
});

const zh = page("zh-CN", {
  title: "原生有声 1080p 视频：MAGI-2 | Berryon",
  description: `在 Berryon 生成 MAGI-2：4–30 秒 1080p，原生音频。支持文生、首尾帧和参考。每秒 ${PRICES.magi2PerSecond}，5 秒 ${PRICES.magi2Clip5s}。`,
  h1: "MAGI-2",
  eyebrow: "Sand.ai · 2026 年 11 月 24 日发布",
  facts: "总参数 480B · 激活约 28B · 1080p · 25 fps · 4–30 秒",
  lede: "MAGI-2 是 Sand.ai 的旗舰视频模型，不同于 2026 年 8 月的 MAGI-2 Preview。Berryon 调用的是 APIMart 模型 id magi-2：文生视频、首帧加可选尾帧，或多模态参考。在这个页面可以直接提交该模型的生成任务。",
  canvasCta: "在画布打开 MAGI-2",
  onPageCta: "在本页生成",
  officialTitle: "Sand.ai 官方示例",
  officialBody:
    "下面两段是 Sand.ai 发布的 MAGI-2 展示：Through Five Art Styles 和 Into the Giant Flower World。它们不是 Berryon 生成的。",
  officialAttribution: "Sand.ai / MAGI-2 官方示例，不是 Berryon 生成结果。",
  generator: {
    audio: "原生音频",
    audioNote: "默认打开。关掉不会改变价格。",
    continueCanvas: "在画布继续",
    duration: "时长",
    firstFrame: "首帧",
    generatorTitle: "生成 MAGI-2",
    lastFrame: "尾帧，可选",
    mode: "模式",
    modes: { text: "文生", image: "首帧", reference: "参考" },
    prompt: "提示词",
    promptPlaceholder: "写清画面、动作、镜头和声音。",
    ratio: "画幅",
    referenceAudio: "参考音频",
    referenceImage: "参考图",
    referenceNote:
      "最多 10 张图、5 段视频、5 段音频。每段 2–30 秒，同一类合计不超过 30 秒。参考视频只引导生成，不会被拼进成片。参考音频不会原样保留。",
    referenceVideo: "参考视频",
    remove: "移除",
    resolution: "分辨率",
    seconds: "秒",
  },
  brandPrompt: "雨夜，一艘红纸船沿着排水沟漂流。微距，轻雨声，不要字幕。",
  limitsTitle: "Berryon 实际能跑的范围",
  faqTitle: "问题",
  faqs: [
    [
      "MAGI-2 是什么？",
      "Sand.ai 于 2026 年 11 月 24 日发布 MAGI-2。它是总参数 480B、激活约 28B 的旗舰，不同于 2026 年 8 月约 114B 总参数、约 6B 激活的 MAGI-2 Preview。Sand.ai 写明预训练数据约 4T tokens，并给出 Artificial Analysis Video Arena v2.1 四任务平均 Elo 1150.3，比 Preview 高 151.8。",
    ],
    [
      "Berryon 调用的模型 id 是什么？",
      "magi-2。不是 magi-2.0，也不是 sand/magi-2。APIMart 接受 POST /v1/videos/generations，结果用 GET /v1/tasks/{task_id} 读取。",
    ],
    [
      "能编辑、延长或设置中间关键帧吗？",
      "不能。Sand.ai 的文章写了时间线和切镜控制，以及定向编辑。APIMart 不支持视频编辑、延长或中间关键帧，Berryon 也不提供。参考视频只引导新生成，不会被拼接进去；参考音频也不会原样保留。",
    ],
    [
      "怎么计价？",
      `Berryon 按 Gold 牌价每输出秒 ${PRICES.magi2PerSecond} 收费。5 秒的成片是 ${PRICES.magi2Clip5s}，30 秒是 ${PRICES.magi2Clip30s}。参考和音频开关都不加价。被拒绝的提交不扣费。失败任务全额退还。`,
    ],
    [
      "要等多久？",
      "APIMart 要求不要在固定生成时间后放弃任务。Berryon 沿用其他 APIMart 视频模型的可续期两分钟租约，并在 20 分钟后才做客户侧交付退款，与这条视频通道一致。24 小时内核实到的迟到结果仍会交付。",
    ],
  ],
  relatedTitle: "其他视频模型",
  related: [
    ["Seedance 2.5", "/seedance-2-5"],
    ["MiniMax H3", "/minimax-h3"],
    ["Grok Imagine Video", "/grok-imagine-video"],
  ],
  sourcesTitle: "来源",
  sources: ["Sand.ai，MAGI-2 发布", "Sand.ai，MAGI-2 Preview", "APIMart，magi-2"],
});

const ja = page("ja", {
  title: "ネイティブ音声つき 1080p：MAGI-2 | Berryon",
  description: `Berryon で MAGI-2 を生成。4–30 秒、1080p、ネイティブ音声。テキスト、最初と最後のフレーム、参照。1 秒 ${PRICES.magi2PerSecond}、5 秒は ${PRICES.magi2Clip5s}。`,
  h1: "MAGI-2",
  eyebrow: "Sand.ai · 2026年11月24日発表",
  facts: "総パラメータ 480B · 活性約 28B · 1080p · 25 fps · 4–30秒",
  lede: "MAGI-2 は Sand.ai のフラッグシップで、2026年8月の MAGI-2 Preview とは別のモデルです。Berryon が呼ぶ id は magi-2。テキスト、最初のフレームと任意の最後のフレーム、または参照です。このページはそのモデルを送信します。",
  canvasCta: "キャンバスで MAGI-2 を開く",
  onPageCta: "このページで生成",
  officialTitle: "Sand.ai の公式例",
  officialBody:
    "この2本は Sand.ai が公開した MAGI-2 の例、Through Five Art Styles と Into the Giant Flower World です。Berryon の生成結果ではありません。",
  officialAttribution: "Sand.ai / MAGI-2 の公式例。Berryon では生成していません。",
  generator: {
    audio: "ネイティブ音声",
    audioNote: "初期値はオン。オフにしても料金は変わりません。",
    continueCanvas: "キャンバスで続ける",
    duration: "長さ",
    firstFrame: "最初のフレーム",
    generatorTitle: "MAGI-2 を生成",
    lastFrame: "最後のフレーム（任意）",
    mode: "モード",
    modes: { text: "テキスト", image: "最初のフレーム", reference: "参照" },
    prompt: "プロンプト",
    promptPlaceholder: "画、動き、カメラ、音を書く。",
    ratio: "アスペクト比",
    referenceAudio: "参照音声",
    referenceImage: "参照画像",
    referenceNote:
      "画像 10 枚、動画 5 本、音声 5 本まで。各クリップは 2–30 秒、種類ごとの合計は 30 秒まで。参照動画は生成を導くだけで、つなぎ込まれません。参照音声は原文のまま残りません。",
    referenceVideo: "参照動画",
    remove: "削除",
    resolution: "解像度",
    seconds: "秒",
  },
  brandPrompt: "雨の夜、赤い紙の舟が側溝を流れる。マクロ、静かな雨音、字幕なし。",
  limitsTitle: "Berryon で実行できる範囲",
  faqTitle: "質問",
  faqs: [
    [
      "MAGI-2 とは？",
      "Sand.ai は 2026年11月24日に MAGI-2 を発表しました。総パラメータ 480B、活性約 28B のフラッグシップで、2026年8月の約 114B / 活性約 6B の MAGI-2 Preview とは別です。Sand.ai は事前学習データを約 4T トークンとし、Artificial Analysis Video Arena v2.1 の 4 タスク平均 Elo を 1150.3、Preview から +151.8 と書いています。",
    ],
    [
      "Berryon が呼ぶモデル id は？",
      "magi-2 です。magi-2.0 でも sand/magi-2 でもありません。APIMart は POST /v1/videos/generations を受け、結果は GET /v1/tasks/{task_id} で読みます。",
    ],
    [
      "編集、延長、中間キーフレームはできますか？",
      "できません。Sand.ai の記事はタイムラインとカット制御、対象を絞った編集に触れています。APIMart は動画編集、延長、中間キーフレームをサポートせず、Berryon も提供しません。参照動画は新しい生成を導くだけでつなぎ込まれず、参照音声も原文のまま残りません。",
    ],
    [
      "料金は？",
      `Berryon は Gold 価格の出力 1 秒 ${PRICES.magi2PerSecond} で課金します。5 秒のクリップは ${PRICES.magi2Clip5s}、30 秒は ${PRICES.magi2Clip30s} です。参照と音声スイッチに追加料金はありません。拒否された送信は課金されず、失敗したタスクは全額返金されます。`,
    ],
    [
      "どれくらい待てばよいですか？",
      "APIMart は決まった生成時間でタスクを捨てないよう求めています。Berryon は他の APIMart 動画と同じ更新可能な 2 分リースを使い、その動画レーンに合わせて 20 分後に顧客側の返金期限を置きます。24 時間以内に確認できた遅延結果は届きます。",
    ],
  ],
  relatedTitle: "他の動画モデル",
  related: [
    ["Seedance 2.5", "/seedance-2-5"],
    ["MiniMax H3", "/minimax-h3"],
    ["Grok Imagine Video", "/grok-imagine-video"],
  ],
  sourcesTitle: "出典",
  sources: ["Sand.ai、MAGI-2 発表", "Sand.ai、MAGI-2 Preview", "APIMart、magi-2"],
});

const ko = page("ko", {
  title: "네이티브 사운드 1080p: MAGI-2 | Berryon",
  description: `Berryon에서 MAGI-2를 생성합니다. 4–30초, 1080p, 네이티브 오디오. 텍스트, 첫·끝 프레임, 레퍼런스. 초당 ${PRICES.magi2PerSecond}, 5초는 ${PRICES.magi2Clip5s}.`,
  h1: "MAGI-2",
  eyebrow: "Sand.ai · 2026년 11월 24일 발표",
  facts: "총 480B · 활성 약 28B · 1080p · 25 fps · 4–30초",
  lede: "MAGI-2는 Sand.ai의 플래그십이며 2026년 8월 MAGI-2 Preview와 다른 모델입니다. Berryon이 호출하는 id는 magi-2입니다. 텍스트, 첫 프레임과 선택적 마지막 프레임, 또는 레퍼런스입니다. 이 페이지는 그 모델을 제출합니다.",
  canvasCta: "캔버스에서 MAGI-2 열기",
  onPageCta: "이 페이지에서 생성",
  officialTitle: "Sand.ai 공식 예시",
  officialBody:
    "아래 두 클립은 Sand.ai가 공개한 MAGI-2 예시, Through Five Art Styles와 Into the Giant Flower World입니다. Berryon 생성 결과가 아닙니다.",
  officialAttribution: "Sand.ai / MAGI-2 공식 예시. Berryon에서 생성하지 않았습니다.",
  generator: {
    audio: "네이티브 오디오",
    audioNote: "기본값은 켜짐. 꺼도 가격은 변하지 않습니다.",
    continueCanvas: "캔버스에서 계속",
    duration: "길이",
    firstFrame: "첫 프레임",
    generatorTitle: "MAGI-2 생성",
    lastFrame: "마지막 프레임, 선택",
    mode: "모드",
    modes: { text: "텍스트", image: "첫 프레임", reference: "레퍼런스" },
    prompt: "프롬프트",
    promptPlaceholder: "화면, 움직임, 카메라, 소리를 적으세요.",
    ratio: "화면 비율",
    referenceAudio: "레퍼런스 오디오",
    referenceImage: "레퍼런스 이미지",
    referenceNote:
      "이미지 10장, 동영상 5개, 오디오 5개까지. 각 클립은 2–30초, 종류별 합계는 30초 이하. 레퍼런스 동영상은 생성을 안내할 뿐 이어 붙이지 않습니다. 레퍼런스 오디오는 원문 그대로 남지 않습니다.",
    referenceVideo: "레퍼런스 동영상",
    remove: "제거",
    resolution: "해상도",
    seconds: "초",
  },
  brandPrompt: "비 오는 밤, 빨간 종이배가 배수로를 따라 떠간다. 매크로, 잔잔한 빗소리, 자막 없음.",
  limitsTitle: "Berryon에서 실행되는 범위",
  faqTitle: "질문",
  faqs: [
    [
      "MAGI-2가 무엇인가요?",
      "Sand.ai는 2026년 11월 24일 MAGI-2를 발표했습니다. 총 480B, 활성 약 28B인 플래그십이며, 2026년 8월 약 114B / 활성 약 6B인 MAGI-2 Preview와 다릅니다. Sand.ai는 사전학습 데이터를 약 4T 토큰으로, Artificial Analysis Video Arena v2.1 4개 과제 평균 Elo를 1150.3, Preview 대비 +151.8이라고 적습니다.",
    ],
    [
      "Berryon이 호출하는 모델 id는?",
      "magi-2입니다. magi-2.0이나 sand/magi-2가 아닙니다. APIMart는 POST /v1/videos/generations를 받고, 결과는 GET /v1/tasks/{task_id}로 읽습니다.",
    ],
    [
      "편집, 연장, 중간 키프레임이 되나요?",
      "되지 않습니다. Sand.ai 글은 타임라인과 샷 컷 제어, 지정 편집을 말합니다. APIMart는 동영상 편집, 연장, 중간 키프레임을 지원하지 않고 Berryon도 제공하지 않습니다. 레퍼런스 동영상은 새 생성을 안내할 뿐 이어 붙이지 않으며, 레퍼런스 오디오도 원문 그대로 남지 않습니다.",
    ],
    [
      "가격은?",
      `Berryon은 Gold 가격인 출력 1초 ${PRICES.magi2PerSecond}로 청구합니다. 5초 클립은 ${PRICES.magi2Clip5s}, 30초는 ${PRICES.magi2Clip30s}입니다. 레퍼런스와 오디오 스위치는 추가 요금이 없습니다. 거절된 제출은 청구되지 않고, 실패한 작업은 전액 환불됩니다.`,
    ],
    [
      "얼마나 기다려야 하나요?",
      "APIMart는 고정된 생성 시간 뒤에 작업을 버리지 말라고 합니다. Berryon은 다른 APIMart 동영상과 같은 갱신 가능한 2분 임대를 쓰고, 그 동영상 레인에 맞춰 20분 뒤에 고객 전달 환불 시한을 둡니다. 24시간 안에 확인된 늦은 결과는 전달됩니다.",
    ],
  ],
  relatedTitle: "다른 비디오 모델",
  related: [
    ["Seedance 2.5", "/seedance-2-5"],
    ["MiniMax H3", "/minimax-h3"],
    ["Grok Imagine Video", "/grok-imagine-video"],
  ],
  sourcesTitle: "출처",
  sources: ["Sand.ai, MAGI-2 발표", "Sand.ai, MAGI-2 Preview", "APIMart, magi-2"],
});

const copies = { en, "zh-CN": zh, ja, ko } as const;

export function getMagi2Copy(locale: MarketingLocale): Magi2Copy {
  return copies[locale];
}
