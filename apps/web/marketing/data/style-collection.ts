import { MARKETING_BILLING } from "../lib/format-usd";
import type { MarketingLocale } from "../lib/i18n";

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
    lead: "Browse photo styles from risograph prints and woodcuts to claymation and editorial illustration, then open a style's tool to transform your own photo.",
    description:
      "AI style transfer collection for your photos. Pick a preset look such as oil painting, anime, cyanotype, or clay, open its tool, and generate.",
    seoTitle: "AI Style Transfer: Style Transfer AI | Berryon",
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
          "No. Classical neural style transfer usually pairs your photo with a separate style image. Photo style transfer here uses the preset on the tool you open. You do not supply an image as the style. This hub also does not do video style transfer.",
      },
      {
        question: "Does it work in a mobile browser?",
        answer:
          "Yes. The collection and the linked style tools open in a mobile browser. AI styles still need a sign-in and a photo upload. There is no separate app to install.",
      },
      {
        question: "How does billing work?",
        answer: `AI styles need a sign-in and a balance, and each tool page shows the price before you generate. New accounts start with ${MARKETING_BILLING.signupBalance} of balance. ASCII art and pixel dithering run in the browser and cost nothing. This hub does not charge by itself.`,
      },
      {
        question: "Where do I get the result?",
        answer:
          "On the style tool the card opens, such as anime, oil painting, woodcut, or stipple. /styles is the collection page. Each card opens its own generator, and no single shared model runs every look.",
      },
    ],
  },
  "zh-CN": {
    title: "给你的照片换一种视觉语言",
    lead: "从孔版印刷、木刻版画到黏土定格与手绘插画，挑一种画风，点开对应工具上传照片即可重绘。",
    description:
      "精选照片 AI 风格迁移合集：油画、动漫、蓝晒、孔版印刷与黏土定格。选定一种预设风格，进入专属工具页上传照片即可生成。",
    seoTitle: "AI 风格迁移合集：照片转插画、版画与油画 | Berryon",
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
        question: "生成要付费吗？",
        answer: `AI 风格需要登录和账户余额，提交前会显示价格；新账户注册时有 ${MARKETING_BILLING.signupBalance} 余额。ASCII 字符画、像素抖动等本地工具在浏览器内运行，不产生费用。浏览目录本身不扣费。`,
      },
      {
        question: "生成结果会在哪里出现？",
        answer:
          "结果直接出现在你打开的对应工具页里（例如动漫、油画、木刻或点绘），随后可以下载，也可以带进 Berryon 画布继续细改。",
      },
    ],
  },
  ja: {
    title: "写真に、新しい表現の質感を。",
    lead: "リソグラフや木版画、クレイアニメ、手描きイラストまで。気になる画風を選び、専用ツールで写真を1枚アップロードするだけで仕上げられます。",
    description:
      "写真のAIスタイル変換コレクション。油彩、アニメ、サイアノタイプ、木版画など好みの画風を選び、専用ページで写真を変換できます。",
    seoTitle: "AIスタイル変換コレクション：写真を版画・油絵・アニメに | Berryon",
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
        question: "料金はかかりますか？",
        answer: `AIスタイルにはログインと残高が必要で、生成前に料金が表示されます。新規登録で ${MARKETING_BILLING.signupBalance} の残高が付きます。ASCIIアートやピクセルディザはブラウザ内で実行でき、料金はかかりません。`,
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
    seoTitle: "AI 스타일 변환 컬렉션: 사진을 판화·유화·애니로 | Berryon",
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
        question: "비용이 드나요?",
        answer: `AI 스타일에는 로그인과 잔액이 필요하고 실행 전 가격이 표시됩니다. 새 계정은 가입 시 ${MARKETING_BILLING.signupBalance} 잔액을 받습니다. ASCII 문자 아트와 픽셀 디더링은 브라우저에서 동작하며 비용이 들지 않습니다.`,
      },
      {
        question: "결과는 어디에 나오나요?",
        answer:
          "선택한 스타일 도구 페이지에 바로 생성됩니다. 이미지로 저장하거나 Berryon 캔버스로 가져가 이어서 편집할 수 있습니다.",
      },
    ],
  },
} satisfies Record<MarketingLocale, StyleCollectionLocaleCopy>;

export { styleCollection } from "./style-cards";
