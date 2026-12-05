import type { MarketingLocale } from "../../lib/i18n";
import { getHomeSupportingTools } from "../home-tools";

type HomeToolsCopy = {
  eyebrow: string;
  title: string;
  body: string;
  featured: {
    eyebrow: string;
    title: string;
    body: string;
    cta: string;
    originalLabel: string;
    stackLabel: string;
    layerCountLabel: string;
    outputLabel: string;
    sourceAlt: string;
  };
  layers: readonly [
    { label: string; alt: string },
    { label: string; alt: string },
    { label: string; alt: string },
  ];
  supportingTools: readonly {
    label: string;
    href: string;
    body: string;
  }[];
};

export const homeToolsCopy = {
  en: {
    eyebrow: "TOOLS",
    title: "Turn finished images back into working material.",
    body: "Berryon tools are focused entry points into real creative jobs. Extract layers, redraw a photo into a clumsy doodle, reduce it to cut paper, or explore a new visual style.",
    featured: {
      eyebrow: "FEATURED · AI IMAGE LAYER SEPARATOR",
      title: "One desk flat lay. A real editable layer stack.",
      body: "This published example is a workspace photo: laptop, open notebook, rangefinder, coffee. Layerize splits it into eight transparent PNGs you can move, replace, or export without reshooting the desk.",
      cta: "Try the image layer separator",
      originalLabel: "ORIGINAL",
      stackLabel: "EDITABLE STACK",
      layerCountLabel: "layers",
      outputLabel: "PNG layers",
      sourceAlt: "Overhead desk flat lay with laptop, open notebook, camera, and coffee",
    },
    layers: [
      {
        label: "Camera",
        alt: "Separated vintage analog camera layer",
      },
      {
        label: "Notebook",
        alt: "Separated open lined notebook layer",
      },
      {
        label: "Cup",
        alt: "Separated white coffee cup layer",
      },
    ],
    supportingTools: getHomeSupportingTools("en", [
      {
        label: "Seamless Texture Generator",
        href: "/seamless-texture-generator",
        body: "Create material tiles and inspect the repeat before download.",
      },
      {
        label: "Normal Map Generator",
        href: "/normal-map-generator",
        body: "Turn a height map into surface detail locally in your browser.",
      },
      {
        label: "Photo to Crayon Drawing",
        href: "/photo-to-crayon",
        body: "Grainy crayon lines, with room to breathe.",
      },
      {
        label: "AI Character Sheet Generator",
        href: "/ai-character-sheet-generator",
        body: "One character, consistent views and expressions.",
      },
      {
        label: "Clumsy Scribble Generator",
        href: "/clumsy-scribble-generator",
        body: "Turn a photo into a charmingly clumsy doodle.",
      },
      {
        label: "Cut Paper Collage Maker",
        href: "/cut-paper-collage-maker",
        body: "A few paper shapes. A whole new picture.",
      },
      {
        label: "Photo to Illustration",
        href: "/photo-to-illustration",
        body: "Clean colors and expressive hand-drawn lines.",
      },
      {
        label: "Photo to Oil Painting",
        href: "/photo-to-oil-painting",
        body: "Turn your photo into rich, visible brushwork.",
      },
      {
        label: "AI Woodcut Generator",
        href: "/ai-woodcut-generator",
        body: "Carve a photo into relief ink on cream paper.",
      },
      {
        label: "AI Etching Generator",
        href: "/ai-etching-generator",
        body: "Bite a photo into copper-plate line on cream paper.",
      },
      {
        label: "AI Linocut Generator",
        href: "/ai-linocut-generator",
        body: "Cut a photo into flat linoleum ink on cream paper.",
      },
      {
        label: "AI Silkscreen Generator",
        href: "/ai-silkscreen-generator",
        body: "Print a photo in limited spot-color screens on cream paper.",
      },
    ]),
  },
  "zh-CN": {
    eyebrow: "工具",
    title: "把一张成图，重新变成可以继续编辑的素材。",
    body: "Berryon 的每个工具都对应一个真实的创作任务。你可以拆图层，把照片画成笨拙涂鸦，提炼成剪纸拼贴，或者探索新的视觉风格。",
    featured: {
      eyebrow: "重点功能 · AI 图片分层",
      title: "一张书桌平铺，拆成可继续编辑的透明层。",
      body: "这张发布示例的原图是工作台：笔记本、打开的记事本、旁轴相机、咖啡杯。分层后是八张透明 PNG，可以单独移动、替换或导出。",
      cta: "试试图片分层",
      originalLabel: "原图",
      stackLabel: "可编辑图层",
      layerCountLabel: "个图层",
      outputLabel: "透明 PNG",
      sourceAlt: "俯拍书桌：笔记本、打开的记事本、相机和咖啡",
    },
    layers: [
      {
        label: "相机",
        alt: "分离出的旁轴相机图层",
      },
      {
        label: "记事本",
        alt: "分离出的打开记事本图层",
      },
      {
        label: "杯子",
        alt: "分离出的白咖啡杯图层",
      },
    ],
    supportingTools: getHomeSupportingTools("zh-CN", [
      {
        label: "无缝纹理生成器",
        href: "/seamless-texture-generator",
        body: "制作材质平铺纹理，并在下载前检查重复效果。",
      },
      {
        label: "法线贴图生成器",
        href: "/normal-map-generator",
        body: "在浏览器本地把高度图转换为表面细节。",
      },
      {
        label: "照片转蜡笔画",
        href: "/photo-to-crayon",
        body: "保留主角，画成松散的蜡笔笔触。",
      },
      {
        label: "AI 角色设定表生成器",
        href: "/ai-character-sheet-generator",
        body: "一个角色，统一的多视图与表情。",
      },
      {
        label: "笨拙涂鸦生成器",
        href: "/clumsy-scribble-generator",
        body: "把照片画成笨拙又可爱的涂鸦。",
      },
      {
        label: "极简解构拼贴生成器",
        href: "/cut-paper-collage-maker",
        body: "用几片纸，重新拼出你的照片。",
      },
      {
        label: "照片转插画",
        href: "/photo-to-illustration",
        body: "简洁色块与手绘线条，重画你的照片。",
      },
      {
        label: "照片转油画",
        href: "/photo-to-oil-painting",
        body: "把照片变成看得见笔触的油画。",
      },
      {
        label: "AI 木刻生成器",
        href: "/ai-woodcut-generator",
        body: "把照片刻成米色纸上的凸版墨线。",
      },
      {
        label: "AI 蚀刻生成器",
        href: "/ai-etching-generator",
        body: "把照片蚀成米色纸上的凹版铜版线。",
      },
      {
        label: "AI 橡胶版画生成器",
        href: "/ai-linocut-generator",
        body: "把照片刻成米色纸上的平涂油毡凸版。",
      },
      {
        label: "AI 丝网印刷生成器",
        href: "/ai-silkscreen-generator",
        body: "把照片印成米色纸上的有限专色丝网版画。",
      },
    ]),
  },
  ja: {
    eyebrow: "ツール",
    title: "完成画像を、もう一度編集できる素材へ。",
    body: "Berryon のツールは実際の制作タスクに直結しています。レイヤー抽出、Clumsy Scribble、切り絵コラージュ、新しいビジュアル表現から始められます。",
    featured: {
      eyebrow: "注目機能 · AI 画像レイヤー分離",
      title: "1枚のデスク俯瞰を、本当に編集できるレイヤーへ。",
      body: "この公開例はワークスペース写真です。ノートPC、開いたノート、レンジファインダー、コーヒー。8枚の透明 PNG に分け、撮り直さずに移動・差し替え・書き出しできます。",
      cta: "画像レイヤー分離を試す",
      originalLabel: "元画像",
      stackLabel: "編集可能なレイヤー",
      layerCountLabel: "レイヤー",
      outputLabel: "透明 PNG",
      sourceAlt: "ノートPC、開いたノート、カメラ、コーヒーがあるデスク俯瞰",
    },
    layers: [
      {
        label: "カメラ",
        alt: "分離されたヴィンテージカメラのレイヤー",
      },
      {
        label: "ノート",
        alt: "分離された開いた罫線ノートのレイヤー",
      },
      {
        label: "カップ",
        alt: "分離された白いコーヒーカップのレイヤー",
      },
    ],
    supportingTools: getHomeSupportingTools("ja", [
      {
        label: "シームレステクスチャ生成",
        href: "/seamless-texture-generator",
        body: "素材タイルを作り、保存前に繰り返しを確認。",
      },
      {
        label: "ノーマルマップジェネレーター",
        href: "/normal-map-generator",
        body: "高さマップをブラウザ内で表面ディテールへ。",
      },
      {
        label: "写真をクレヨン画に",
        href: "/photo-to-crayon",
        body: "クレヨンの質感と余白で、主役を描く。",
      },
      {
        label: "AI キャラクター設定表生成",
        href: "/ai-character-sheet-generator",
        body: "ひとりのキャラクターを、多視点と表情で。",
      },
      {
        label: "Clumsy Scribble 画像生成",
        href: "/clumsy-scribble-generator",
        body: "写真を、不器用で愛らしい落書きに。",
      },
      {
        label: "切り絵コラージュ",
        href: "/cut-paper-collage-maker",
        body: "少しの紙片で、写真を新しい一枚に。",
      },
      {
        label: "写真をイラストに",
        href: "/photo-to-illustration",
        body: "すっきりした色面と手描きの線で再描画。",
      },
      {
        label: "写真を油絵に",
        href: "/photo-to-oil-painting",
        body: "写真を、筆のタッチが伝わる油絵に。",
      },
      {
        label: "AI ウッドカットジェネレーター",
        href: "/ai-woodcut-generator",
        body: "写真をクリーム色の紙の彫りインクに。",
      },
      {
        label: "AI エッチングジェネレーター",
        href: "/ai-etching-generator",
        body: "写真をクリーム色の紙の銅版線に。",
      },
      {
        label: "AI リノカットジェネレーター",
        href: "/ai-linocut-generator",
        body: "写真をクリーム色の紙の平たいリノインクに。",
      },
      {
        label: "AI シルクスクリーンジェネレーター",
        href: "/ai-silkscreen-generator",
        body: "写真をクリーム色の紙の限定スポットインクに。",
      },
    ]),
  },
  ko: {
    eyebrow: "도구",
    title: "완성 이미지를 다시 편집 가능한 작업 재료로.",
    body: "Berryon 도구는 실제 제작 작업에 바로 연결됩니다. 레이어 분리, 서툰 낙서 변환, 컷 페이퍼 콜라주, 새로운 비주얼 스타일 중 필요한 작업부터 시작하세요.",
    featured: {
      eyebrow: "주요 기능 · AI 이미지 레이어 분리",
      title: "책상 플랫레이 한 장을 실제 편집 가능한 레이어로.",
      body: "이 공개 예시는 작업대 사진입니다. 노트북, 펼친 노트, 레인지파인더, 커피. 여덟 장의 투명 PNG로 나눠, 다시 찍지 않고 옮기고 바꾸고 내보낼 수 있습니다.",
      cta: "이미지 레이어 분리 사용해 보기",
      originalLabel: "원본",
      stackLabel: "편집 가능한 레이어",
      layerCountLabel: "개 레이어",
      outputLabel: "투명 PNG",
      sourceAlt: "노트북, 펼친 노트, 카메라, 커피가 있는 책상 오버헤드 컷",
    },
    layers: [
      {
        label: "카메라",
        alt: "분리된 빈티지 카메라 레이어",
      },
      {
        label: "노트",
        alt: "분리된 펼친 줄노트 레이어",
      },
      {
        label: "컵",
        alt: "분리된 흰 커피잔 레이어",
      },
    ],
    supportingTools: getHomeSupportingTools("ko", [
      {
        label: "심리스 텍스처 생성기",
        href: "/seamless-texture-generator",
        body: "재질 타일을 만들고 다운로드 전에 반복을 확인하세요.",
      },
      {
        label: "노멀 맵 생성기",
        href: "/normal-map-generator",
        body: "높이 맵을 브라우저에서 표면 디테일로 변환하세요.",
      },
      {
        label: "사진을 크레용 그림으로",
        href: "/photo-to-crayon",
        body: "여백과 거친 크레용 선으로 주인공을 그려요.",
      },
      {
        label: "AI 캐릭터 시트 생성기",
        href: "/ai-character-sheet-generator",
        body: "한 캐릭터를 일관된 시점과 표정으로.",
      },
      {
        label: "Clumsy Scribble 이미지 생성기",
        href: "/clumsy-scribble-generator",
        body: "사진을 서툴지만 사랑스러운 낙서로.",
      },
      {
        label: "컷 페이퍼 콜라주",
        href: "/cut-paper-collage-maker",
        body: "몇 조각의 종이로 사진을 새롭게.",
      },
      {
        label: "사진을 일러스트로",
        href: "/photo-to-illustration",
        body: "깔끔한 색면과 손그림 선으로 다시 그려요.",
      },
      {
        label: "사진을 유화로",
        href: "/photo-to-oil-painting",
        body: "사진을 붓 자국이 살아 있는 유화로.",
      },
      {
        label: "AI 우드컷 생성기",
        href: "/ai-woodcut-generator",
        body: "사진을 크림색 종이 위 부조 잉크로.",
      },
      {
        label: "AI 에칭 생성기",
        href: "/ai-etching-generator",
        body: "사진을 크림색 종이 위 동판 선으로.",
      },
      {
        label: "AI 리노컷 생성기",
        href: "/ai-linocut-generator",
        body: "사진을 크림색 종이 위 평평한 리노 잉크로.",
      },
      {
        label: "AI 실크스크린 생성기",
        href: "/ai-silkscreen-generator",
        body: "사진을 크림색 종이 위 한정 스팟 잉크 스크린으로.",
      },
    ]),
  },
} as const satisfies Record<MarketingLocale, HomeToolsCopy>;
