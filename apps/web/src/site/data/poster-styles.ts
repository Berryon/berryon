import type { AgentEffectSkillId } from "@repo/shared";
import type { MarketingLocale } from "../lib/i18n";

type PosterStyle = {
  id: AgentEffectSkillId;
  route: `/${AgentEffectSkillId}`;
  beforeSrc: string;
  afterSrc: string;
  alternateSrc: string;
  position: string;
  keywords: readonly string[];
  palette: readonly string[];
  copy: Record<MarketingLocale, readonly [string, string]>;
  briefs: Record<MarketingLocale, readonly [string, string]>;
};

export const posterStyles = [
  {
    id: "retro-duotone-print",
    route: "/retro-duotone-print",
    beforeSrc: "/skill-samples/retro-duotone-print-source.webp",
    afterSrc: "/skill-samples/retro-duotone-print-poster.webp",
    alternateSrc: "/skill-samples/retro-duotone-print-study.webp",
    position: "50% 50%",
    keywords: ["screen printing", "high contrast color", "halftone texture"],
    palette: ["#F34A18", "#141411", "#F7EAD3"],
    copy: {
      en: [
        "Retro Duotone Print",
        "Two inks, coarse halftone dots and a headline tucked behind a bold silhouette. Try a jazz night or a race poster.",
      ],
      "zh-CN": [
        "复古双色胶印",
        "把照片的明暗拆成两种油墨，用粗网点铺出中间调，让大字从人物身后露出来。适合演出和赛事海报。",
      ],
      ja: [
        "レトロ双色印刷",
        "2色のインクと粗い網点で写真に陰影をつけ、人物の後ろに大きな見出しを配置。ライブやスポーツのポスターに。",
      ],
      ko: [
        "레트로 2도 인쇄",
        "두 가지 잉크와 굵은 망점으로 명암을 살리고 인물 뒤에 큰 글자를 배치합니다. 공연이나 경기 포스터에 어울려요.",
      ],
    },
    briefs: {
      en: [
        "A saxophonist playing under the title LOW TIDE. Print in black and vermilion.",
        "A sprinter in mid-stride with the title SPRINT in acid yellow.",
      ],
      "zh-CN": [
        "为爵士夜设计一张黑色与朱红色的海报，萨克斯手仰头吹奏，标题写 LOW TIDE。",
        "一名短跑选手冲出画面，亮黄色标题 SPRINT 斜穿背景。",
      ],
      ja: [
        "黒と朱色のジャズポスター。顔を上げてサックスを吹く奏者と、タイトル「LOW TIDE」。",
        "疾走する選手の背後に蛍光イエローで「SPRINT」を斜めに配置。",
      ],
      ko: [
        "검정과 주홍색의 재즈 포스터. 고개를 들고 연주하는 색소폰 연주자와 제목 LOW TIDE.",
        "질주하는 선수 뒤에 형광 노란색으로 SPRINT를 비스듬히 배치해 주세요.",
      ],
    },
  },
  {
    id: "swiss-experimental-grid",
    route: "/swiss-experimental-grid",
    beforeSrc: "/skill-samples/swiss-experimental-grid-source.webp",
    afterSrc: "/skill-samples/swiss-experimental-grid-poster.webp",
    alternateSrc: "/skill-samples/swiss-experimental-grid-study.webp",
    position: "50% 50%",
    keywords: ["geometric composition", "deconstructed typography", "rational order"],
    palette: ["#F3F2EB", "#151515", "#284BE4"],
    copy: {
      en: [
        "Swiss Experimental Grid",
        "Cut a photograph along column lines, shift one fragment and let the headline cross the grid. A layout for exhibitions and dance programs.",
      ],
      "zh-CN": [
        "瑞士实验网格",
        "沿着细网格切开照片，错开其中一块，再让标题跨过栏线。适合建筑展和舞蹈节的视觉设计。",
      ],
      ja: [
        "スイス実験グリッド",
        "写真を段組みに沿って分割し、一部をずらして見出しを重ねます。建築展やダンス公演の告知に。",
      ],
      ko: [
        "스위스 실험적 그리드",
        "단을 따라 사진을 나누고 한 조각을 옮겨 제목이 격자를 가로지르게 합니다. 전시나 무용 공연에 어울려요.",
      ],
    },
    briefs: {
      en: [
        "A spiral staircase, fine grid lines and a blue accent for an architecture show titled FORM FOLD.",
        "A dancer in motion, sliced into offset photo strips with a red circle and the title MOVE.",
      ],
      "zh-CN": [
        "建筑展海报，标题 FORM FOLD。把旋转楼梯切成几段，用细网格对齐，点一块群青色。",
        "舞者跃起的瞬间，把黑白照片切成错位的长条，配一个红圆，标题 MOVE。",
      ],
      ja: [
        "建築展「FORM FOLD」。螺旋階段を細いグリッドに沿って分割し、青を一点だけ加える。",
        "跳躍するダンサーの白黒写真を短冊状にずらし、赤い円と「MOVE」の文字を添える。",
      ],
      ko: [
        "건축전 FORM FOLD 포스터. 나선 계단을 가는 격자에 맞춰 나누고 군청색으로 포인트를 주세요.",
        "공중에 뜬 무용수의 흑백 사진을 길게 잘라 엇갈리게 놓고 빨간 원과 MOVE를 더해 주세요.",
      ],
    },
  },
  {
    id: "afro-boho-pattern",
    route: "/afro-boho-pattern",
    beforeSrc: "/skill-samples/afro-boho-pattern-source.webp",
    afterSrc: "/skill-samples/afro-boho-pattern-poster.webp",
    alternateSrc: "/skill-samples/afro-boho-pattern-study.webp",
    position: "50% 50%",
    keywords: ["geometric symbols", "high saturation", "ethnic ornament"],
    palette: ["#AC1833", "#F5AD22", "#162854"],
    copy: {
      en: [
        "Afro Boho Pattern",
        "Frame a cutout portrait with saturated paper and repeating textile motifs. Keep the face clear and carry the rhythm into the clothing.",
      ],
      "zh-CN": [
        "非洲波西米亚纹样",
        "用饱和色纸衬托剪贴人像，把几何纹样从衣领延伸到背景，给面部留出干净的空间。适合音乐节和时装特刊。",
      ],
      ja: [
        "アフロボヘミアン柄",
        "鮮やかな色紙に切り抜いた肖像を重ね、服から背景へ幾何学模様を繰り返します。顔の周りには余白を。",
      ],
      ko: [
        "아프로 보헤미안 패턴",
        "채도가 높은 색지에 오려 낸 인물을 놓고 옷에서 배경으로 기하학무늬를 이어 갑니다. 얼굴은 선명하게 남겨요.",
      ],
    },
    briefs: {
      en: [
        "A profile with sculptural braids, a golden sun and indigo diamond patterns on crimson paper. Title AYO.",
        "A laughing man in a patterned shirt against turquoise paper with ochre arcs. Title SOL.",
      ],
      "zh-CN": [
        "深红底的侧脸人像海报，盘起的辫发背后是金色太阳，肩部用靛蓝菱形纹样，标题 AYO。",
        "穿印花衬衫的男子仰头大笑，青绿色背景配赭黄色弧线，标题 SOL。",
      ],
      ja: [
        "深紅の紙に編み髪の横顔。金色の太陽と藍色の菱形模様を合わせ、タイトルは「AYO」。",
        "柄シャツの男性が笑う姿にターコイズの背景と黄土色の弧を重ね、題名は「SOL」。",
      ],
      ko: [
        "진홍색 종이 위에 땋은 머리의 옆모습, 금빛 태양과 남색 마름모 무늬를 넣어 주세요. 제목은 AYO.",
        "활짝 웃는 남성과 무늬 셔츠, 청록색 배경에 황토색 곡선을 더해 주세요. 제목은 SOL.",
      ],
    },
  },
  {
    id: "liquid-glassmorphism",
    route: "/liquid-glassmorphism",
    beforeSrc: "/skill-samples/liquid-glassmorphism-source.webp",
    afterSrc: "/skill-samples/liquid-glassmorphism-poster.webp",
    alternateSrc: "/skill-samples/liquid-glassmorphism-study.webp",
    position: "50% 50%",
    keywords: ["fluid surface", "distorted stretch", "digital experimental"],
    palette: ["#50B7CC", "#DA381E", "#131E23"],
    copy: {
      en: [
        "Liquid Glassmorphism",
        "Bend a portrait through ribbed glass. Leave one eye in focus and keep the lettering sharp for a record cover or fashion poster.",
      ],
      "zh-CN": [
        "液态玻璃拟态",
        "让竖纹玻璃把人像折射成窄条，留一只眼睛清晰对焦，文字放在玻璃前方。适合唱片封面和时尚海报。",
      ],
      ja: [
        "リキッドグラス",
        "縦縞のガラスで肖像を屈折させ、片目と手前の文字はくっきり残します。レコードジャケットやファッション広告に。",
      ],
      ko: [
        "리퀴드 글라스",
        "세로 골이 있는 유리로 인물상을 굴절시키고 한쪽 눈과 앞쪽 글자는 또렷하게 남깁니다. 음반 표지나 패션 포스터에 어울려요.",
      ],
    },
    briefs: {
      en: [
        "A red turtleneck against cyan, one eye clear behind vertical fluted glass. Title ECHO.",
        "A wide orange hat refracted through ribbed glass against deep green. Title VEIL.",
      ],
      "zh-CN": [
        "蓝绿色背景，红色高领衫，竖纹玻璃将脸部局部拉伸，留一只眼睛清晰可见。标题 ECHO。",
        "暗绿色背景，橙色宽檐帽的轮廓被竖纹玻璃折射，标题 VEIL。",
      ],
      ja: [
        "シアンの背景に赤いタートルネック。縦縞のガラス越しに片目だけを鮮明に。題名は「ECHO」。",
        "深緑を背景に、オレンジのつば広帽子を波板ガラスで屈折させる。題名は「VEIL」。",
      ],
      ko: [
        "청록색 배경과 빨간 터틀넥. 세로 무늬 유리 너머로 한쪽 눈은 선명하게 남겨 주세요. 제목은 ECHO.",
        "짙은 녹색 배경에 주황색 챙이 넓은 모자가 골유리에 굴절되는 모습. 제목은 VEIL.",
      ],
    },
  },
] as const satisfies readonly PosterStyle[];
