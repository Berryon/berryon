import type { MarketingLocale } from "../../lib/i18n";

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
    body: "Berryon tools are focused entry points into real creative jobs. Extract layers, redraw a photo into a clumsy doodle, reduce it to cut paper, or prepare files locally.",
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
    supportingTools: [
      {
        label: "Photo to Crayon Drawing",
        href: "/photo-to-crayon",
        body: "Make a light crayon sketch with grainy pastel lines and generous white space.",
      },
      {
        label: "AI Character Sheet Generator",
        href: "/ai-character-sheet-generator",
        body: "Upload one character reference and generate consistent views, expressions, costume details, and a color palette.",
      },
      {
        label: "Clumsy Scribble Generator",
        href: "/clumsy-scribble-generator",
        body: "Redraw any photo as a deliberately awkward, mouse-made MS Paint doodle.",
      },
      {
        label: "Cut Paper Collage Maker",
        href: "/cut-paper-collage-maker",
        body: "Reduce a photo to a few paper shapes, a restrained palette, and generous negative space.",
      },
      {
        label: "Photo to Illustration",
        href: "/photo-to-illustration",
        body: "Redraw a photo with clean color shapes, hand-drawn lines, and a clear focal point.",
      },
      {
        label: "Photo to Oil Painting",
        href: "/photo-to-oil-painting",
        body: "Turn portraits, pets, and still lifes into digital paintings with visible brushwork.",
      },
      {
        label: "Free Image Tools",
        href: "/image-tools",
        body: "Crop, convert, compress, and split files locally before they enter the creative canvas.",
      },
    ],
  },
  "zh-CN": {
    eyebrow: "工具",
    title: "把一张成图，重新变成可以继续编辑的素材。",
    body: "Berryon 的每个工具都对应一个真实的创作任务。你可以拆图层，把照片画成笨拙涂鸦，提炼成剪纸拼贴，或者在本地整理文件。",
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
    supportingTools: [
      {
        label: "照片转蜡笔画",
        href: "/photo-to-crayon",
        body: "用颗粒粉彩线条与大片留白，记住照片里的主角。",
      },
      {
        label: "AI 角色设定表生成器",
        href: "/ai-character-sheet-generator",
        body: "上传一张角色参考图，生成统一的多视图、表情、服装细节和配色表。",
      },
      {
        label: "笨拙涂鸦生成器",
        href: "/clumsy-scribble-generator",
        body: "把任意照片重画成故意笨拙、像用鼠标画出的 MS Paint 涂鸦。",
      },
      {
        label: "极简解构拼贴生成器",
        href: "/cut-paper-collage-maker",
        body: "把照片提炼成少量纸片形状、克制配色和大片留白。",
      },
      {
        label: "照片转插画",
        href: "/photo-to-illustration",
        body: "用简洁色块、手绘线条与清晰的视觉主次，重新画出你的照片。",
      },
      {
        label: "照片转油画",
        href: "/photo-to-oil-painting",
        body: "把人像、宠物和静物转成看得见画笔痕迹的数字油画。",
      },
      {
        label: "免费图片工具",
        href: "/image-tools",
        body: "在进入创意画布前，先在本地完成裁切、转换、压缩和切图。",
      },
    ],
  },
  ja: {
    eyebrow: "ツール",
    title: "完成画像を、もう一度編集できる素材へ。",
    body: "Berryon のツールは実際の制作タスクに直結しています。レイヤー抽出、Clumsy Scribble、切り絵コラージュ、ローカルでのファイル整理から始められます。",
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
    supportingTools: [
      {
        label: "写真をクレヨン画に",
        href: "/photo-to-crayon",
        body: "粒のあるパステルの線とたっぷりの余白で、写真を軽やかな絵に。",
      },
      {
        label: "AI キャラクター設定表生成",
        href: "/ai-character-sheet-generator",
        body: "キャラクター画像を1枚アップロードして、一貫した多視点、表情、衣装の詳細、配色表を生成します。",
      },
      {
        label: "Clumsy Scribble 画像生成",
        href: "/clumsy-scribble-generator",
        body: "写真を、マウスで描いたような意図的に不器用な MS Paint 風の落書きへ変えます。",
      },
      {
        label: "切り絵コラージュ",
        href: "/cut-paper-collage-maker",
        body: "写真を少数の紙形、控えめな配色、大きな余白へと削ぎ落とします。",
      },
      {
        label: "写真をイラストに",
        href: "/photo-to-illustration",
        body: "すっきりした色面と手描きの線で、主役が伝わるイラストに。",
      },
      {
        label: "写真を油絵に",
        href: "/photo-to-oil-painting",
        body: "人物、ペット、静物を、筆のタッチが見えるデジタル油絵に。",
      },
      {
        label: "無料画像ツール",
        href: "/image-tools",
        body: "クリエイティブキャンバスに入る前に、切り抜き、変換、圧縮、分割をローカルで処理します。",
      },
    ],
  },
  ko: {
    eyebrow: "도구",
    title: "완성 이미지를 다시 편집 가능한 작업 재료로.",
    body: "Berryon 도구는 실제 제작 작업에 바로 연결됩니다. 레이어 분리, 서툰 낙서 변환, 컷 페이퍼 콜라주, 로컬 파일 정리 중 필요한 작업부터 시작하세요.",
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
    supportingTools: [
      {
        label: "사진을 크레용 그림으로",
        href: "/photo-to-crayon",
        body: "거친 파스텔 선과 넉넉한 여백으로 사진 속 주인공을 그려요.",
      },
      {
        label: "AI 캐릭터 시트 생성기",
        href: "/ai-character-sheet-generator",
        body: "캐릭터 참고 이미지 한 장으로 일관된 여러 시점, 표정, 의상 디테일, 색상 팔레트를 생성하세요.",
      },
      {
        label: "Clumsy Scribble 이미지 생성기",
        href: "/clumsy-scribble-generator",
        body: "사진을 마우스로 그린 듯 일부러 서툰 MS Paint 스타일 낙서로 바꿉니다.",
      },
      {
        label: "컷 페이퍼 콜라주",
        href: "/cut-paper-collage-maker",
        body: "사진을 몇 개의 종이 모양, 절제된 색상, 넓은 여백으로 단순화합니다.",
      },
      {
        label: "사진을 일러스트로",
        href: "/photo-to-illustration",
        body: "깔끔한 색면과 손그림 선으로 피사체가 돋보이는 일러스트를 만들어요.",
      },
      {
        label: "사진을 유화로",
        href: "/photo-to-oil-painting",
        body: "인물, 반려동물, 정물을 붓 자국이 보이는 디지털 유화로 바꿔요.",
      },
      {
        label: "무료 이미지 도구",
        href: "/image-tools",
        body: "크리에이티브 캔버스에 넣기 전에 자르기, 변환, 압축, 분할을 로컬에서 처리하세요.",
      },
    ],
  },
} as const satisfies Record<MarketingLocale, HomeToolsCopy>;
