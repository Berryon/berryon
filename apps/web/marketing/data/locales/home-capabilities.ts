import type { MarketingLocale } from "../../lib/i18n";
import { appUrl } from "../../lib/routes";

export type HomeCapabilityVisual =
  | {
      kind: "slider";
      beforeSrc: string;
      afterSrc: string;
      beforeAlt: string;
      afterAlt: string;
      beforeLabel: string;
      afterLabel: string;
      aspectRatio: string;
      beforeWidth: number;
      beforeHeight: number;
      afterWidth: number;
      afterHeight: number;
    }
  | {
      kind: "pair";
      leftSrc: string;
      rightSrc: string;
      leftAlt: string;
      rightAlt: string;
      leftLabel: string;
      rightLabel: string;
      leftAspect: string;
      rightAspect: string;
      leftWidth: number;
      leftHeight: number;
      rightWidth: number;
      rightHeight: number;
      rightBackdrop?: "checkerboard";
    }
  | {
      kind: "canvas";
      src: string;
      srcSet?: string;
      sizes?: string;
      alt: string;
      caption: string;
      width: number;
      height: number;
    };

export type HomeCapabilitySectionCopy = {
  id: string;
  eyebrow: string;
  title: string;
  body: string;
  cta: string;
  href: string;
  visual: HomeCapabilityVisual;
};

type HomeCapabilitiesCopy = {
  sections: readonly HomeCapabilitySectionCopy[];
};

const backgroundRemovalPair = {
  kind: "pair" as const,
  leftSrc: "/home-capabilities/background-removal-before.webp",
  rightSrc: "/home-capabilities/background-removal-after.webp",
  leftAspect: "4 / 3",
  rightAspect: "4 / 3",
  leftWidth: 1448,
  leftHeight: 1086,
  rightWidth: 1448,
  rightHeight: 1086,
  rightBackdrop: "checkerboard" as const,
};

const remixSlider = {
  kind: "slider" as const,
  beforeSrc: "/home-capabilities/remix-running-day.webp",
  afterSrc: "/home-capabilities/remix-running-night.webp",
  aspectRatio: "1 / 1",
  beforeWidth: 1024,
  beforeHeight: 1024,
  afterWidth: 1024,
  afterHeight: 1024,
};

const outpaintPair = {
  kind: "pair" as const,
  leftSrc: "/home-capabilities/outpaint-chair-square.webp",
  rightSrc: "/home-capabilities/outpaint-chair-wide.webp",
  leftAspect: "1 / 1",
  rightAspect: "3 / 2",
  leftWidth: 1024,
  leftHeight: 1024,
  rightWidth: 1536,
  rightHeight: 1024,
};

const comparePair = {
  kind: "pair" as const,
  leftSrc: "/home-capabilities/compare-gpt-image-2.webp",
  rightSrc: "/home-capabilities/compare-nano-banana-2.webp",
  leftAspect: "4 / 3",
  rightAspect: "4 / 3",
  leftWidth: 1024,
  leftHeight: 768,
  rightWidth: 1200,
  rightHeight: 900,
};

const upscaleSlider = {
  kind: "slider" as const,
  beforeSrc: "/home-capabilities/upscale-before.webp",
  afterSrc: "/home-capabilities/upscale-after.webp",
  aspectRatio: "4 / 3",
  beforeWidth: 384,
  beforeHeight: 288,
  afterWidth: 1536,
  afterHeight: 1152,
};

export const homeCapabilitiesCopy = {
  en: {
    sections: [
      {
        id: "remove-background",
        eyebrow: "Remove background",
        title: "Keep the product. Drop the bathroom.",
        body: "A coral hair dryer starts in a real product scene. Background removal returns the same device as a transparent asset, ready for a listing, ad, or another layout.",
        cta: "Try background removal",
        href: "/ai-background-remover",
        visual: {
          ...backgroundRemovalPair,
          leftAlt: "Coral hair dryer in a bright bathroom product scene",
          rightAlt: "Transparent cutout of the same coral hair dryer",
          leftLabel: "Original scene",
          rightLabel: "Transparent cutout",
        },
      },
      {
        id: "remix",
        eyebrow: "Remix",
        title: "Keep the product. Change only the scene.",
        body: "The same performance shoe, stride, and low camera angle move from a sunlit track to a rain-dark city route. Berryon carries over the original prompt, references, and model, so you only describe the new direction.",
        cta: "See remix on the canvas",
        href: "/guides/canvas",
        visual: {
          ...remixSlider,
          beforeAlt: "Performance running shoe on a sunlit track before Remix",
          afterAlt: "The same running shoe and stride remixed into a blue-hour city route",
          beforeLabel: "Original direction",
          afterLabel: "Remix",
        },
      },
      {
        id: "expand-canvas",
        eyebrow: "Expand canvas",
        title: "One square still. One genuinely wider frame.",
        body: "The complete square chair image stays intact. The 3:2 result continues the same plaster room, window light, floor, and shadow on both sides without stretching or redesigning the chair.",
        cta: "See expand on the canvas",
        href: "/guides/canvas",
        visual: {
          ...outpaintPair,
          leftAlt: "Square campaign image of an oxblood lounge chair before expansion",
          rightAlt: "The same lounge chair image expanded into a 3:2 gallery interior",
          leftLabel: "1:1 source",
          rightLabel: "3:2 expand",
        },
      },
      {
        id: "compare",
        eyebrow: "Compare models",
        title: "Same launch brief. Two actual model outputs.",
        body: "We sent the same yuzu sparkling tea hero brief to GPT Image 2 and Nano Banana 2. Compare composition, packaging, and usable headline space before choosing a direction.",
        cta: "Compare GPT Image 2 and Nano Banana 2",
        href: "/gpt-image-2-vs-nano-banana-2",
        visual: {
          ...comparePair,
          leftAlt: "GPT Image 2 result for the yuzu sparkling tea launch brief",
          rightAlt: "Nano Banana 2 result for the same yuzu sparkling tea launch brief",
          leftLabel: "GPT Image 2",
          rightLabel: "Nano Banana 2",
        },
      },
      {
        id: "upscale",
        eyebrow: "Upscale",
        title: "Start low-res. Recover usable product detail.",
        body: "This candle packshot starts at 384 × 288 and runs through SeedVR2 at 4×. Compare it with the 1536 × 1152 result, then inspect glass ribs, paper fibers, and edges before export.",
        cta: "Try the image upscaler",
        href: "/ai-image-upscaler",
        visual: {
          ...upscaleSlider,
          beforeAlt: "Low-resolution candle packshot before AI upscaling",
          afterAlt: "The same candle packshot after four-times AI upscaling",
          beforeLabel: "384 × 288",
          afterLabel: "1536 × 1152",
        },
      },
    ],
  },
  "zh-CN": {
    sections: [
      {
        id: "remove-background",
        eyebrow: "去背景",
        title: "商品留下，浴室场景拿掉。",
        body: "珊瑚红吹风机先放在真实商品场景里。去背景后得到同一个产品的透明素材，可以继续做商品页、广告或新构图。",
        cta: "试试去背景",
        href: "/ai-background-remover",
        visual: {
          ...backgroundRemovalPair,
          leftAlt: "明亮浴室商品场景里的珊瑚红吹风机",
          rightAlt: "同一只珊瑚红吹风机的透明抠图",
          leftLabel: "原图",
          rightLabel: "透明抠图",
        },
      },
      {
        id: "remix",
        eyebrow: "Remix",
        title: "保留产品，只改场景。",
        body: "同一双跑鞋、动作和低机位镜头，从日光跑道换到雨后的蓝调城市路线。原提示词、参考图和模型会自动带入，你只需要描述新的场景方向。",
        cta: "看画布上的 Remix",
        href: "/guides/canvas",
        visual: {
          ...remixSlider,
          beforeAlt: "Remix 前日光跑道上的低机位跑鞋成片",
          afterAlt: "同一双跑鞋和动作换到蓝调城市路线的 Remix 成片",
          beforeLabel: "原方向",
          afterLabel: "Remix",
        },
      },
      {
        id: "expand-canvas",
        eyebrow: "扩图",
        title: "一张 1:1 成片，一张真正拉开的横版。",
        body: "左边保留完整的方形单椅成片，右边把同一面灰泥墙、窗光、地面和阴影向两侧补到 3:2，不拉伸，也不重新设计产品。",
        cta: "看画布上的扩图",
        href: "/guides/canvas",
        visual: {
          ...outpaintPair,
          leftAlt: "扩图前的 1:1 酒红色休闲椅成片",
          rightAlt: "同一张休闲椅成片扩展为 3:2 室内横版",
          leftLabel: "1:1 原图",
          rightLabel: "3:2 扩图",
        },
      },
      {
        id: "compare",
        eyebrow: "对比两个模型",
        title: "同一条新品 brief，两张真实模型结果。",
        body: "同一条柚子气泡茶新品 hero brief，分别交给 GPT Image 2 和香蕉2。直接比较构图、包装和可放标题的空间，再选方向。",
        cta: "对比 GPT Image 2 和香蕉2",
        href: "/gpt-image-2-vs-nano-banana-2",
        visual: {
          ...comparePair,
          leftAlt: "GPT Image 2 生成的柚子气泡茶新品成片",
          rightAlt: "香蕉2用同一条 brief 生成的柚子气泡茶新品成片",
          leftLabel: "GPT Image 2",
          rightLabel: "香蕉2",
        },
      },
      {
        id: "upscale",
        eyebrow: "提升清晰度",
        title: "低清原图与 4× 超分结果对比。",
        body: "这张香氛蜡烛商品图从 384 × 288 开始，经 SeedVR2 做 4× 超分得到 1536 × 1152。导出前重点检查玻璃纹理、纸纤维和边缘。",
        cta: "试试图片放大",
        href: "/ai-image-upscaler",
        visual: {
          ...upscaleSlider,
          beforeAlt: "AI 超分前的低清香氛蜡烛商品图",
          afterAlt: "四倍 AI 超分后的同一张香氛蜡烛商品图",
          beforeLabel: "384 × 288",
          afterLabel: "1536 × 1152",
        },
      },
    ],
  },
  ja: {
    sections: [
      {
        id: "remove-background",
        eyebrow: "背景削除",
        title: "商品を残し、バスルームの背景を外す。",
        body: "コーラル色のヘアドライヤーを実際の商品シーンから切り抜きます。同じ商品を透明素材にして、商品ページや広告、次のレイアウトへ使えます。",
        cta: "背景削除を試す",
        href: "/ai-background-remover",
        visual: {
          ...backgroundRemovalPair,
          leftAlt: "明るいバスルームの商品シーンに置かれたコーラル色のヘアドライヤー",
          rightAlt: "同じコーラル色のヘアドライヤーの透明切り抜き",
          leftLabel: "元画像",
          rightLabel: "透明切り抜き",
        },
      },
      {
        id: "remix",
        eyebrow: "Remix",
        title: "商品を残し、シーンだけ変える。",
        body: "同じランニングシューズ、走り、ローアングルのまま、日差しのあるトラックから雨上がりのブルーアワーの街へ移します。元のプロンプト、参照画像、モデルは引き継がれるため、新しい方向だけを説明します。",
        cta: "キャンバスで始める",
        href: appUrl(),
        visual: {
          ...remixSlider,
          beforeAlt: "Remix 前の日差しのあるトラックを走るシューズ",
          afterAlt: "同じシューズと走りをブルーアワーの街へ移した Remix",
          beforeLabel: "元の方向",
          afterLabel: "Remix",
        },
      },
      {
        id: "expand-canvas",
        eyebrow: "キャンバス拡張",
        title: "1:1 の完成カットを、本当に横へ広げる。",
        body: "左は完成した正方形のラウンジチェア写真。右は椅子を変形させず、同じ漆喰の壁、窓光、床、影を両側へ補った 3:2 の結果です。",
        cta: "キャンバスで拡図する",
        href: appUrl(),
        visual: {
          ...outpaintPair,
          leftAlt: "拡張前の 1:1 ボルドー色ラウンジチェア写真",
          rightAlt: "同じラウンジチェア写真を 3:2 の室内写真へ拡張した結果",
          leftLabel: "1:1 元画像",
          rightLabel: "3:2 拡張",
        },
      },
      {
        id: "compare",
        eyebrow: "モデル比較",
        title: "同じ新商品 brief、2つの実際の出力。",
        body: "同じ柚子スパークリングティーの hero brief を GPT Image 2 と Nano Banana 2 に渡しました。構図、パッケージ、見出し用の余白を直接比べます。",
        cta: "GPT Image 2 を見る",
        href: "/gpt-image-2",
        visual: {
          ...comparePair,
          leftAlt: "GPT Image 2 が生成した柚子スパークリングティーの商品写真",
          rightAlt: "Nano Banana 2 が同じ brief から生成した商品写真",
          leftLabel: "GPT Image 2",
          rightLabel: "Nano Banana 2",
        },
      },
      {
        id: "upscale",
        eyebrow: "解像感",
        title: "低解像度の入力から、使える商品ディテールへ。",
        body: "384 × 288 のキャンドル商品写真を SeedVR2 で 4 倍にし、1536 × 1152 にしました。書き出す前にガラスのリブ、紙の繊維、輪郭を確認します。",
        cta: "画像アップスケールを試す",
        href: "/ai-image-upscaler",
        visual: {
          ...upscaleSlider,
          beforeAlt: "AI アップスケール前の低解像度キャンドル商品写真",
          afterAlt: "4倍 AI アップスケール後の同じキャンドル商品写真",
          beforeLabel: "384 × 288",
          afterLabel: "1536 × 1152",
        },
      },
    ],
  },
  ko: {
    sections: [
      {
        id: "remove-background",
        eyebrow: "배경 제거",
        title: "제품은 남기고 욕실 배경은 뺍니다.",
        body: "코랄색 헤어드라이어를 실제 제품 장면에서 분리합니다. 같은 제품을 투명 소재로 만들어 상품 페이지, 광고, 다음 레이아웃에 바로 씁니다.",
        cta: "배경 제거 사용해 보기",
        href: "/ai-background-remover",
        visual: {
          ...backgroundRemovalPair,
          leftAlt: "밝은 욕실 제품 장면의 코랄색 헤어드라이어",
          rightAlt: "같은 코랄색 헤어드라이어의 투명 컷아웃",
          leftLabel: "원본",
          rightLabel: "투명 컷아웃",
        },
      },
      {
        id: "remix",
        eyebrow: "Remix",
        title: "제품은 남기고 장면만 바꿉니다.",
        body: "같은 러닝화와 동작, 로우 앵글을 유지한 채 햇빛이 드는 트랙을 비 온 뒤 블루아워의 도심 러닝 코스로 바꿉니다. 원래 프롬프트, 참조 이미지, 모델은 이어지므로 새로운 방향만 설명하면 됩니다.",
        cta: "캔버스에서 시작하기",
        href: appUrl(),
        visual: {
          ...remixSlider,
          beforeAlt: "Remix 전 햇빛이 드는 트랙 위 로우 앵글 러닝화",
          afterAlt: "같은 러닝화와 동작을 블루아워 도심으로 옮긴 Remix",
          beforeLabel: "원래 방향",
          afterLabel: "Remix",
        },
      },
      {
        id: "expand-canvas",
        eyebrow: "캔버스 확장",
        title: "1:1 완성 컷을 실제 가로 프레임으로 넓힙니다.",
        body: "왼쪽은 완성된 정사각 라운지체어 사진입니다. 오른쪽은 의자를 늘리거나 다시 디자인하지 않고 같은 회벽, 창빛, 바닥과 그림자를 양옆으로 채운 3:2 결과입니다.",
        cta: "캔버스에서 확장하기",
        href: appUrl(),
        visual: {
          ...outpaintPair,
          leftAlt: "확장 전 1:1 버건디 라운지체어 사진",
          rightAlt: "같은 라운지체어 사진을 3:2 실내 프레임으로 확장한 결과",
          leftLabel: "1:1 원본",
          rightLabel: "3:2 확장",
        },
      },
      {
        id: "compare",
        eyebrow: "모델 비교",
        title: "같은 신제품 brief, 두 개의 실제 모델 결과.",
        body: "같은 유자 스파클링 티 hero brief를 GPT Image 2와 Nano Banana 2에 보냈습니다. 구도, 패키지, 헤드라인 여백을 직접 비교합니다.",
        cta: "GPT Image 2 보기",
        href: "/gpt-image-2",
        visual: {
          ...comparePair,
          leftAlt: "GPT Image 2가 만든 유자 스파클링 티 제품 사진",
          rightAlt: "Nano Banana 2가 같은 brief로 만든 제품 사진",
          leftLabel: "GPT Image 2",
          rightLabel: "Nano Banana 2",
        },
      },
      {
        id: "upscale",
        eyebrow: "선명도",
        title: "저해상도 입력에서 쓸 수 있는 제품 디테일로.",
        body: "384 × 288 캔들 상품 사진을 SeedVR2로 4배 업스케일해 1536 × 1152로 만들었습니다. 내보내기 전에 유리 리브, 종이 섬유, 가장자리를 확인하세요.",
        cta: "이미지 업스케일 사용해 보기",
        href: "/ai-image-upscaler",
        visual: {
          ...upscaleSlider,
          beforeAlt: "AI 업스케일 전 저해상도 캔들 상품 사진",
          afterAlt: "4배 AI 업스케일 후 같은 캔들 상품 사진",
          beforeLabel: "384 × 288",
          afterLabel: "1536 × 1152",
        },
      },
    ],
  },
} as const satisfies Record<MarketingLocale, HomeCapabilitiesCopy>;
