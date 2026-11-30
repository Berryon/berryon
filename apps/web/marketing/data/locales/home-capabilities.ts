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
        title: "Turn a bathroom shot into a transparent cutout.",
        body: "Lift this coral hair dryer out of its bright bathroom scene as a clean transparent asset for listings, ads, or layouts.",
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
        body: "Same running shoe and stride, from a sunlit track to a rain-dark city at blue hour. Remix keeps prompt, references, and model.",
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
        title: "Extend a square still into a 3:2 frame.",
        body: "Start with a 1:1 lounge chair photo. The plaster wall, window light, and floor continue to 3:2 without redrawing the chair.",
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
        title: "Test two models on one launch brief.",
        body: "Send one yuzu sparkling tea brief to GPT Image 2 and Nano Banana 2. Compare composition, packaging, and headline space side by side.",
        cta: "Compare both models",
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
        eyebrow: "HD Restore",
        title: "Bring back glass and paper detail at 4×.",
        body: "SeedVR2 upscales this candle packshot 4× from 384 × 288 to 1536 × 1152, restoring glass ribs, paper fibers, and edges.",
        cta: "Try HD Restore",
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
        title: "保留吹风机，去掉浴室背景。",
        body: "把珊瑚红吹风机从浴室原图中分离，直接得到透明抠图，方便继续排进商品页或广告图。",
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
        body: "同一双跑鞋和步伐，从日光跑道切到雨后蓝调城市。Remix 自动保留原提示词、参考图和模型。",
        cta: "看画布 Remix",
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
        title: "方图拉宽到 3:2，不重绘单椅。",
        body: "完整的 1:1 休闲椅原图保持不变，两侧的灰泥墙、窗光、地面与阴影自然延展到 3:2。",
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
        eyebrow: "对比模型",
        title: "一份新品需求，并排对比两个模型。",
        body: "把同一份柚子气泡茶需求发给 GPT Image 2 和香蕉2，直接对比构图、包装和留白再做决定。",
        cta: "对比两款模型",
        href: "/gpt-image-2-vs-nano-banana-2",
        visual: {
          ...comparePair,
          leftAlt: "GPT Image 2 生成的柚子气泡茶新品成片",
          rightAlt: "香蕉2用同一份需求生成的柚子气泡茶新品成片",
          leftLabel: "GPT Image 2",
          rightLabel: "香蕉2",
        },
      },
      {
        id: "upscale",
        eyebrow: "高清修复",
        title: "从低清原图恢复玻璃与纸张细节。",
        body: "蜡烛商品图经 SeedVR2 4× 超分，从 384 × 288 升至 1536 × 1152。",
        cta: "试试高清修复",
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
        title: "ドライヤーだけを背景から切り抜く。",
        body: "明るい浴室のコーラル色ドライヤーから背景を外し、商品ページや広告に使える透過素材にします。",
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
        body: "同じランシューズと走りを日向のトラックから雨のブルーアワーの街へ。指示・参照・モデルを保持します。",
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
        title: "1:1を3:2へ自然に広げる。",
        body: "正方形のラウンジチェアは描き直さず、漆喰の壁、窓光、床と影だけを両側へ補って3:2に広げます。",
        cta: "キャンバスで拡張する",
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
        title: "同じ指示で2モデルを並べて比較。",
        body: "同じ柚子スパークリングティー案をGPT Image 2とNano Banana 2で比べます。",
        cta: "モデル詳細を見る",
        href: "/gpt-image-2",
        visual: {
          ...comparePair,
          leftAlt: "GPT Image 2 が生成した柚子スパークリングティーの商品写真",
          rightAlt: "Nano Banana 2 が同じ指示から生成した柚子スパークリングティーの商品写真",
          leftLabel: "GPT Image 2",
          rightLabel: "Nano Banana 2",
        },
      },
      {
        id: "upscale",
        eyebrow: "高画質化",
        title: "4倍拡大で商品の細部を取り戻す。",
        body: "384×288のキャンドル写真をSeedVR2で4倍の1536×1152にし、質感を復元します。",
        cta: "画像高画質化を試す",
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
        title: "드라이어만 배경에서 분리합니다.",
        body: "욕실 장면 속 코랄 헤어드라이어를 투명 컷아웃으로 분리해 상품 페이지나 광고에 씁니다.",
        cta: "배경 제거 해보기",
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
        body: "같은 러닝화·보폭이 햇빛 트랙에서 빗속 블루아워 도심으로. 프롬프트·참조·모델이 남습니다.",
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
        title: "정사각 컷을 3:2로 넓힙니다.",
        body: "의자는 다시 그리지 않고 회벽·창빛·바닥만 양옆으로 이어 1:1을 3:2로 넓힙니다.",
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
        title: "브리프 하나로 두 모델 비교.",
        body: "유자 스파클링 티 브리프를 GPT Image 2·Nano Banana 2로 비교합니다.",
        cta: "이미지 모델 보기",
        href: "/gpt-image-2",
        visual: {
          ...comparePair,
          leftAlt: "GPT Image 2가 만든 유자 스파클링 티 제품 사진",
          rightAlt: "Nano Banana 2가 같은 브리프로 만든 유자 스파클링 티 제품 사진",
          leftLabel: "GPT Image 2",
          rightLabel: "Nano Banana 2",
        },
      },
      {
        id: "upscale",
        eyebrow: "고화질 복원",
        title: "4배 확대로 질감을 되살립니다.",
        body: "384×288 캔들 사진을 SeedVR2로 4배 키워 1536×1152로 복원합니다.",
        cta: "고화질 복원 해보기",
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
