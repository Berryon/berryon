import type { MarketingLocale } from "../lib/i18n";

export const designCollectionCopy = {
  en: {
    title: "Find your look. Make it yours.",
    relatedTitle: "Try another style",
    body: "Turn your photos into character art, printed pixels, editorial posters or a dreamlike scene.",
    local: "Free · in your browser",
    ai: "AI · credits required",
    action: "Make this with your photo",
    all: "Explore all styles",
  },
  "zh-CN": {
    title: "找到喜欢的效果，做成你的作品。",
    relatedTitle: "试试其他风格",
    body: "把照片变成字符画、像素印刷、设计海报，或一个发光的梦境。",
    local: "免费 · 浏览器内制作",
    ai: "AI 生成 · 消耗积分",
    action: "用我的照片制作",
    all: "查看全部风格",
  },
  ja: {
    title: "好きな表現を、自分の作品に。",
    relatedTitle: "別のスタイルを試す",
    body: "写真から文字アート、ピクセル、ポスター、夢のような情景を作れます。",
    local: "無料 · ブラウザ内で作成",
    ai: "AI生成 · クレジットが必要",
    action: "自分の写真で作る",
    all: "すべてのスタイルを見る",
  },
  ko: {
    title: "마음에 드는 표현을 내 작품으로.",
    relatedTitle: "다른 스타일도 시도해 보세요",
    body: "사진으로 문자 아트, 픽셀, 디자인 포스터, 몽환적인 장면을 만들어보세요.",
    local: "무료 · 브라우저에서 제작",
    ai: "AI 생성 · 크레딧 필요",
    action: "내 사진으로 만들기",
    all: "모든 스타일 보기",
  },
} satisfies Record<MarketingLocale, Record<string, string>>;

export const designStyleCollection = [
  {
    id: "ascii",
    route: "/ascii-art-generator",
    kind: "local",
    beforeSrc: "/design-tools/ascii-source.webp",
    afterSrc: "/design-tools/ascii-result.webp",
    position: "50% 50%",
    copy: {
      en: [
        "ASCII character art",
        "Rebuild light and shadow with tiny characters. Export an image or plain text.",
      ],
      "zh-CN": ["ASCII 字符艺术", "用微小字符重组明暗，导出图片或纯文本。"],
      ja: ["ASCII文字アート", "小さな文字で明暗を描き直し、画像やテキストとして保存。"],
      ko: ["ASCII 문자 아트", "작은 문자로 명암을 다시 그리고 이미지나 텍스트로 저장해요."],
    },
  },
  {
    id: "dither",
    route: "/image-dithering",
    kind: "local",
    beforeSrc: "/design-tools/dither-source.webp",
    afterSrc: "/design-tools/dither-result.webp",
    position: "50% 50%",
    copy: {
      en: [
        "Pixel dithering",
        "Two colors and a field of pixels turn a photograph into a digital print.",
      ],
      "zh-CN": ["像素抖动", "用双色与像素颗粒，把照片印成复古数码画面。"],
      ja: ["ピクセルディザリング", "2色とピクセルの粒で写真をレトロなデジタルプリントに。"],
      ko: ["픽셀 디더링", "두 가지 색과 픽셀 입자로 사진을 레트로 디지털 프린트로."],
    },
  },
  {
    id: "swiss",
    route: "/swiss-poster-maker",
    kind: "local",
    beforeSrc: "/design-tools/swiss-source.webp",
    afterSrc: "/design-tools/swiss-result.webp",
    position: "50% 50%",
    copy: {
      en: [
        "Swiss graphic poster",
        "Your photo and words, composed with clear type, a grid and generous space.",
      ],
      "zh-CN": ["国际主义海报", "把照片与自己的文字，排成有网格、有留白的设计海报。"],
      ja: ["スイススタイルのポスター", "写真と言葉を、明快な文字、グリッド、余白で構成。"],
      ko: ["스위스 스타일 포스터", "사진과 문구를 명확한 타이포그래피, 그리드, 여백으로 구성해요."],
    },
  },
  {
    id: "brutalist",
    route: "/brutalist-poster-maker",
    kind: "local",
    beforeSrc: "/design-tools/brutalist-source.webp",
    afterSrc: "/design-tools/brutalist-result.webp",
    position: "50% 50%",
    copy: {
      en: [
        "Brutalist poster",
        "Bold type, a sharp accent and a high-contrast photograph. All your own words.",
      ],
      "zh-CN": ["粗野主义海报", "大字、强烈强调色与高对比照片，文字由你来定。"],
      ja: [
        "ブルータリストポスター",
        "大胆な文字、強い差し色、高コントラストの写真。言葉は自由に。",
      ],
      ko: ["브루탈리즘 포스터", "굵은 글자, 강렬한 포인트 컬러, 고대비 사진에 내 문구를 넣어요."],
    },
  },
  {
    id: "dreamcore",
    route: "/ai-dreamcore-generator",
    kind: "ai",
    beforeSrc: "/design-tools/dreamcore-film-flower-field-source.webp",
    afterSrc: "/design-tools/dreamcore-film-flower-field-result.webp",
    position: "50% 50%",
    copy: {
      en: ["Film dreamcore", "A faded pastel film photo with one quiet, impossible detail."],
      "zh-CN": ["胶片梦核", "褪色粉彩胶片里，多出一个安静而不可能的细节。"],
      ja: [
        "フィルム・ドリームコア",
        "色あせたパステルのフィルム写真に、静かでありえない一つの景色を。",
      ],
      ko: ["필름 드림코어", "바랜 파스텔 필름 사진 속에 조용하고 불가능한 장면 하나를."],
    },
  },
  {
    id: "fauvism",
    route: "/ai-fauvism-generator",
    kind: "ai",
    beforeSrc: "/design-tools/fauvism-source.webp",
    afterSrc: "/design-tools/fauvism-result.webp",
    position: "50% 50%",
    copy: {
      en: [
        "Fauvist color",
        "Expressive brushwork and unexpected colors give your photo a painted voice.",
      ],
      "zh-CN": ["新野兽派色彩", "用大胆撞色与自由笔触，把照片画成有情绪的作品。"],
      ja: ["フォーヴィスムの色彩", "自由な筆使いと思いがけない色で、写真を表情豊かな絵画に。"],
      ko: ["야수파 색채", "자유로운 붓질과 예상 밖의 색으로 사진을 표현력 있는 그림으로."],
    },
  },
  {
    id: "christmas",
    route: "/ai-christmas-photo",
    kind: "ai",
    beforeSrc: "/design-tools/christmas-source.webp",
    afterSrc: "/design-tools/christmas-result.webp",
    position: "50% 50%",
    copy: {
      en: ["Christmas portrait", "One photo becomes a warm holiday portrait with the same face."],
      "zh-CN": ["圣诞肖像", "一张照片，变成保留原本面孔的节日肖像。"],
      ja: ["クリスマス肖像", "1枚の写真を、同じ顔のまま温かな祝日の肖像に。"],
      ko: ["크리스마스 인물 사진", "사진 한 장이 같은 얼굴의 따뜻한 연말 인물 사진이 됩니다."],
    },
  },
] as const;
