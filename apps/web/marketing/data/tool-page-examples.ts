import type { MarketingLocale } from "../lib/i18n";
import { getAgeFilterExamples } from "./age-filter-examples";
import { bigHeadPhotoSlug, getBigHeadPhotoExamples } from "./big-head-photo";
import {
  getPhotoRestorationExamples,
  getProductPhotographyExamples,
} from "./commercial-tool-examples";
import { getDesignStyleExamples } from "./design-style-tools";
import {
  getBaldFilterExamples,
  getBuzzCutFilterExamples,
  getHairColorExamples,
} from "./filter-examples";
import { futureArtSlug, getFutureArtComparison, getFutureArtGallery } from "./future-art";
import { getPhotoArtExamples } from "./photo-art-tools";
import { getRetroPosterExamples, retroPosterSlug } from "./retro-geometric-poster";
import { backgroundRemoverExampleSection } from "./tool-page-background-remover-examples";
import { cyanotypeExampleSection } from "./tool-page-cyanotype-examples";
import { eightiesExampleSection } from "./tool-page-eighties-examples";
import { etchingExampleSection } from "./tool-page-etching-examples";
import { linocutExampleSection } from "./tool-page-linocut-examples";
import { risographExampleSection } from "./tool-page-risograph-examples";
import { silkscreenExampleSection } from "./tool-page-silkscreen-examples";
import { stippleExampleSection } from "./tool-page-stipple-examples";
import { upscaleExampleSection } from "./tool-page-upscale-examples";
import { woodcutExampleSection } from "./tool-page-woodcut-examples";

type LocalizedText = {
  en: string;
  "zh-CN"?: string;
  ja?: string;
  ko?: string;
};

type RawExample = {
  afterAlt: string | LocalizedText;
  afterSrc: string;
  beforeAlt: string | LocalizedText;
  beforeSrc: string;
  note: LocalizedText;
  placement?: "review";
  title: LocalizedText;
};

export type RawExampleSection = {
  afterLabel: LocalizedText;
  backdropCheckerboard?: LocalizedText;
  backdropDark?: LocalizedText;
  backdropLabel?: LocalizedText;
  beforeLabel: LocalizedText;
  body: LocalizedText;
  eyebrow: LocalizedText;
  examples: RawExample[];
  title: LocalizedText;
};

type RawGalleryExample = {
  alt: LocalizedText;
  note: LocalizedText;
  src: string;
  structure: LocalizedText;
  title: LocalizedText;
};

type RawGallerySection = {
  body: LocalizedText;
  examples: RawGalleryExample[];
  title: LocalizedText;
};

export type ToolPageExample = {
  aspectRatio?: string;
  afterAlt: string;
  afterSrc: string;
  beforeAlt: string;
  beforeSrc: string;
  note: string;
  placement?: "review";
  title: string;
};

export type ToolPageExampleSection = {
  afterLabel: string;
  backdropCheckerboard?: string;
  backdropDark?: string;
  backdropLabel?: string;
  beforeLabel: string;
  body: string;
  eyebrow: string;
  examples: ToolPageExample[];
  title: string;
};

export type ToolPageGallerySection = {
  body: string;
  examples: Array<{
    alt: string;
    note: string;
    src: string;
    structure: string;
    title: string;
  }>;
  title: string;
};

const sections: Record<string, RawExampleSection> = {
  "ai-background-remover": backgroundRemoverExampleSection,
  "ai-watermark-remover": {
    eyebrow: {
      en: "ON STILLS YOU CAN EDIT",
      "zh-CN": "你有权编辑的画面",
      ja: "編集できる静止画",
      ko: "편집할 수 있는 스틸",
    },
    title: {
      en: "Sneaker proofs, travel photos, desk renders.",
      "zh-CN": "球鞋商品图、旅行照片、桌面渲染。",
      ja: "スニーカー校正、旅の写真、デスクのレンダー。",
      ko: "스니커 교정본, 여행 사진, 데스크 렌더.",
    },
    body: {
      en: "Only for images you own or may edit. Stock watermarks, signatures, and copyright lines stay.",
      "zh-CN": "只用于你拥有或可以编辑的图片。图库水印、签名和版权行会留下来。",
      ja: "所有または編集できる画像だけ。ストックの透かし、署名、著作権表示は残します。",
      ko: "소유했거나 편집할 수 있는 이미지만. 스톡 워터마크, 서명, 저작권 표시는 남습니다.",
    },
    beforeLabel: { en: "MARKED", "zh-CN": "有标记", ja: "マークあり", ko: "표시 있음" },
    afterLabel: { en: "REMOVED", "zh-CN": "已去除", ja: "除去後", ko: "제거 후" },
    examples: [
      {
        title: {
          en: "Sneaker proof stamp",
          "zh-CN": "球鞋校样章",
          ja: "スニーカーの校正印",
          ko: "스니커 교정 스탬프",
        },
        note: {
          en: "The PROOF stamp is your review mark. The tongue label is product text, so it stays.",
          "zh-CN": "PROOF 章是你自己的审稿标记。鞋舌上的商品文字会留下来。",
          ja: "PROOF の印は自分の校正マークです。タンの商品文字はそのまま残します。",
          ko: "PROOF 스탬프는 자신의 교정 표시입니다. 텅의 상품 글자는 남습니다.",
        },
        beforeSrc: "/ai-watermark-remover/sneaker-proof-before.webp",
        beforeAlt: "Cobalt high-top sneaker packshot with a red PROOF review stamp",
        afterSrc: "/ai-watermark-remover/sneaker-proof-after.webp",
        afterAlt: "The same sneaker packshot after the PROOF stamp was removed",
      },
      {
        title: {
          en: "Travel corner mark",
          "zh-CN": "旅行照片角标",
          ja: "旅写真のコーナーマーク",
          ko: "여행 사진 코너 마크",
        },
        note: {
          en: "Only when you added the corner logo and clock. A mark on someone else's photo is not a target.",
          "zh-CN": "只去掉你自己加上的角标和时间。别人照片上的店标不是处理对象。",
          ja: "自分で入れた角ロゴと時刻だけ。他人の写真にある店のロゴは対象外です。",
          ko: "직접 넣은 코너 로고와 시각만. 다른 사람 사진의 가게 로고는 대상이 아닙니다.",
        },
        beforeSrc: "/ai-watermark-remover/travel-stamp-before.webp",
        beforeAlt: "Night-market noodle bowl with a corner logo and timestamp",
        afterSrc: "/ai-watermark-remover/travel-stamp-after.webp",
        afterAlt: "The same night-market photo after the corner logo and timestamp were removed",
      },
      {
        title: {
          en: "Tiled PREVIEW overlay",
          "zh-CN": "PREVIEW 平铺字",
          ja: "PREVIEW のタイル",
          ko: "PREVIEW 타일",
        },
        note: {
          en: "Tiled PREVIEW is a draft export you made, not a third-party rights notice.",
          "zh-CN": "平铺的 PREVIEW 是你自己的草稿导出，不是第三方的权利声明。",
          ja: "敷き詰められた PREVIEW は自分の下書き書き出しであり、第三者の権利表示ではありません。",
          ko: "깔린 PREVIEW는 직접 만든 초안 출력물이며, 제삼자의 권리 표시가 아닙니다.",
        },
        beforeSrc: "/ai-watermark-remover/desk-preview-before.webp",
        beforeAlt: "Amber portable speaker on a sunlit desk under a tiled PREVIEW overlay",
        afterSrc: "/ai-watermark-remover/desk-preview-after.webp",
        afterAlt: "The same desk render after the tiled PREVIEW overlay was removed",
      },
    ],
  },
  "ai-image-upscaler": upscaleExampleSection,
  "photo-to-cartoon": {
    eyebrow: { en: "PHOTO TO CARTOON EXAMPLES", "zh-CN": "照片转卡通示例" },
    title: {
      en: "Three people, three scenes, three cartoon styles you can tell apart at a glance.",
      "zh-CN": "三个真人、三个场景、三种一眼能分开的卡通风格。",
    },
    body: {
      en: "Chibi changes proportions, retro comics use ink and halftone, and claymation rebuilds the whole scene as a physical miniature.",
      "zh-CN": "Q 版改变头身比例，美漫依靠粗墨线和网点，黏土定格则把整个场景重做成手工微缩模型。",
    },
    beforeLabel: { en: "PHOTO", "zh-CN": "照片" },
    afterLabel: { en: "CARTOON", "zh-CN": "卡通" },
    examples: [
      {
        title: { en: "Chibi social avatar", "zh-CN": "Q 版社媒头像" },
        note: {
          en: "An oversized head, compact shoulders, and sticker-like contours create a playful avatar while preserving the key face and outfit cues.",
          "zh-CN": "用夸张头身比、紧凑肩线和贴纸轮廓做成 Q 版头像，同时保留关键五官和服装特征。",
        },
        beforeSrc: "/tool-examples/cartoon-woman-studio-before.webp",
        beforeAlt: "Studio close-up portrait before chibi conversion",
        afterSrc: "/tool-examples/cartoon-woman-studio-after-chibi.webp",
        afterAlt: "Studio portrait redrawn as a chibi social avatar",
      },
      {
        title: { en: "Retro comic city scene", "zh-CN": "复古美漫城市场景" },
        note: {
          en: "Heavy ink, halftone dots, and hard color blocks turn both the person and coffee-shop street into a printed comic panel.",
          "zh-CN": "用粗墨线、印刷网点和硬朗色块，把人物与咖啡店街景一起变成复古漫画分镜。",
        },
        beforeSrc: "/tool-examples/cartoon-man-city-before.webp",
        beforeAlt: "City coffee-shop portrait before retro comic conversion",
        afterSrc: "/tool-examples/cartoon-man-city-after-comic.webp",
        afterAlt: "City portrait redrawn as a retro comic panel",
      },
      {
        title: { en: "Claymation coastal walk", "zh-CN": "黏土定格海边全身" },
        note: {
          en: "Visible clay texture, hand-shaped curls, and a miniature coastal set make the full-body scene feel physically crafted.",
          "zh-CN": "可见的黏土纹理、手捏卷发和微缩海岸布景，让整个全身场景呈现真实手作感。",
        },
        beforeSrc: "/tool-examples/cartoon-woman-coast-before.webp",
        beforeAlt: "Full-body coastal lifestyle photo before claymation conversion",
        afterSrc: "/tool-examples/cartoon-woman-coast-after-clay.webp",
        afterAlt: "Coastal lifestyle photo rebuilt as clay stop-motion animation",
      },
    ],
  },
  "ai-80s-style": eightiesExampleSection,
  "game-camera": {
    eyebrow: {
      en: "OPEN-WORLD PHOTO MODE",
      "zh-CN": "开放世界拍照模式",
      ja: "オープンワールド・フォトモード",
      ko: "오픈월드 포토 모드",
    },
    title: {
      en: "Real travel shots rebuilt as handheld adventure screenshots.",
      "zh-CN": "真实旅行实拍，变成掌机开放世界冒险截图。",
      ja: "実写の旅写真を携帯ゲーム機の冒険スクリーンショットに。",
      ko: "실제 여행 사진을 오픈월드 어드벤처 스크린샷으로.",
    },
    body: {
      en: "Keeps the original framing, terrain silhouettes, and people while translating the scene into cel-shaded game lighting and subtle HUD.",
      "zh-CN": "保留原图构图、山川轮廓与人物位置，重绘成赛璐璐游戏光影与清爽游戏 HUD。",
      ja: "構図や地形・人物の位置を保ったまま、セルシェーディングと控えめなHUDで再現します。",
      ko: "원본 구도와 지형·인물 위치를 유지하면서 셀 셰이딩 조명과 깔끔한 HUD로 재구성합니다.",
    },
    beforeLabel: { en: "PHOTO", "zh-CN": "实拍原图", ja: "元写真", ko: "원본 사진" },
    afterLabel: { en: "GAME SHOT", "zh-CN": "游戏截图", ja: "ゲーム風", ko: "게임 샷" },
    examples: [
      {
        title: {
          en: "Alpine trail overlook",
          "zh-CN": "雪山步道远眺",
          ja: "アルプス登山道",
          ko: "설산 트레일 전망",
        },
        note: {
          en: "Preserves the hut doorway, hiker silhouette, and jagged alpine range as a third-person photo-mode capture.",
          "zh-CN": "保留木屋门框、徒步者背影与雪山轮廓，呈现第三人称游戏拍照模式视角。",
          ja: "山小屋の入口や登山者、雪山の稜線を保ちながら三人称フォトモード風に仕上げます。",
          ko: "산장 문틀과 등산객 실루엣, 설산 능선을 유지한 3인칭 포토 모드 화면입니다.",
        },
        beforeSrc: "/game-camera/mountain-hiker-before.webp",
        beforeAlt: "Hiker standing on a rocky alpine trail looking out over snow-capped mountains",
        afterSrc: "/game-camera/mountain-hiker-after.webp",
        afterAlt: "The same alpine hiker scene rendered as an open-world adventure game screenshot",
      },
      {
        title: {
          en: "Highland lake vista",
          "zh-CN": "高山湖泊全景",
          ja: "高原の湖",
          ko: "고원 호수 전경",
        },
        note: {
          en: "Turns an empty mountain-lake landscape into a bright open-world exploration vista without inventing foreground characters.",
          "zh-CN": "纯风景原图保留开阔山湖视野，不强行塞入人物，自然叠加探索发现提示与小地图。",
          ja: "人物のいない湖の風景を、キャラクターを足さずに明るい探索ビューへと変換します。",
          ko: "인물이 없는 산호수 풍경을 캐릭터 추가 없이 밝은 오픈월드 탐험 화면으로 바꿉니다.",
        },
        beforeSrc: "/game-camera/alpine-lake-before.webp",
        beforeAlt: "Snowy mountain range reflected across a quiet highland lake",
        afterSrc: "/game-camera/alpine-lake-after.webp",
        afterAlt: "The same highland lake rendered as a cel-shaded open-world game screenshot",
      },
    ],
  },
  "ai-vintage-poster-maker": {
    eyebrow: {
      en: "PHOTO TO VINTAGE POSTER",
      "zh-CN": "照片转复古海报",
      ja: "写真からヴィンテージポスターへ",
      ko: "사진을 빈티지 포스터로",
    },
    title: {
      en: "Keep the subject. Change the visual language.",
      "zh-CN": "保留主体，重做整套视觉语言。",
      ja: "被写体を残し、ビジュアル言語を変える。",
      ko: "피사체는 유지하고 시각 언어를 바꾸세요.",
    },
    body: {
      en: "Each pair keeps the source photo visible, then shows the generated print beside it. Portrait, fashion, sport, food, travel, and still life make the range clear—without framed mockups.",
      "zh-CN":
        "每一组都保留源照片，再并排展示生成后的印刷海报。人像、穿搭、运动、食物、旅行和静物共同说明适用范围，不使用装裱样机。",
      ja: "各例で元写真を残し、生成した印刷ポスターを並べて比較します。人物、ファッション、スポーツ、フード、旅行、静物まで、額装モックアップなしで幅を示します。",
      ko: "각 사례는 원본 사진을 유지하고 생성된 인쇄 포스터를 나란히 보여줍니다. 인물, 패션, 스포츠, 음식, 여행, 정물까지 액자 목업 없이 활용 범위를 확인할 수 있습니다.",
    },
    beforeLabel: { en: "PHOTO", "zh-CN": "原始照片", ja: "元の写真", ko: "원본 사진" },
    afterLabel: {
      en: "VINTAGE PRINT",
      "zh-CN": "复古印刷海报",
      ja: "ヴィンテージ印刷",
      ko: "빈티지 인쇄",
    },
    examples: [
      {
        title: {
          en: "Lemons to vintage print",
          "zh-CN": "柠檬静物转复古印刷",
          ja: "レモンの静物写真をレトロ印刷に",
          ko: "레몬 정물을 빈티지 인쇄물로",
        },
        note: {
          en: "The lemons and striped bowl keep their arrangement while grainy ink and warm paper transform the photograph.",
          "zh-CN": "保留柠檬与条纹碗的排列，用粗网点、油墨和暖色纸张重构照片。",
          ja: "レモンと縞模様の器の配置を残し、粗い網点と温かな紙の質感で再構成します。",
          ko: "레몬과 줄무늬 그릇의 배치는 유지하고 거친 망점과 따뜻한 종이 질감으로 재구성합니다.",
        },
        beforeSrc: "/style-collection/vintage-before.webp",
        beforeAlt: "Photograph of lemons in a striped bowl against a blue background",
        afterSrc: "/style-collection/vintage-after.webp",
        afterAlt: "Lemons and striped bowl transformed into a vintage print",
      },
      {
        title: {
          en: "Musician portrait to concert poster",
          "zh-CN": "音乐人肖像转演出海报",
          ja: "ミュージシャンの肖像をライブポスターに",
          ko: "뮤지션 인물을 공연 포스터로",
        },
        note: {
          en: "The face, short hair, black shirt, and direct gaze remain recognizable while four inks and coarse halftone turn the portrait into a live-session print.",
          "zh-CN":
            "面孔、短发、黑色上衣和直视镜头的神态都被保留，再用四色油墨和粗网点重构成演出印刷海报。",
          ja: "顔、短い髪、黒いシャツ、正面を見つめる表情を保ち、4 色インクと粗い網点でライブ告知の印刷物に再構成します。",
          ko: "얼굴, 짧은 머리, 검은 셔츠와 정면 시선을 유지하면서 네 가지 잉크와 거친 망점으로 공연 인쇄물로 재구성합니다.",
        },
        beforeSrc: "/vintage-poster/portrait-original.webp",
        beforeAlt: "Natural studio portrait of an East Asian female musician",
        afterSrc: "/vintage-poster/portrait-after.webp",
        afterAlt: "Musician portrait transformed into a limited-ink concert poster",
      },
      {
        title: {
          en: "Street style to editorial poster",
          "zh-CN": "街头穿搭转编辑海报",
          ja: "ストリートスナップをエディトリアルポスターに",
          ko: "스트리트 패션을 에디토리얼 포스터로",
        },
        note: {
          en: "The natural walking pose and cobalt jacket stay intact while the overpass becomes a restrained blue-and-red fashion print.",
          "zh-CN": "自然步态和钴蓝外套保持不变，天桥场景则被重构成克制的蓝红双色时装印刷画。",
          ja: "自然な歩き姿とコバルトブルーのジャケットを残し、歩道橋を抑制の効いた青と赤のファッション印刷に変えます。",
          ko: "자연스러운 걸음과 코발트색 재킷은 유지하고 육교 장면은 절제된 파랑과 빨강의 패션 인쇄물로 바꿉니다.",
        },
        beforeSrc: "/vintage-poster/city-walk-original.webp",
        beforeAlt: "Full-body urban fashion photograph on a concrete overpass",
        afterSrc: "/vintage-poster/city-walk-after.webp",
        afterAlt: "Urban fashion photograph transformed into a vintage editorial poster",
      },
      {
        title: {
          en: "Running photo to sports campaign",
          "zh-CN": "跑步照片转运动海报",
          ja: "ランニング写真をスポーツ広告に",
          ko: "러닝 사진을 스포츠 캠페인으로",
        },
        note: {
          en: "The runner, low camera angle, stadium steps, and shoe construction remain believable while graphic strokes add campaign energy.",
          "zh-CN": "人物、低机位、看台台阶和跑鞋结构仍然可信，再以图形笔触增加运动广告的张力。",
          ja: "ランナー、ローアングル、スタジアムの階段、シューズの構造を自然に保ち、グラフィックなストロークで広告の勢いを加えます。",
          ko: "러너, 로우 앵글, 경기장 계단과 러닝화 구조를 자연스럽게 유지하고 그래픽 스트로크로 캠페인의 에너지를 더합니다.",
        },
        beforeSrc: "/vintage-poster/running-original.webp",
        beforeAlt: "Low-angle photograph of an East Asian woman running stadium steps",
        afterSrc: "/vintage-poster/running-after.webp",
        afterAlt: "Running photograph transformed into a halftone athletic poster",
      },
      {
        title: {
          en: "Café still life to menu poster",
          "zh-CN": "咖啡静物转咖啡馆海报",
          ja: "カフェの静物写真をメニューポスターに",
          ko: "카페 정물을 메뉴 포스터로",
        },
        note: {
          en: "Iced coffee, citrus pastry, crumbs, and window shadows keep their arrangement while warm offset colors make a finished café graphic.",
          "zh-CN": "冰咖啡、柑橘挞、碎屑和窗边阴影维持原有关系，再用暖色胶印语言完成咖啡馆海报。",
          ja: "アイスコーヒー、柑橘のタルト、パンくず、窓辺の影の配置を保ち、暖色のオフセット印刷で完成したカフェグラフィックにします。",
          ko: "아이스커피, 시트러스 타르트, 부스러기와 창가 그림자의 배치를 유지하면서 따뜻한 오프셋 색감의 카페 그래픽으로 완성합니다.",
        },
        beforeSrc: "/vintage-poster/coffee-original.webp",
        beforeAlt: "Natural window-light photograph of iced coffee and a citrus pastry",
        afterSrc: "/vintage-poster/coffee-after.webp",
        afterAlt: "Coffee and pastry still life transformed into a mid-century café poster",
      },
      {
        title: {
          en: "Coastal street to travel poster",
          "zh-CN": "海滨街景转旅行海报",
          ja: "海辺の街並みを旅行ポスターに",
          ko: "해안 거리 사진을 여행 포스터로",
        },
        note: {
          en: "The descending street, utility lines, bus, pedestrians, and sea remain in place while the photograph becomes a restrained travel lithograph.",
          "zh-CN": "下坡街道、电线、巴士、行人和海面的位置都被保留，照片则转化成克制的旅行石版画。",
          ja: "坂道、電線、バス、歩行者、海の位置を保ったまま、写真を抑制の効いた旅行リトグラフに変換します。",
          ko: "내리막길, 전선, 버스, 보행자와 바다의 위치를 유지한 채 사진을 절제된 여행 석판화로 바꿉니다.",
        },
        beforeSrc: "/vintage-poster/coastal-original.webp",
        beforeAlt: "Natural travel photograph of a coastal street descending toward the sea",
        afterSrc: "/vintage-poster/coastal-after.webp",
        afterAlt: "Coastal street photograph transformed into a vintage travel poster",
      },
      {
        title: {
          en: "Coastal car to travel poster",
          "zh-CN": "海岸轿车转旅行海报",
          ja: "海辺の車を旅行ポスターに",
          ko: "해안 차량을 여행 포스터로",
        },
        note: {
          en: "The saloon, the empty seafront, and the lamp post keep their places; the sky turns warm cream and the water prints in blue halftone.",
          "zh-CN": "轿车、空旷的海岸线和路灯位置不变，天空转成暖奶油色，海面以蓝色网点印出。",
          ja: "セダン、静かな海辺、街灯の位置はそのまま。空は温かいクリーム色に、海は青いハーフトーンで印刷されます。",
          ko: "세단과 한적한 해안, 가로등은 그대로이고 하늘은 따뜻한 크림색, 바다는 푸른 하프톤으로 인쇄됩니다.",
        },
        beforeSrc: "/vintage-poster/coastal-car-original.webp",
        beforeAlt: "White saloon parked beside the ocean under a bright sky",
        afterSrc: "/vintage-poster/coastal-car-after.webp",
        afterAlt: "Coastal car photograph turned into a warm 1970s travel poster",
      },
      {
        title: {
          en: "Protea stall to market poster",
          "zh-CN": "帝王花摊转市集海报",
          ja: "プロテアの売り場を市集ポスターに",
          ko: "프로테아 노점을 마켓 포스터로",
        },
        note: {
          en: "Protea bunches and the crate stay legible, while price cards flatten into blank labels and the background prints dark.",
          "zh-CN": "帝王花花束和木箱依旧可辨，价签压成空白标签，背景以深色印出。",
          ja: "プロテアの束と木箱は読み取れ、値札は空白のラベルになり、背景は暗く印刷されます。",
          ko: "프로테아 다발과 상자는 그대로 읽히고, 가격표는 빈 라벨이 되며 배경은 어둡게 인쇄됩니다.",
        },
        beforeSrc: "/vintage-poster/protea-stall-original.webp",
        beforeAlt: "Protea bunches for sale in a flower market crate",
        afterSrc: "/vintage-poster/protea-stall-after.webp",
        afterAlt: "Protea market photograph turned into a layered vintage market poster",
      },
    ],
  },
  "ai-risograph-generator": risographExampleSection,
  "ai-cyanotype-generator": cyanotypeExampleSection,
  "ai-stipple-generator": stippleExampleSection,
  "ai-woodcut-generator": woodcutExampleSection,
  "ai-etching-generator": etchingExampleSection,
  "ai-linocut-generator": linocutExampleSection,
  "ai-silkscreen-generator": silkscreenExampleSection,
  "cut-paper-collage-maker": {
    eyebrow: { en: "PAPER RESULTS", "zh-CN": "纸面结果" },
    title: {
      en: "Tulips, a cafe, a coast, then five more.",
      "zh-CN": "郁金香、咖啡馆、海岸，再加五组。",
    },
    body: {
      en: "Original on top, cut paper below. A few shapes and open paper keep each subject readable.",
      "zh-CN": "上图是原片，下图是剪纸。少量纸片和空白纸面保住每个主体。",
    },
    beforeLabel: { en: "ORIGINAL", "zh-CN": "原图" },
    afterLabel: { en: "AI CUT PAPER", "zh-CN": "AI 极简拼贴" },
    // Original photos: Pexels IDs 38290951, 34172424, 35536955, 37544024, 17228051, 24604400.
    examples: [
      {
        title: {
          en: "Tulips in cut paper",
          "zh-CN": "郁金香纸艺",
          ja: "チューリップの切り紙",
          ko: "튤립 종이 콜라주",
        },
        note: {
          en: "Tulips, a glass vase and a basket remain as paper shapes against a quiet background.",
          "zh-CN": "留下郁金香、玻璃瓶和篮子的形状，把繁杂背景变成纸面的留白。",
        },
        beforeSrc: "/style-collection/collage-before.webp",
        beforeAlt: "Pink tulips in a glass vase before cut-paper conversion",
        afterSrc: "/style-collection/collage-after.webp",
        afterAlt: "Tulips, vase and basket transformed into paper collage",
      },
      {
        title: { en: "Warm cafe portrait", "zh-CN": "暖调咖啡馆肖像" },
        note: {
          en: "Face, folded arms, watch, and one walnut block are enough to hold the original mood.",
          "zh-CN": "人物面部、叠放的手臂、手表和一块木色就足以保留原始氛围。",
        },
        beforeSrc: "/cut-paper-collage/cafe-original.webp",
        beforeAlt: "Woman resting at a cafe before minimalist cut paper conversion",
        afterSrc: "/cut-paper-collage/cafe-after.webp",
        afterAlt: "Cafe portrait reduced to a sparse cut paper collage",
      },
      {
        title: { en: "Seaside fashion story", "zh-CN": "海边时装故事" },
        note: {
          en: "The jacket, skirt, pose, and one sea line carry the whole fashion story.",
          "zh-CN": "只用夹克、长裙、姿势和一条海平线承载整个时装故事。",
        },
        beforeSrc: "/cut-paper-collage/coast-original.webp",
        beforeAlt: "Seaside fashion photograph before minimalist cut paper conversion",
        afterSrc: "/cut-paper-collage/coast-after.webp",
        afterAlt: "Seaside fashion scene reduced to a sparse cut paper collage",
      },
      {
        title: { en: "Mountain travel memory", "zh-CN": "山谷旅行记忆" },
        note: {
          en: "Two dark ridges, a lake strip, and two cloud marks replace the full landscape.",
          "zh-CN": "两块深色山脊、一条湖面和两笔云层取代完整风景。",
        },
        beforeSrc: "/cut-paper-collage/alpine-original.webp",
        beforeAlt: "Mountain and lake photograph before minimalist cut paper conversion",
        afterSrc: "/cut-paper-collage/alpine-after.webp",
        afterAlt: "Mountain landscape reduced to a sparse cut paper collage",
      },
      {
        title: { en: "Coffee and roses", "zh-CN": "咖啡与玫瑰" },
        note: {
          en: "One glass, three roses, and a cream paper plane distill the entire still life.",
          "zh-CN": "一只玻璃杯、三朵玫瑰和一块米色纸面概括整个静物场景。",
        },
        beforeSrc: "/cut-paper-collage/still-life-original.webp",
        beforeAlt: "Iced coffee and roses still life before minimalist cut paper conversion",
        afterSrc: "/cut-paper-collage/still-life-after.webp",
        afterAlt: "Coffee and roses reduced to a sparse cut paper collage",
      },
      {
        title: {
          en: "One gerbera, four paper shapes",
          "zh-CN": "一朵非洲菊，四块纸片",
          ja: "ガーベラ一本と四枚の紙",
          ko: "거베라 한 송이와 종이 네 장",
        },
        note: {
          en: "A single flower head, one stem strip, a pale vase and a shadow are all that survive.",
          "zh-CN": "只留下一个花头、一条花茎、一只浅色花瓶和一道影子。",
          ja: "花の頭、茎の一筋、淡い花瓶、影だけが残ります。",
          ko: "꽃 한 송이, 줄기 한 줄, 옅은 화병, 그림자만 남습니다.",
        },
        beforeSrc: "/cut-paper-collage/gerbera-original.webp",
        beforeAlt: "Single pink gerbera in a glass vase before minimalist cut paper conversion",
        afterSrc: "/cut-paper-collage/gerbera-after.webp",
        afterAlt: "The gerbera and vase reduced to four flat paper shapes",
      },
      {
        title: {
          en: "Bicycle against a vine wall",
          "zh-CN": "藤墙前的自行车",
          ja: "蔦の壁の前の自転車",
          ko: "담쟁이 벽 앞의 자전거",
        },
        note: {
          en: "Two wheel rings, a frame and a saddle hold the bicycle; the wall keeps two torn patches.",
          "zh-CN": "两个车轮、一副车架和一只车座撑起自行车；藤墙只剩下两块撕纸。",
          ja: "二つの車輪、フレーム、サドルで自転車を保ち、壁は二枚の破れた紙だけになります。",
          ko: "바퀴 두 개, 프레임, 안장이 자전거를 지키고 벽은 찢긴 종이 두 장만 남습니다.",
        },
        beforeSrc: "/cut-paper-collage/bicycle-original.webp",
        beforeAlt: "Green bicycle against a leafy wall before minimalist cut paper conversion",
        afterSrc: "/cut-paper-collage/bicycle-after.webp",
        afterAlt: "The bicycle and vine wall reduced to torn paper shapes",
      },
      {
        title: { en: "Misty forest path", "zh-CN": "雾中森林小径" },
        note: {
          en: "The untouched paper becomes fog; only the path, two trees, and moss blocks remain.",
          "zh-CN": "空白纸面直接成为雾，只保留小径、两棵树和几块苔绿色。",
        },
        beforeSrc: "/cut-paper-collage/forest-original.webp",
        beforeAlt: "Misty forest path before minimalist cut paper conversion",
        afterSrc: "/cut-paper-collage/forest-after.webp",
        afterAlt: "Misty forest path reduced to a sparse cut paper collage",
      },
    ],
  },
};

const gallerySections: Record<string, RawGallerySection> = {
  "ai-character-sheet-generator": {
    title: {
      en: "Six sheets, six jobs.",
      "zh-CN": "六张设定表，六种用途。",
      ja: "6枚の設定表、6つの用途。",
      ko: "여섯 장의 시트, 여섯 가지 용도.",
    },
    body: {
      en: "Published turnaround and reference layouts. This page makes one multi-view sheet from the character you upload.",
      "zh-CN": "已发布的转面和参考表版式。本页根据你上传的角色生成一张多视图设定表。",
      ja: "公開しているターンアラウンドと設定表の版です。このページは、アップロードしたキャラクターから多視点の設定表を1枚作ります。",
      ko: "공개된 캐릭터 턴어라운드와 레퍼런스 시트 레이아웃입니다. 이 페이지는 올린 캐릭터로 다각도 시트를 한 장 만듭니다.",
    },
    examples: [
      {
        src: "/character-sheet-examples/fantasy-ranger.webp",
        alt: {
          en: "Anime fantasy ranger turnaround sheet with front, side, and back views, action poses, equipment, expressions, and a palette",
          "zh-CN": "动漫奇幻游侠转面设定表，含正面、侧面、背面、动作姿势、装备、表情和配色",
          ja: "ファンタジーレンジャーのターンアラウンド設定表。正面、側面、背面、アクション、装備、表情、配色",
          ko: "판타지 레인저 턴어라운드 시트. 정면, 측면, 후면, 동작, 장비, 표정, 팔레트",
        },
        title: {
          en: "Anime turnaround",
          "zh-CN": "动漫转面",
          ja: "アニメのターンアラウンド",
          ko: "애니메이션 턴어라운드",
        },
        structure: {
          en: "Front, side, back, action poses, equipment",
          "zh-CN": "正面、侧面、背面、动作姿势、装备",
          ja: "正面、側面、背面、アクション、装備",
          ko: "정면, 측면, 후면, 동작, 장비",
        },
        note: {
          en: "One game character for illustration and animation reuse.",
          "zh-CN": "供插画和动画复用的同一个游戏角色。",
          ja: "イラストとアニメーションで再利用するゲームキャラクター用です。",
          ko: "일러스트와 애니메이션에서 재사용할 게임 캐릭터용입니다.",
        },
      },
      {
        src: "/character-sheet-examples/actor-continuity.webp",
        alt: {
          en: "Photoreal actor continuity sheet with a master portrait, profiles, expressions, wardrobe, and a color palette",
          "zh-CN": "真人演员连续性设定表，含主肖像、侧面、表情、服装和配色",
          ja: "実写俳優の連続性設定表。基準肖像、横顔、表情、衣装、配色",
          ko: "실사 배우 연속성 시트. 기준 초상, 측면, 표정, 의상, 팔레트",
        },
        title: {
          en: "Actor continuity",
          "zh-CN": "演员连续性",
          ja: "俳優の連続性",
          ko: "배우 연속성",
        },
        structure: {
          en: "Master portrait, profiles, expressions, wardrobe",
          "zh-CN": "主肖像、侧面、表情、服装",
          ja: "基準肖像、横顔、表情、衣装",
          ko: "기준 초상, 측면, 표정, 의상",
        },
        note: {
          en: "Keeps one performer's face and costume stable across shots.",
          "zh-CN": "让同一位演员的脸和服装在多个镜头里保持稳定。",
          ja: "複数ショットで同じ俳優の顔と衣装を揃えるための表です。",
          ko: "여러 샷에서 같은 배우의 얼굴과 의상을 고정하기 위한 시트입니다.",
        },
      },
      {
        src: "/character-sheet-examples/nonhuman-creature.webp",
        alt: {
          en: "Forest creature design sheet with orthographic views, movement studies, anatomy close-ups, scale, and a palette",
          "zh-CN": "森林生物设定表，含正交视图、运动、解剖特写、尺度和配色",
          ja: "森の生物の設定表。正投影、動き、体の細部、大きさ、配色",
          ko: "숲 생물 설정표. 정투상, 움직임, 신체 세부, 크기, 팔레트",
        },
        title: {
          en: "Creature anatomy",
          "zh-CN": "生物解剖",
          ja: "生物の体の構造",
          ko: "생물 해부",
        },
        structure: {
          en: "Orthographic views, gait, anatomy, scale",
          "zh-CN": "正交视图、步态、解剖、尺度",
          ja: "正投影、歩き方、体の構造、大きさ",
          ko: "정투상, 걸음, 신체 구조, 크기",
        },
        note: {
          en: "Built around anatomy and movement, not a human expression chart.",
          "zh-CN": "围绕解剖和运动，而不是人类表情表。",
          ja: "人の表情表ではなく、体の構造と動きのための表です。",
          ko: "사람 표정표가 아니라 신체 구조와 움직임을 위한 시트입니다.",
        },
      },
      {
        src: "/character-sheet-examples/courier-robot.webp",
        alt: {
          en: "Courier robot model sheet with orthographic views, an exploded parts diagram, joint range, and material notes",
          "zh-CN": "快递机器人结构设定表，含正交视图、零件爆炸图、关节范围和材质",
          ja: "配達ロボットの構造設定表。正投影、部品分解図、関節の可動範囲、材質",
          ko: "배달 로봇 구조 시트. 정투상, 부품 분해도, 관절 범위, 재질",
        },
        title: {
          en: "Robot construction",
          "zh-CN": "机器人结构",
          ja: "ロボットの構造",
          ko: "로봇 구조",
        },
        structure: {
          en: "Orthographic views, exploded parts, joints",
          "zh-CN": "正交视图、零件爆炸图、关节",
          ja: "正投影、分解図、関節",
          ko: "정투상, 분해도, 관절",
        },
        note: {
          en: "Parts, joint range, and materials stay readable.",
          "zh-CN": "零件、活动范围和材质可以对照着看。",
          ja: "部品、可動域、材質を照合するための表です。",
          ko: "부품, 가동 범위, 재질을 맞춰 보는 시트입니다.",
        },
      },
      {
        src: "/character-sheet-examples/brand-mascot.webp",
        alt: {
          en: "Cloud-shaped tea mascot sheet with emotions, actions, a turnaround, an icon-size test, shape rules, and colors",
          "zh-CN": "云朵造型茶饮吉祥物规范表，含表情、动作、转面、小尺寸测试、造型规则和配色",
          ja: "雲型ティーマスコットの指針。表情、動作、ターンアラウンド、縮小テスト、形のルール、配色",
          ko: "구름 모양 차 마스코트 시트. 표정, 동작, 턴어라운드, 축소 테스트, 형태 규칙, 색",
        },
        title: {
          en: "Brand mascot",
          "zh-CN": "品牌吉祥物",
          ja: "ブランドマスコット",
          ko: "브랜드 마스코트",
        },
        structure: {
          en: "Emotions, actions, icon-size test, shape rules",
          "zh-CN": "表情、动作、小尺寸测试、造型规则",
          ja: "表情、動作、縮小テスト、形のルール",
          ko: "표정, 동작, 축소 테스트, 형태 규칙",
        },
        note: {
          en: "The silhouette still has to read at icon size.",
          "zh-CN": "缩小到图标尺寸后，轮廓仍要认得出来。",
          ja: "アイコンの大きさでも輪郭が判別できる必要があります。",
          ko: "아이콘 크기에서도 실루엣이 읽혀야 합니다.",
        },
      },
      {
        src: "/character-sheet-examples/pixel-raccoon.webp",
        alt: {
          en: "Pixel-art raccoon engineer sprite sheet with directions, a walk cycle, action frames, expressions, a scale test, and a palette",
          "zh-CN": "像素浣熊工程师帧表，含方向、行走循环、动作帧、表情、尺度测试和配色",
          ja: "ピクセルアートのアライグマ技師スプライトシート。方向、歩行ループ、アクションのコマ、表情、縮尺テスト、配色",
          ko: "픽셀 아트 너구리 엔지니어 스프라이트 시트. 방향, 걷기 주기, 동작 프레임, 표정, 크기 테스트, 팔레트",
        },
        title: {
          en: "Pixel sprite sheet",
          "zh-CN": "像素帧表",
          ja: "ピクセルスプライトシート",
          ko: "픽셀 스프라이트 시트",
        },
        structure: {
          en: "Directions, walk cycle, action frames",
          "zh-CN": "方向、行走循环、动作帧",
          ja: "方向、歩行ループ、アクションのコマ",
          ko: "방향, 걷기 주기, 동작 프레임",
        },
        note: {
          en: "Baselines and a short palette have to hold at game scale.",
          "zh-CN": "基线和有限配色在游戏尺寸下仍要清楚。",
          ja: "ゲームサイズでも基準線と限られた色数が読み取れる必要があります。",
          ko: "게임 크기에서도 기준선과 제한된 색이 읽혀야 합니다.",
        },
      },
    ],
  },
};

export function getToolPageExampleSection(
  slug: string,
  locale: MarketingLocale,
): ToolPageExampleSection | null {
  if (slug === retroPosterSlug) return getRetroPosterExamples(locale);
  if (slug === bigHeadPhotoSlug) return getBigHeadPhotoExamples(locale);
  if (slug === futureArtSlug) return getFutureArtComparison(locale);
  if (slug === "ai-age-filter") return getAgeFilterExamples(locale);
  if (slug === "bald-filter") return getBaldFilterExamples(locale);
  if (slug === "buzz-cut-filter") return getBuzzCutFilterExamples(locale);
  if (slug === "ai-hair-color-changer") return getHairColorExamples(locale);
  if (slug === "ai-product-photography") return getProductPhotographyExamples(locale);
  if (slug === "photo-restoration") return getPhotoRestorationExamples(locale);
  const photoArtExamples = getPhotoArtExamples(slug, locale);
  if (photoArtExamples) return photoArtExamples;
  const designStyleExamples = getDesignStyleExamples(slug, locale);
  if (designStyleExamples) return designStyleExamples;
  const section = sections[slug];
  if (!section) return null;

  return {
    afterLabel: localize(section.afterLabel, locale),
    backdropCheckerboard: section.backdropCheckerboard
      ? localize(section.backdropCheckerboard, locale)
      : undefined,
    backdropDark: section.backdropDark ? localize(section.backdropDark, locale) : undefined,
    backdropLabel: section.backdropLabel ? localize(section.backdropLabel, locale) : undefined,
    beforeLabel: localize(section.beforeLabel, locale),
    body: localize(section.body, locale),
    eyebrow: localize(section.eyebrow, locale),
    examples: section.examples.map((example) => ({
      ...example,
      afterAlt: localizeAlt(example.afterAlt, locale),
      beforeAlt: localizeAlt(example.beforeAlt, locale),
      note: localize(example.note, locale),
      title: localize(example.title, locale),
    })),
    title: localize(section.title, locale),
  } satisfies ToolPageExampleSection;
}

export function getToolPageGallerySection(slug: string, locale: MarketingLocale) {
  if (slug === futureArtSlug) return getFutureArtGallery(locale);
  const section = gallerySections[slug];
  if (!section) return null;

  return {
    body: localize(section.body, locale),
    examples: section.examples.map((example) => ({
      ...example,
      alt: localize(example.alt, locale),
      note: localize(example.note, locale),
      structure: localize(example.structure, locale),
      title: localize(example.title, locale),
    })),
    title: localize(section.title, locale),
  } satisfies ToolPageGallerySection;
}

function localize(text: LocalizedText, locale: MarketingLocale) {
  return text[locale] ?? text.en;
}

function localizeAlt(text: string | LocalizedText, locale: MarketingLocale) {
  return typeof text === "string" ? text : localize(text, locale);
}
