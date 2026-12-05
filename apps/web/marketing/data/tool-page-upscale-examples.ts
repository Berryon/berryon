export const upscaleExampleSection = {
  eyebrow: {
    en: "HD RESTORE EXAMPLES",
    "zh-CN": "图片高清修复示例",
    ja: "画像高画質化の例",
    ko: "이미지 고화질 복원 예시",
  },
  title: {
    en: "The real question is whether detail improves, not whether the file gets bigger.",
    "zh-CN": "关键不是文件变大，而是细节是否真的变好。",
    ja: "大切なのはファイルの大きさではなく、細部が改善するかどうか。",
    ko: "파일 크기보다 디테일이 실제로 개선되는지가 중요합니다.",
  },
  body: {
    en: "Compare soft source images with sharper candidates, then inspect faces, labels, edges, and small type before export.",
    "zh-CN": "对比模糊源图和增强结果，导出前重点看人脸、标签、边缘和小字。",
    ja: "ぼやけた元画像と鮮明な候補を比較し、書き出す前に顔、ラベル、輪郭、小さな文字を確認してください。",
    ko: "흐릿한 원본과 더 선명한 결과를 비교하고, 내보내기 전에 얼굴, 라벨, 가장자리와 작은 글자를 확인하세요.",
  },
  beforeLabel: { en: "SOFT", "zh-CN": "模糊源图", ja: "ぼやけた元画像", ko: "흐릿한 원본" },
  afterLabel: { en: "ENHANCED", "zh-CN": "增强后", ja: "高画質化後", ko: "고화질 복원 후" },
  examples: [
    {
      title: {
        en: "Product label enhancement",
        "zh-CN": "商品标签增强",
        ja: "商品ラベルを鮮明に",
        ko: "제품 라벨 선명도 개선",
      },
      note: {
        en: "Useful when the chosen product shot is right but the export needs cleaner label edges.",
        "zh-CN": "适合方向已经选定，但导出前需要更清晰的标签边缘。",
        ja: "商品写真の方向性は決まっていて、書き出し前にラベルの輪郭をより鮮明にしたいときに。",
        ko: "제품 사진의 방향은 정했지만 내보내기 전에 라벨 가장자리를 더 선명하게 다듬어야 할 때 유용합니다.",
      },
      beforeSrc: "/tool-examples/upscaler-product-before.webp",
      beforeAlt: {
        en: "Soft product image before AI image enhancement",
        "zh-CN": "图片高清修复前的模糊商品图片",
        ja: "AI 高画質化前のぼやけた商品画像",
        ko: "AI 고화질 복원 전 흐릿한 제품 이미지",
      },
      afterSrc: "/tool-examples/upscaler-product-after.webp",
      afterAlt: {
        en: "Sharper product image after AI image enhancement",
        "zh-CN": "图片高清修复后更清晰的商品图片",
        ja: "AI 高画質化後のより鮮明な商品画像",
        ko: "AI 고화질 복원 후 더 선명한 제품 이미지",
      },
    },
    {
      title: {
        en: "Portrait detail check",
        "zh-CN": "人像细节检查",
        ja: "ポートレートの細部確認",
        ko: "인물 사진 디테일 확인",
      },
      note: {
        en: "AI image enhancement can invent skin and hair texture, so the face needs a closer review than the background.",
        "zh-CN": "高清修复可能推断皮肤和头发纹理，因此人脸要比背景更仔细检查。",
        ja: "AI 高画質化は肌や髪の質感を推定するため、背景よりも顔を慎重に確認してください。",
        ko: "AI 고화질 복원은 피부와 머리카락 질감을 추정할 수 있으므로 배경보다 얼굴을 더 꼼꼼히 확인하세요.",
      },
      beforeSrc: "/tool-examples/upscaler-portrait-before.webp",
      beforeAlt: {
        en: "Soft portrait before AI image enhancement",
        "zh-CN": "图片高清修复前的模糊人像",
        ja: "AI 高画質化前のぼやけたポートレート",
        ko: "AI 고화질 복원 전 흐릿한 인물 사진",
      },
      afterSrc: "/tool-examples/upscaler-portrait-after.webp",
      afterAlt: {
        en: "Sharper portrait after AI image enhancement",
        "zh-CN": "图片高清修复后更清晰的人像",
        ja: "AI 高画質化後のより鮮明なポートレート",
        ko: "AI 고화질 복원 후 더 선명한 인물 사진",
      },
    },
    {
      title: {
        en: "Candle packshot enhancement",
        "zh-CN": "香氛蜡烛商品图增强",
        ja: "キャンドル商品写真の高画質化",
        ko: "향초 제품 사진 선명도 개선",
      },
      note: {
        en: "A 384 × 288 source is enhanced at 4× so glass ribs, paper fibers, and product edges can be checked before export.",
        "zh-CN": "把 384 × 288 源图做四倍超分，导出前检查玻璃纹理、纸纤维和商品边缘。",
        ja: "384 × 288 の元画像を 4 倍で高画質化し、書き出し前にガラスの筋、紙の繊維、商品の輪郭を確認します。",
        ko: "384 × 288 원본에 4배 고화질 복원을 적용해 내보내기 전에 유리 무늬, 종이 섬유와 제품 가장자리를 확인합니다.",
      },
      beforeSrc: "/home-capabilities/upscale-before.webp",
      beforeAlt: {
        en: "Low-resolution candle packshot before AI image enhancement",
        "zh-CN": "图片高清修复前的低清香氛蜡烛商品图",
        ja: "AI 高画質化前の低解像度キャンドル商品写真",
        ko: "AI 고화질 복원 전 저해상도 향초 제품 사진",
      },
      afterSrc: "/home-capabilities/upscale-after.webp",
      afterAlt: {
        en: "The same candle packshot after 4× AI image enhancement",
        "zh-CN": "四倍图片高清修复后的同一张香氛蜡烛商品图",
        ja: "4 倍の AI 高画質化後の同じキャンドル商品写真",
        ko: "4배 AI 고화질 복원 후 같은 향초 제품 사진",
      },
    },
  ],
};
