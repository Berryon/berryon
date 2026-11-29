import type { MarketingLocale } from "../lib/i18n";
import { bigHeadPhotoStyle } from "./big-head-photo";
import { designStyleCollection } from "./design-style-collection";
import { futureArtStyle } from "./future-art";
import { retroPosterStyle } from "./retro-geometric-poster";

type StyleCollectionFaq = {
  question: string;
  answer: string;
};

type StyleCollectionLocaleCopy = {
  title: string;
  lead: string;
  description: string;
  seoTitle: string;
  eyebrow: string;
  before: string;
  after: string;
  action: string;
  back: string;
  backDesign: string;
  allTools: string;
  photo: string;
  count: string;
  note: string;
  faqTitle: string;
  faqs: readonly StyleCollectionFaq[];
};

// Hub copy only. Each card links to its own tool. Do not describe arbitrary style-reference NST.
export const styleCollectionCopy = {
  en: {
    title: "AI style transfer for your photo",
    lead: "Browse tactile photo styles—from risograph prints and woodcuts to claymation and editorial illustration—then open any dedicated tool to transform your own photo.",
    description:
      "AI style transfer collection for your photos. Pick a curated preset look—oil painting, anime, cyanotype, or clay—open its tool, and generate.",
    seoTitle: "AI Style Transfer — Style Transfer AI | Berryon",
    eyebrow: "AI STYLE TRANSFER",
    before: "Original",
    after: "Result",
    action: "Try with your photo",
    back: "All photo styles",
    backDesign: "All design tools",
    allTools: "All tools",
    photo: "Photo",
    count: "styles to try",
    note: "Choose a style → Upload a photo → Generate",
    faqTitle: "AI style transfer, in plain terms",
    faqs: [
      {
        question: "What does AI style transfer mean on this page?",
        answer:
          "Pick a named photo style, open that tool, and upload one photo. AI image style transfer on Berryon is that handoff. This hub only lists the looks. The linked page generates the image.",
      },
      {
        question: "Can I upload a style reference image?",
        answer:
          "No. Classical neural style transfer usually pairs your photo with a separate style image. Photo style transfer here uses the preset on the tool you open, not an image you supply as the style. This hub also does not do video style transfer.",
      },
      {
        question: "Does it work in a mobile browser?",
        answer:
          "Yes. The collection and the linked style tools open in a mobile browser. AI styles still need a sign-in and a photo upload. There is no separate app to install.",
      },
      {
        question: "How do credits work?",
        answer:
          "New accounts receive 100 permanent credits once. Daily credit rewards are off. AI styles need a sign-in, and that tool page shows the credit estimate before you generate. ASCII art and pixel dithering run in the browser and do not spend generation credits. This hub does not charge by itself.",
      },
      {
        question: "Where do I get the result?",
        answer:
          "On the style tool the card opens, such as anime, oil painting, woodcut, or stipple. /styles is the collection. It is not one generator for every look, and the cards do not all run as a single shared model on this page.",
      },
    ],
  },
  "zh-CN": {
    title: "给你的照片换一种视觉语言",
    lead: "从孔版印刷、木刻版画到黏土定格与手绘插画——挑一种合眼缘的画风，点开对应工具上传照片即可重绘。",
    description:
      "精选照片 AI 风格迁移合集：油画、动漫、蓝晒、孔版印刷与黏土定格。选定一种预设风格，进入专属工具页上传照片即可生成。",
    seoTitle: "AI 风格迁移合集 — 照片转插画、版画与油画 | Berryon",
    eyebrow: "AI 风格迁移",
    before: "原图",
    after: "效果",
    action: "上传照片试试",
    back: "全部照片风格",
    backDesign: "全部设计工具",
    allTools: "全部工具",
    photo: "摄影",
    count: "种风格，随你挑",
    note: "选风格 → 上传照片 → 生成图片",
    faqTitle: "关于风格迁移合集",
    faqs: [
      {
        question: "这一页和具体工具页是什么关系？",
        answer:
          "这里是风格目录：选定喜欢的画风后，点卡片进入对应的专属工具页上传照片生成，无需自己反复调提示词。",
      },
      {
        question: "可以另外上传一张“风格参考图”吗？",
        answer:
          "这里每个工具都使用独立打磨的固定风格配方，不需要额外上传风格图，也不支持视频风格迁移。如果想自由混搭参考图，可以直接在画布里操作。",
      },
      {
        question: "手机浏览器能用吗？",
        answer:
          "可以。风格目录和各个工具页都支持手机浏览器直接打开，无需安装独立应用；AI 生成前需要登录并上传照片。",
      },
      {
        question: "生成要消耗积分吗？",
        answer:
          "新账号注册后会一次性获得 100 永久积分（无每日签到赠送）。AI 风格在提交前会显示明确估价；ASCII 字符画、像素抖动等本地工具在浏览器内运行，完全免费。浏览目录本身不扣费。",
      },
      {
        question: "生成结果会在哪里出现？",
        answer:
          "结果直接出现在你打开的对应工具页里（例如动漫、油画、木刻或点绘），随后可以下载，也可以一键带进 Berryon 画布继续细改。",
      },
    ],
  },
  ja: {
    title: "写真に、新しい表現の質感を。",
    lead: "リソグラフや木版画、クレイアニメ、手描きイラストまで。気になる画風を選び、専用ツールで写真を1枚アップロードするだけで仕上げられます。",
    description:
      "写真のAIスタイル変換コレクション。油彩、アニメ、サイアノタイプ、木版画など好みの画風を選び、専用ページで写真を変換できます。",
    seoTitle: "AIスタイル変換コレクション — 写真を版画・油絵・アニメに | Berryon",
    eyebrow: "AIスタイル変換",
    before: "元の写真",
    after: "変換後",
    action: "自分の写真で試す",
    back: "すべての写真スタイル",
    backDesign: "すべてのデザインツール",
    allTools: "すべてのツール",
    photo: "撮影",
    count: "種類のスタイル",
    note: "スタイルを選ぶ → 写真をアップロード → 生成",
    faqTitle: "AIスタイル変換について",
    faqs: [
      {
        question: "このページでは何ができますか？",
        answer:
          "画風ごとの作例を見比べて、使いたい専用ツールを開くためのコレクションです。生成はリンク先の各ツールページで行われます。",
      },
      {
        question: "別の画像をスタイル参照として使えますか？",
        answer:
          "各ページは検証済みの固定レシピで変換するため、2枚目のスタイル画像や動画変換には対応していません。自由な参照組み合わせはキャンバスで行えます。",
      },
      {
        question: "スマホのブラウザで使えますか？",
        answer:
          "はい。一覧も各ツールページもモバイルブラウザでそのまま開けます。AIスタイルはログインと写真のアップロードが必要です。",
      },
      {
        question: "クレジットはかかりますか？",
        answer:
          "新規アカウントには永続クレジット 100 が一度だけ付与されます。AIスタイルは生成前に必要クレジットを表示し、ASCIIアートやピクセルディザはブラウザ内で無料実行できます。",
      },
      {
        question: "結果はどこに出ますか？",
        answer:
          "開いた各スタイルツールのページ上に生成されます。そのまま保存することも、Berryonのキャンバスへ送って編集を続けることもできます。",
      },
    ],
  },
  ko: {
    title: "내 사진에 새로운 화풍을 입히세요",
    lead: "리소그래프, 우드컷 판화부터 클레이 애니메이션과 손그림 일러스트까지. 마음에 드는 스타일을 고르고 전용 도구에서 사진 한 장만 올리면 됩니다.",
    description:
      "사진 AI 스타일 변환 컬렉션. 유화, 애니메이션, 시아노타입, 목판화 등 원하는 화풍을 선택해 전용 도구에서 바로 변환해 보세요.",
    seoTitle: "AI 스타일 변환 컬렉션 — 사진을 판화·유화·애니로 | Berryon",
    eyebrow: "AI 스타일 변환",
    before: "원본",
    after: "결과",
    action: "내 사진으로 만들기",
    back: "모든 사진 스타일",
    backDesign: "모든 디자인 도구",
    allTools: "모든 도구",
    photo: "사진",
    count: "가지 스타일",
    note: "스타일 선택 → 사진 업로드 → 이미지 생성",
    faqTitle: "AI 스타일 변환, 짧게",
    faqs: [
      {
        question: "이 페이지는 어떻게 사용하나요?",
        answer:
          "원하는 사진 화풍을 비교해 고른 뒤, 카드를 눌러 연결된 전용 도구 페이지에서 사진을 올려 생성하는 카탈로그입니다.",
      },
      {
        question: "별도의 스타일 참고 이미지를 올릴 수 있나요?",
        answer:
          "각 도구는 미리 검증된 고정 레시피로 변환하므로 두 번째 스타일 이미지나 영상 변환은 지원하지 않습니다. 자유로운 레퍼런스 조합은 캔버스에서 할 수 있습니다.",
      },
      {
        question: "모바일 브라우저에서 되나요?",
        answer:
          "됩니다. 컬렉션과 각 스타일 도구 모두 별도 앱 없이 모바일 브라우저에서 열리며, AI 변환은 로그인 후 사진을 올려 실행합니다.",
      },
      {
        question: "크레딧이 드나요?",
        answer:
          "새 계정은 영구 크레딧 100을 한 번 받습니다. AI 스타일은 실행 전 예상 크레딧을 보여 주며, ASCII 문자 아트와 픽셀 디더링은 브라우저에서 무료로 동작합니다.",
      },
      {
        question: "결과는 어디에 나오나요?",
        answer:
          "선택한 스타일 도구 페이지에 바로 생성됩니다. 이미지로 저장하거나 Berryon 캔버스로 가져가 이어서 편집할 수 있습니다.",
      },
    ],
  },
} satisfies Record<MarketingLocale, StyleCollectionLocaleCopy>;

// Each cover is a distinct photograph and its generated transformation.
// Photography credits, license and generation provenance: docs/marketing/style-collection-assets.md.
export const styleCollection = [
  futureArtStyle,
  retroPosterStyle,
  bigHeadPhotoStyle,
  ...designStyleCollection,
  {
    id: "crayon",
    route: "/photo-to-crayon",
    beforeSrc: "/photo-to-crayon/bicycle-original.webp",
    afterSrc: "/photo-to-crayon/example-1.webp",
    position: "50% 50%",
    photographer: "Mehmet Guzel",
    sourceUrl: "https://unsplash.com/photos/yG_Iv4a1HO4",
    copy: {
      en: ["Pastel crayon", "A flower-filled bicycle, a few grainy lines, and open paper."],
      "zh-CN": ["粉彩蜡笔", "一辆载花单车，几笔颗粒线条，留在空白纸上。"],
      ja: ["パステルクレヨン", "花かごの自転車を、粒のある線と白い余白に。"],
      ko: ["파스텔 크레용", "꽃바구니 자전거를 거친 선과 하얀 여백으로 담아요."],
    },
  },
  {
    id: "illustration",
    route: "/photo-to-illustration",
    beforeSrc: "/photo-to-illustration/burano-original.webp",
    afterSrc: "/photo-to-illustration/example-1.webp",
    position: "50% 50%",
    photographer: "Kevin Schmid",
    sourceUrl: "https://unsplash.com/photos/9WicLhY0tI8",
    copy: {
      en: [
        "Hand-drawn illustration",
        "Clear color shapes and selective lines simplify a sunlit street.",
      ],
      "zh-CN": ["手绘插画", "用清晰色块与精简线条，重新组织阳光下的街道。"],
      ja: ["手描きイラスト", "明快な色面と必要な線で、陽光の街並みをすっきりと。"],
      ko: ["손그림 일러스트", "선명한 색면과 간결한 선으로 햇빛 아래 거리를 표현해요."],
    },
  },
  {
    id: "oil-painting",
    route: "/photo-to-oil-painting",
    beforeSrc: "/photo-to-oil-painting/sailboat-original.webp",
    afterSrc: "/photo-to-oil-painting/example-1.webp",
    position: "50% 50%",
    photographer: "François Genon",
    sourceUrl: "https://unsplash.com/photos/WZ_FYTVBhog",
    copy: {
      en: ["Oil painting", "Sunset reflections, a sailboat, and broad painted strokes."],
      "zh-CN": ["油画笔触", "把帆船与落日的倒影，留在宽阔的油画笔触里。"],
      ja: ["油絵の筆使い", "帆船と夕日の反射を、大きな筆の跡に。"],
      ko: ["유화 붓 자국", "돛배와 노을의 반사를 넓은 붓질로 담아요."],
    },
  },
  {
    id: "anime",
    beforeSrc: "/style-collection/anime-before.webp",
    afterSrc: "/style-collection/anime-after.webp",
    route: "/photo-to-anime",
    position: "53% 50%",
    photographer: "Karsten Winegeart",
    sourceUrl: "https://unsplash.com/photos/EPTk9I65EmM",
    copy: {
      en: ["Anime film", "A windswept journey, drawn frame by frame."],
      "zh-CN": ["动漫电影感", "把旅行中的一刻，画成电影的一帧。"],
      ja: ["アニメ映画風", "旅の一瞬を、映画のワンシーンに。"],
      ko: ["애니메이션 영화", "여행의 한순간을 영화의 한 장면으로."],
    },
  },
  {
    id: "clay",
    beforeSrc: "/style-collection/clay-before.webp",
    afterSrc: "/style-collection/clay-after.webp",
    route: "/ai-claymation-filter",
    position: "70% 50%",
    photographer: "Wolfgang Weiser",
    sourceUrl: "https://unsplash.com/photos/v2Tv3OCLryY",
    copy: {
      en: ["Handmade clay", "Soft wool becomes little pieces of sculpted clay."],
      "zh-CN": ["手捏黏土", "毛茸茸的小羊，变成手捏的定格动画偶。"],
      ja: ["手作りクレイ", "ふわふわの子羊を、手でこねた粘土の人形に。"],
      ko: ["손으로 빚은 클레이", "복슬복슬한 아기 양이 손으로 빚은 인형으로."],
    },
  },
  {
    id: "collage",
    beforeSrc: "/style-collection/collage-before.webp",
    afterSrc: "/style-collection/collage-after.webp",
    route: "/cut-paper-collage-maker",
    position: "43% 50%",
    photographer: "Jez Timms",
    sourceUrl: "https://unsplash.com/photos/Wup2H1ZumvY",
    copy: {
      en: ["Cut-paper collage", "Tulips, a few paper shapes, and room to breathe."],
      "zh-CN": ["极简拼贴", "把一束郁金香，留在几片纸与留白之间。"],
      ja: ["切り紙コラージュ", "チューリップを、紙の形と静かな余白に。"],
      ko: ["미니멀 종이 콜라주", "튤립 한 다발을 종이 조각과 여백으로."],
    },
  },
  {
    id: "vintage",
    beforeSrc: "/style-collection/vintage-before.webp",
    afterSrc: "/style-collection/vintage-after.webp",
    route: "/ai-vintage-poster-maker",
    position: "50% 50%",
    photographer: "Saber Bakhtiari",
    sourceUrl: "https://unsplash.com/photos/RNltZ0HWFDg",
    copy: {
      en: ["Vintage print", "Bright citrus meets grainy ink and warm paper."],
      "zh-CN": ["复古印刷", "一碗柠檬，印出油墨与旧纸的味道。"],
      ja: ["レトロ印刷", "レモンを、粒子のあるインクと温かな紙に。"],
      ko: ["빈티지 인쇄", "레몬 한 그릇에 잉크와 오래된 종이의 질감을."],
    },
  },
  {
    id: "comic",
    beforeSrc: "/style-collection/comic-before.webp",
    afterSrc: "/style-collection/comic-after.webp",
    route: "/photo-to-comic",
    position: "27% 50%",
    photographer: "Justin Snyder Photo",
    sourceUrl: "https://unsplash.com/photos/LXMflN4F5EE",
    copy: {
      en: ["Graphic novel", "Catch the motion in bold ink and halftone."],
      "zh-CN": ["欧美漫画", "用墨线和网点，定格滑板腾空的一瞬。"],
      ja: ["グラフィックノベル", "スケートの一瞬を、力強い線と網点で。"],
      ko: ["그래픽 노블", "스케이트의 순간을 굵은 선과 망점으로."],
    },
  },
  {
    id: "scribble",
    beforeSrc: "/style-collection/scribble-before.webp",
    afterSrc: "/style-collection/scribble-after.webp",
    route: "/clumsy-scribble-generator",
    position: "50% 55%",
    photographer: "Erica Marsland Huynh",
    sourceUrl: "https://unsplash.com/photos/AMoTwvqBm3Q",
    copy: {
      en: ["Clumsy scribble", "The same grumpy cat. Much worse drawing skills."],
      "zh-CN": ["笨拙涂鸦", "猫还是那只猫，画工就不一定了。"],
      ja: ["へたうま落書き", "同じ不機嫌な猫を、わざと不器用な線で。"],
      ko: ["서툰 낙서", "심통 난 고양이는 그대로, 그림 솜씨는 엉뚱하게."],
    },
  },
  {
    id: "risograph",
    route: "/ai-risograph-generator",
    beforeSrc: "/risograph/watermelon-original.webp",
    afterSrc: "/risograph/watermelon-after.webp",
    position: "50% 50%",
    copy: {
      en: ["Risograph print", "Watermelon, fluorescent inks, and playful overprints."],
      "zh-CN": ["荧光孔版印刷", "把西瓜的清甜，印成荧光专色与错位叠印。"],
      ja: ["リソグラフ印刷", "スイカを、蛍光インクと重ね刷りで鮮やかに。"],
      ko: ["리소그래프 인쇄", "수박을 형광 잉크와 어긋난 겹침으로 새롭게."],
    },
  },
  {
    id: "cyanotype",
    route: "/ai-cyanotype-generator",
    beforeSrc: "/cyanotype/lace-original.webp",
    afterSrc: "/cyanotype/lace-after.webp",
    position: "50% 50%",
    copy: {
      en: ["Cyanotype", "Lace and window light, preserved in Prussian blue."],
      "zh-CN": ["蓝晒印相", "把蕾丝与窗光，留在普鲁士蓝的纸面上。"],
      ja: ["サイアノタイプ", "レースと窓の光を、プルシアンブルーの紙に。"],
      ko: ["시아노타입", "레이스와 창가의 빛을 프러시안 블루 종이에 담아요."],
    },
  },
  {
    id: "stipple",
    route: "/ai-stipple-generator",
    beforeSrc: "/stipple/portrait-original.webp",
    afterSrc: "/stipple/portrait-after.webp",
    position: "50% 50%",
    copy: {
      en: ["Ink stipple", "A portrait rebuilt as classical dots on paper."],
      "zh-CN": ["墨点点绘", "把人像特写，用点的疏密重新画在纸上。"],
      ja: ["インク点描", "肖像を、紙の上の古典的な点で描き直す。"],
      ko: ["잉크 점묘", "인물을 종이 위 고전적인 점으로 다시 그립니다."],
    },
  },
  {
    id: "woodcut",
    route: "/ai-woodcut-generator",
    beforeSrc: "/woodcut/lighthouse-original.webp",
    afterSrc: "/woodcut/lighthouse-after.webp",
    position: "62% 45%",
    copy: {
      en: ["Woodcut relief", "A storm lighthouse rebuilt as carved ink on cream paper."],
      "zh-CN": ["木刻版画", "把风暴中的灯塔，用刻刀线条印在米色纸上。"],
      ja: ["ウッドカット", "嵐の灯台を、クリーム色の紙の彫りインクに。"],
      ko: ["우드컷 판화", "폭풍 속 등대를 크림색 종이 위 조각 잉크로."],
    },
  },
  {
    id: "etching",
    route: "/ai-etching-generator",
    beforeSrc: "/etching/owl-original.webp",
    afterSrc: "/etching/owl-after.webp",
    position: "50% 38%",
    copy: {
      en: ["Intaglio etching", "A barn owl rebuilt as bitten copper-plate line on cream paper."],
      "zh-CN": ["凹版蚀刻", "把仓鸮特写，用细针铜版线印在米色纸上。"],
      ja: ["凹版エッチング", "メンフクロウを、クリーム色の紙の腐食銅版線に。"],
      ko: ["요판 에칭", "부엉이를 크림색 종이 위 부식 동판 선으로."],
    },
  },
  {
    id: "linocut",
    route: "/ai-linocut-generator",
    beforeSrc: "/linocut/fox-original.webp",
    afterSrc: "/linocut/fox-after.webp",
    position: "50% 38%",
    copy: {
      en: ["Linoleum block print", "A fox portrait rebuilt as flat carved ink on cream paper."],
      "zh-CN": ["橡胶版画", "把狐狸特写，用平涂油毡墨面印在米色纸上。"],
      ja: ["リノカット", "キツネの肖像を、クリーム色の紙の平たい彫りインクに。"],
      ko: ["리노컷 판화", "여우 초상을 크림색 종이 위 평평한 조각 잉크로."],
    },
  },
  {
    id: "silkscreen",
    route: "/ai-silkscreen-generator",
    beforeSrc: "/silkscreen/guitar-original.webp",
    afterSrc: "/silkscreen/guitar-after.webp",
    position: "50% 42%",
    copy: {
      en: [
        "Silkscreen print",
        "An electric guitar rebuilt as limited spot-color screens on cream paper.",
      ],
      "zh-CN": ["丝网印刷", "把电吉他，用有限专色网印印在米色纸上。"],
      ja: ["シルクスクリーン", "エレキギターを、クリーム色の紙の限定スポットインクに。"],
      ko: ["실크스크린 판화", "일렉트릭 기타를 크림색 종이 위 한정 스팟 잉크로."],
    },
  },
] as const;
