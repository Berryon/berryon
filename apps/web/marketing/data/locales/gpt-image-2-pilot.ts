import type { MarketingLocale } from "../../lib/i18n";
import type { GptImage2LookbookId } from "../gpt-image-2-lookbook";

type CardCopy = {
  title: string;
  alt: string;
  caption: string;
};

type SourceLink = {
  title: string;
  meta: string;
  href: string;
};

export type GptImage2EditorialCopy = {
  heroCaption: string;
  proofCaption: string;
  tryCta: string;
  promptEyebrow: string;
  promptTitle: string;
  promptBody: string;
  promptLanguage: string;
  copyPrompt: string;
  copied: string;
  cards: Record<GptImage2LookbookId, CardCopy>;
  tryEyebrow: string;
  tryTitle: string;
  tryBody: string;
  tryBoundary: string;
  freeTitle: string;
  overviewTitle: string;
  overviewBody: string;
  limitsTitle: string;
  faqTitle: string;
  sourcesTitle: string;
  sourcesBody: string;
  sources: SourceLink[];
  compareLabel: string;
  gpt25Label: string;
};

const officialSources = {
  model: "https://developers.openai.com/api/docs/models/gpt-image-2",
  guide: "https://developers.openai.com/api/docs/guides/image-generation",
  prompting:
    "https://developers.openai.com/cookbook/examples/multimodal/image-gen-models-prompting-guide",
} as const;

const enCards: GptImage2EditorialCopy["cards"] = {
  terrace: {
    title: "Terrace at golden hour",
    alt: "GPT Image 2 campaign still of a limestone terrace, a charcoal coat on a travertine chair, and a hand on the chair back",
    caption: "Late light, a coat left on the chair, and a hand at the edge. No lettering.",
  },
  window: {
    title: "Window lookbook",
    alt: "GPT Image 2 lookbook still of a person from behind in a camel coat at a tall steel window",
    caption: "The face stays turned away. One empty cup on the sill.",
  },
  stair: {
    title: "Travertine stair",
    alt: "GPT Image 2 still of a travertine stair, a navy coat on the rail, and a hand cropped at the wrist",
    caption: "Clerestory light on stone. The person is only a hand on the rail.",
  },
  colonnade: {
    title: "Blue-hour colonnade",
    alt: "GPT Image 2 vertical still of a stone colonnade at blue hour, with a coat hem and shoes walking away",
    caption: "A social crop. Wet stone, one lamp, and someone leaving the frame.",
  },
  pool: {
    title: "Rooftop pool edge",
    alt: "GPT Image 2 dusk still of a rooftop pool edge, a linen towel, a water glass, and a forearm on the coping",
    caption: "An elevated empty edge and one glass of water. Not a product packshot.",
  },
  atelier: {
    title: "Atelier north light",
    alt: "GPT Image 2 still of a linen coat on a dress form, with a hand pinning the shoulder",
    caption: "North light and a hand at the shoulder. No label.",
  },
  plate: {
    title: "Corridor plate",
    alt: "GPT Image 2 still of a limestone corridor with a small plate reading berryon.ai and a coat on a hook",
    caption:
      "The only still in this set with a berryon.ai plate. Proof the letters before you treat them as final type.",
  },
};

const zhCards: GptImage2EditorialCopy["cards"] = {
  terrace: {
    title: "黄昏露台",
    alt: "GPT Image 2 广告静帧：石灰岩露台、洞石椅上的炭灰大衣，以及搭在椅背上的手",
    caption: "晚光、留在椅上的大衣、画面边缘的一只手。没有文字。",
  },
  window: {
    title: "窗边画册",
    alt: "GPT Image 2 画册静帧：人背对镜头，驼色大衣，站在高大钢窗前",
    caption: "脸转向窗外。窗台上一个空杯。",
  },
  stair: {
    title: "洞石楼梯",
    alt: "GPT Image 2 静帧：洞石楼梯、扶手上的海军蓝大衣，以及只露出手腕的手",
    caption: "高窗的光打在石阶上。人只剩扶手上的一只手。",
  },
  colonnade: {
    title: "蓝调柱廊",
    alt: "GPT Image 2 竖幅静帧：蓝调时分的石柱廊，大衣下摆和鞋子正走开",
    caption: "社交竖幅。湿石、一盏灯、人正在离开画面。",
  },
  pool: {
    title: "屋顶泳池边",
    alt: "GPT Image 2 黄昏静帧：屋顶泳池边、亚麻巾、一杯水，以及搭在池沿的前臂",
    caption: "高处的空池沿和一杯水。不是商品白底图。",
  },
  atelier: {
    title: "北光工作室",
    alt: "GPT Image 2 静帧：人台上的亚麻大衣，一只手在肩部别针",
    caption: "北光，肩上一只手。没有品牌标。",
  },
  plate: {
    title: "走廊门牌",
    alt: "GPT Image 2 静帧：石灰岩走廊，小门牌上是 berryon.ai，钩上挂着大衣",
    caption: "这一组里只有这张有 berryon.ai 门牌。当成最终文字之前，请核对拼写。",
  },
};

const jaCards: GptImage2EditorialCopy["cards"] = {
  terrace: {
    title: "黄金色のテラス",
    alt: "石灰岩のテラス、トラバーチンの椅子にかけたチャコールのコート、椅子の背に置いた手の GPT Image 2 静止画",
    caption: "遅い光、残されたコート、端の手。文字なし。",
  },
  window: {
    title: "窓辺のルックブック",
    alt: "キャメルのコートで背を向け、高いスチール窓の前に立つ人物の GPT Image 2 静止画",
    caption: "顔は窓の外。窓辺に空のカップが一つ。",
  },
  stair: {
    title: "トラバーチンの階段",
    alt: "トラバーチンの階段、手すりにかけた紺のコート、手首で切れた手の GPT Image 2 静止画",
    caption: "高窓の光が石段に当たる。人物は手すりを持つ手だけ。",
  },
  colonnade: {
    title: "ブルーアワーの列柱",
    alt: "ブルーアワーの石の列柱、歩き去るコートの裾と靴の GPT Image 2 縦長静止画",
    caption: "縦のソーシャル枠。濡れた石、一つの灯、去っていく人。",
  },
  pool: {
    title: "屋上プールの縁",
    alt: "屋上プールの縁、リネンのタオル、水のグラス、縁に置いた前腕の GPT Image 2 夕景",
    caption: "高い場所の空いた縁と一杯の水。商品の白背景ではない。",
  },
  atelier: {
    title: "北光のアトリエ",
    alt: "トルソーのリネンコートと、肩を留める手の GPT Image 2 静止画",
    caption: "北光と肩の手。ラベルなし。",
  },
  plate: {
    title: "廊下のプレート",
    alt: "石灰岩の廊下、berryon.ai と読める小さなプレート、フックのコートの GPT Image 2 静止画",
    caption:
      "このセットで berryon.ai のプレートがあるのはこの一枚だけ。最終の文字として使う前に綴りを確認する。",
  },
};

const koCards: GptImage2EditorialCopy["cards"] = {
  terrace: {
    title: "골든아워 테라스",
    alt: "석회암 테라스, 트래버틴 의자의 차콜 코트, 등받이에 올린 손의 GPT Image 2 스틸",
    caption: "늦은 빛, 의자에 남은 코트, 가장자리의 손. 글자 없음.",
  },
  window: {
    title: "창가 룩북",
    alt: "카멜 코트를 입고 등을 보인 채 높은 스틸 창 앞에 선 GPT Image 2 스틸",
    caption: "얼굴은 창밖. 창턱에 빈 컵 하나.",
  },
  stair: {
    title: "트래버틴 계단",
    alt: "트래버틴 계단, 난간의 네이비 코트, 손목에서 잘린 손의 GPT Image 2 스틸",
    caption: "높은 창의 빛이 돌계단에 닿는다. 사람은 난간의 손뿐이다.",
  },
  colonnade: {
    title: "블루아워 열주",
    alt: "블루아워 돌 열주, 걸어 나가는 코트 자락과 신발의 GPT Image 2 세로 스틸",
    caption: "소셜 세로 프레임. 젖은 돌, 등 하나, 프레임을 떠나는 사람.",
  },
  pool: {
    title: "옥상 풀 가장자리",
    alt: "옥상 풀 가장자리, 리넨 타월, 물 잔, 코핑 위의 팔뚝이 있는 GPT Image 2 황혼 스틸",
    caption: "높은 곳의 빈 가장자리와 물 한 잔. 상품 팩샷이 아니다.",
  },
  atelier: {
    title: "북광 아틀리에",
    alt: "드레스폼의 리넨 코트와 어깨를 고정하는 손의 GPT Image 2 스틸",
    caption: "북광과 어깨의 손. 라벨 없음.",
  },
  plate: {
    title: "복도 플레이트",
    alt: "석회암 복도, berryon.ai 가 적힌 작은 플레이트, 갈고리의 코트가 있는 GPT Image 2 스틸",
    caption:
      "이 세트에서 berryon.ai 플레이트가 있는 스틸은 이 한 장이다. 최종 글자로 쓰기 전에 철자를 확인한다.",
  },
};

const enSources: SourceLink[] = [
  {
    title: "GPT Image 2 model reference",
    meta: "OpenAI API · model facts",
    href: officialSources.model,
  },
  {
    title: "Image generation guide",
    meta: "OpenAI API · sizes, formats, editing",
    href: officialSources.guide,
  },
  {
    title: "GPT Image prompting guide",
    meta: "OpenAI Cookbook · production briefs · 21 Apr 2026",
    href: officialSources.prompting,
  },
];

export const gptImage2EditorialCopy = {
  en: {
    heroCaption: "Seven GPT Image 2 stills. Open one to copy the prompt that made it.",
    proofCaption: "One run each. Not a success-rate claim.",
    tryCta: "Generate a still",
    promptEyebrow: "PROMPTS",
    promptTitle: "GPT Image 2 prompts",
    promptBody:
      "Each card is the brief that produced the still beside it. Copy it, then change the place, the light, or the garment.",
    promptLanguage: "The prompt is the English brief sent to the model.",
    copyPrompt: "Copy prompt",
    copied: "Copied",
    cards: enCards,
    tryEyebrow: "ON THIS PAGE",
    tryTitle: "Generate with GPT Image 2",
    tryBody:
      "Keep your own idea. Hover a style to preview it, then generate. The selected look is applied to your prompt.",
    tryBoundary:
      "This page runs one image at a time, at the quality you pick, across six common aspect ratios. The default is medium. Image edits, up to four outputs, and valid custom dimensions are on the canvas.",
    freeTitle: "Try GPT Image 2 free",
    overviewTitle: "What GPT Image 2 is good at",
    overviewBody:
      "OpenAI documents GPT Image 2 as text plus image in, image out, for builds where photorealism, compositing, or rendered type matter. These frames are campaign stills you can judge. They are not a finished art department.",
    limitsTitle: "Proof the result",
    faqTitle: "GPT Image 2 questions",
    sourcesTitle: "Read the model at the source",
    sourcesBody:
      "Model facts come from OpenAI. The stills above are Berryon runs of GPT Image 2, one prompt each.",
    sources: enSources,
    compareLabel: "GPT Image 2 vs Nano Banana 2",
    gpt25Label: "GPT Image 2.5 examples",
  },
  "zh-CN": {
    heroCaption: "七张 GPT Image 2 静帧。点开一张，复制生成它的提示词。",
    proofCaption: "每张各跑一次。不是成功率声明。",
    tryCta: "生成一张静帧",
    promptEyebrow: "提示词",
    promptTitle: "GPT Image 2 提示词",
    promptBody: "每张卡片上的文字就是旁边这张图的 brief。复制后，改地点、光线或衣服。",
    promptLanguage: "提示词是发给模型的英文 brief。",
    copyPrompt: "复制提示词",
    copied: "已复制",
    cards: zhCards,
    tryEyebrow: "就在本页",
    tryTitle: "用 GPT Image 2 生成",
    tryBody: "用你自己的想法。悬停风格看预览，再生成。所选风格会套到你的提示词上。",
    tryBoundary:
      "本页每次生成一张，质量由你选择，开放六个常用画幅。默认是中等质量。参考图编辑、最多四张输出和符合规则的自定义尺寸在画布里。",
    freeTitle: "免费试 GPT Image 2",
    overviewTitle: "GPT Image 2 擅长什么",
    overviewBody:
      "OpenAI 把 GPT Image 2 写成文字加图片输入、输出图片，适合写实、合成和画面里的文字。这些是可以判断的广告静帧，不是一支自动定稿的设计团队。",
    limitsTitle: "结果仍要校对",
    faqTitle: "关于 GPT Image 2",
    sourcesTitle: "模型说明看原文",
    sourcesBody: "模型事实来自 OpenAI。上面的静帧是 Berryon 用 GPT Image 2 各跑一次的结果。",
    sources: [
      {
        title: "GPT Image 2 模型资料",
        meta: "OpenAI API · 模型事实",
        href: officialSources.model,
      },
      {
        title: "图片生成指南",
        meta: "OpenAI API · 尺寸、格式与编辑",
        href: officialSources.guide,
      },
      {
        title: "GPT Image Prompt 指南",
        meta: "OpenAI Cookbook · 制作 brief · 2026 年 4 月 21 日",
        href: officialSources.prompting,
      },
    ],
    compareLabel: "GPT Image 2 对比 Nano Banana 2",
    gpt25Label: "GPT Image 2.5 示例",
  },
  ja: {
    heroCaption: "GPT Image 2 の静止画 7 枚。開くと、その画像を作ったプロンプトをコピーできます。",
    proofCaption: "各 1 回。成功率の主張ではありません。",
    tryCta: "静止画を生成",
    promptEyebrow: "プロンプト",
    promptTitle: "GPT Image 2 プロンプト",
    promptBody:
      "各カードの文章が、隣の静止画を作った brief です。コピーして、場所、光、衣服を変えてください。",
    promptLanguage: "プロンプトはモデルに送った英語の brief です。",
    copyPrompt: "プロンプトをコピー",
    copied: "コピーしました",
    cards: jaCards,
    tryEyebrow: "このページで",
    tryTitle: "GPT Image 2 で生成",
    tryBody:
      "自分のアイデアのまま。スタイルにホバーしてプレビューし、生成します。選んだ見た目がプロンプトに足されます。",
    tryBoundary:
      "このページは 1 回に 1 枚、選んだ品質、6 つの一般的な比率です。初期値は medium。参照画像の編集、最大 4 枚、規則内のカスタムサイズはキャンバスにあります。",
    freeTitle: "GPT Image 2 を無料で試す",
    overviewTitle: "GPT Image 2 が得意なこと",
    overviewBody:
      "OpenAI は GPT Image 2 を、テキストと画像を入力して画像を返すモデルとして記載しています。写実、合成、画像内の文字が重要なときに向きます。これらは判断できるキャンペーン静止画であり、完成したデザイン部門ではありません。",
    limitsTitle: "結果は確認する",
    faqTitle: "GPT Image 2 について",
    sourcesTitle: "モデルの出典",
    sourcesBody:
      "モデルの事実は OpenAI の資料です。上の静止画は Berryon で GPT Image 2 を各 1 回実行したものです。",
    sources: [
      {
        title: "GPT Image 2 モデル資料",
        meta: "OpenAI API · モデルの事実",
        href: officialSources.model,
      },
      {
        title: "画像生成ガイド",
        meta: "OpenAI API · サイズ、形式、編集",
        href: officialSources.guide,
      },
      {
        title: "GPT Image Prompt ガイド",
        meta: "OpenAI Cookbook · 制作 brief · 2026年4月21日",
        href: officialSources.prompting,
      },
    ],
    compareLabel: "GPT Image 2 と Nano Banana 2",
    gpt25Label: "GPT Image 2.5 の作例",
  },
  ko: {
    heroCaption: "GPT Image 2 스틸 일곱 장. 열면 그 이미지를 만든 프롬프트를 복사할 수 있습니다.",
    proofCaption: "각 한 번. 성공률 주장이 아닙니다.",
    tryCta: "스틸 생성",
    promptEyebrow: "프롬프트",
    promptTitle: "GPT Image 2 프롬프트",
    promptBody: "각 카드의 문장이 옆 스틸을 만든 brief입니다. 복사한 뒤 장소, 빛, 옷을 바꾸세요.",
    promptLanguage: "프롬프트는 모델에 보낸 영어 brief입니다.",
    copyPrompt: "프롬프트 복사",
    copied: "복사함",
    cards: koCards,
    tryEyebrow: "이 페이지에서",
    tryTitle: "GPT Image 2로 생성",
    tryBody:
      "자기 아이디어를 유지하세요. 스타일에 마우스를 올려 미리 본 뒤 생성합니다. 고른 느낌이 프롬프트에 적용됩니다.",
    tryBoundary:
      "이 페이지는 한 번에 한 장, 선택한 품질, 여섯 가지 흔한 비율입니다. 기본값은 medium입니다. 참조 이미지 편집, 최대 네 장, 규칙에 맞는 사용자 크기는 캔버스에 있습니다.",
    freeTitle: "GPT Image 2 무료로 시험",
    overviewTitle: "GPT Image 2가 잘하는 일",
    overviewBody:
      "OpenAI는 GPT Image 2를 텍스트와 이미지를 넣어 이미지를 돌려주는 모델로 적습니다. 사실감, 합성, 화면 속 글자가 중요할 때 맞습니다. 이 프레임은 판단할 수 있는 캠페인 스틸이며, 완성된 디자인 부서가 아닙니다.",
    limitsTitle: "결과는 교정한다",
    faqTitle: "GPT Image 2 질문",
    sourcesTitle: "모델 출처",
    sourcesBody:
      "모델 사실은 OpenAI 자료입니다. 위 스틸은 Berryon에서 GPT Image 2를 각 한 번 실행한 결과입니다.",
    sources: [
      {
        title: "GPT Image 2 모델 자료",
        meta: "OpenAI API · 모델 사실",
        href: officialSources.model,
      },
      {
        title: "이미지 생성 가이드",
        meta: "OpenAI API · 크기, 형식, 편집",
        href: officialSources.guide,
      },
      {
        title: "GPT Image 프롬프트 가이드",
        meta: "OpenAI Cookbook · 제작 brief · 2026년 4월 21일",
        href: officialSources.prompting,
      },
    ],
    compareLabel: "GPT Image 2와 Nano Banana 2",
    gpt25Label: "GPT Image 2.5 예시",
  },
} satisfies Record<MarketingLocale, GptImage2EditorialCopy>;
