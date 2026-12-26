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
] as const;
