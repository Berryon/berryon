import type { MarketingLocale } from "../lib/i18n";
import type { ToolPageStandardSections } from "./tool-page-standard-sections";

export const ageFilterSections: Record<MarketingLocale, ToolPageStandardSections> = {
  en: {
    useCases: [
      {
        title: "Younger adult edit",
        body: "Explore a younger adult look while retaining the source portrait's composition.",
      },
      {
        title: "Older adult edit",
        body: "See a later-life creative interpretation of a person you have permission to edit.",
      },
      {
        title: "Portrait concepts",
        body: "Compare age directions before continuing with an image in the Berryon canvas.",
      },
    ],
    steps: [
      {
        title: "Upload an adult portrait",
        body: "Choose a clear photo you own or have permission to edit.",
      },
      {
        title: "Describe the change",
        body: "Write any younger or older adult age direction in the open prompt field; the starter text is editable.",
      },
      {
        title: "Generate and inspect",
        body: "Sign in, review the credit estimate, then check identity, expression, clothing, and background in the result.",
      },
    ],
    limits: [
      {
        title: "Creative, not predictive",
        body: "An age edit is not a reliable forecast, identification tool, or forensic reconstruction.",
      },
      {
        title: "Details can drift",
        body: "Hair, facial proportions, clothes, and scene details may change; regenerate or refine the prompt when they matter.",
      },
      {
        title: "Adults only",
        body: "Use this page for adult portraits, not images of children or claims about a real person's future.",
      },
    ],
  },
  "zh-CN": {
    useCases: [
      { title: "成年人年轻化", body: "保留原图构图，探索同一位成年人更年轻的创意形象。" },
      { title: "成年人年长化", body: "为有权编辑的人物肖像构思其更年长的外貌。" },
      { title: "肖像方向比较", body: "比较不同年龄方向，再到 Berryon 画布继续处理满意的图片。" },
    ],
    steps: [
      { title: "上传成年人肖像", body: "选择清晰、由你拥有或获准编辑的照片。" },
      {
        title: "自由描述变化",
        body: "在开放的提示词输入框写下年轻或年长的成年人形象；预填文字可以随时修改。",
      },
      {
        title: "生成并检查",
        body: "登录、确认预计积分后生成，逐一检查身份特征、表情、衣服和背景。",
      },
    ],
    limits: [
      { title: "创意编辑不是预测", body: "年龄变化图不能当成可靠的未来预测、身份鉴定或法医复原。" },
      {
        title: "细节可能漂移",
        body: "发型、五官比例、衣服和场景可能改变；重要细节需重试或调整提示词。",
      },
      {
        title: "仅用于成年人",
        body: "请勿在本页上传儿童肖像，也不要宣称生成图是真人未来的确切样貌。",
      },
    ],
  },
  ja: {
    useCases: [
      {
        title: "若い大人の表現",
        body: "元画像の構図を保ちながら、同じ大人を若く見せる創作的な方向を試します。",
      },
      { title: "年齢を重ねた表現", body: "編集許可のある人物の、年上に見える姿を構想します。" },
      {
        title: "肖像の方向比較",
        body: "年齢表現を比較し、選んだ画像を Berryon キャンバスで仕上げます。",
      },
    ],
    steps: [
      { title: "大人の肖像をアップロード", body: "所有または編集許可のある鮮明な写真を選びます。" },
      {
        title: "変化を自由に記述",
        body: "開かれたプロンプト欄に、若くまたは年上に見える大人の姿を記述します。最初の文は編集できます。",
      },
      {
        title: "生成して確認",
        body: "ログインして推定クレジットを確認後、顔立ち、表情、服装、背景を点検します。",
      },
    ],
    limits: [
      {
        title: "予測ではなく創作",
        body: "年齢編集は将来の予測、本人確認、法医学的復元には使えません。",
      },
      {
        title: "細部が変わる場合",
        body: "髪、顔の比率、服、場面が変化することがあります。重要な場合はプロンプトを調整してください。",
      },
      {
        title: "大人の肖像のみ",
        body: "子どもの画像や、実在人物の将来を断定する主張には使用しないでください。",
      },
    ],
  },
  ko: {
    useCases: [
      {
        title: "더 젊은 성인의 모습",
        body: "원본 구도를 유지하며 같은 성인의 더 젊은 모습을 창작해 봅니다.",
      },
      { title: "더 나이 든 모습", body: "편집 권한이 있는 인물의 나이 든 모습을 구상합니다." },
      {
        title: "인물 이미지 비교",
        body: "나이 변화 방향을 비교한 뒤 선택한 이미지를 Berryon 캔버스에서 이어서 편집합니다.",
      },
    ],
    steps: [
      { title: "성인 사진 업로드", body: "소유하거나 편집 허가를 받은 선명한 사진을 선택합니다." },
      {
        title: "변화를 자유롭게 설명",
        body: "열린 프롬프트 입력창에 젊거나 나이 든 성인의 모습을 적습니다. 시작 문구는 수정할 수 있습니다.",
      },
      {
        title: "생성하고 검토",
        body: "로그인하고 예상 크레딧을 확인한 뒤 얼굴, 표정, 옷, 배경을 점검합니다.",
      },
    ],
    limits: [
      {
        title: "예측이 아닌 창작",
        body: "나이 변화 이미지는 미래 예측, 신원 확인, 법의학적 복원이 아닙니다.",
      },
      {
        title: "세부가 바뀔 수 있음",
        body: "머리, 얼굴 비율, 옷, 장면이 달라질 수 있습니다. 중요하면 프롬프트를 조정하세요.",
      },
      {
        title: "성인 사진만 사용",
        body: "어린이 사진이나 실제 인물의 미래를 단정하는 주장에는 사용하지 마세요.",
      },
    ],
  },
};
