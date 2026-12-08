import { quoteImageMicroUsd } from "@repo/shared";
import type { MarketingLocale } from "../lib/i18n";
import {
  DAILY_GRANT_LEGACY_CREDIT_UNITS as DAILY_GRANT_CREDITS,
  SIGNUP_BALANCE_LEGACY_CREDIT_UNITS as SIGNUP_BONUS_CREDITS,
  toLegacyCreditUnits,
} from "../lib/legacy-credit-units";
import { dreamcoreExamples } from "./dreamcore-examples";
import type { MarketingToolPage } from "./schemas";
import type { ToolPageExampleSection } from "./tool-page-examples";
import type { ToolPageStandardSections } from "./tool-page-standard-sections";

// Same quote the page shows: GPT Image 2.5, 1K, medium, auto, one image.
const dreamcoreImageCredits = toLegacyCreditUnits(
  quoteImageMicroUsd({
    modelId: "gpt-image-2.6-flare",
    aspectRatio: "auto",
    imageSize: "1K",
    numberOfImages: 1,
    quality: "medium",
  }).microUsd,
);
const dreamcoreSheetsFromSignup = Math.floor(SIGNUP_BONUS_CREDITS / dreamcoreImageCredits);

function dreamcoreDailyNote(locale: "ja" | "ko") {
  if (locale === "ja") {
    return DAILY_GRANT_CREDITS === 0
      ? "毎日の付与はありません。"
      : `毎日${DAILY_GRANT_CREDITS}クレジットが付きます。`;
  }
  return DAILY_GRANT_CREDITS === 0
    ? "일일 지급은 꺼져 있습니다."
    : `매일 ${DAILY_GRANT_CREDITS}크레딧이 지급됩니다.`;
}

function dreamcoreSignupCoverage(locale: "ja" | "ko") {
  if (locale === "ja") {
    if (dreamcoreSheetsFromSignup < 1) {
      return `新規登録の${SIGNUP_BONUS_CREDITS}クレジットでは、この${dreamcoreImageCredits}クレジットの画像を1枚作れません。`;
    }
    return `${SIGNUP_BONUS_CREDITS}クレジットあれば、この画像を${dreamcoreSheetsFromSignup}枚まで作れます。`;
  }
  if (dreamcoreSheetsFromSignup < 1) {
    return `가입 시 받는 ${SIGNUP_BONUS_CREDITS}크레딧으로는 이 ${dreamcoreImageCredits}크레딧 이미지 한 장을 만들 수 없습니다.`;
  }
  return `${SIGNUP_BONUS_CREDITS}크레딧이면 이 이미지를 ${dreamcoreSheetsFromSignup}장까지 만들 수 있습니다.`;
}

export const designStyleSlugs = [
  "ai-dreamcore-generator",
  "ai-fauvism-generator",
  "ai-christmas-photo",
  "ai-candy-cane-photo",
] as const;
type DesignStyleSlug = (typeof designStyleSlugs)[number];

export function getDesignStyleTryExampleLabel(locale: MarketingLocale) {
  return {
    en: "Try example photo",
    "zh-CN": "试用示例照片",
    ja: "サンプル写真を試す",
    ko: "예시 사진 사용하기",
  }[locale];
}

type FaqPair = [string, string];

type Copy = {
  title: string;
  description: string;
  primaryKeyword?: string;
  /** Search title when it should differ from the on-page H1; the brand suffix is omitted. */
  seoTitle?: string;
  seoDescription?: string;
  faqTitle?: string;
  faqBody?: string;
  leadingFaqs?: FaqPair[];
  cost?: FaqPair;
  difference: FaqPair;
  output: FaqPair;
  exampleTitle: string;
  exampleNote: string;
};

const copy: Record<MarketingLocale, Record<DesignStyleSlug, Copy>> = {
  en: {
    "ai-dreamcore-generator": {
      title: "Dreamcore AI Image Generator",
      seoTitle: "Dreamcore AI Image Generator: Photo to Retro Film Dream",
      seoDescription:
        "Turn one photo into dreamcore: a faded 70s film look plus one impossible detail, like a ladder to the sky or clouds indoors. See 12 before-and-after examples.",
      description:
        "Upload one photo to this dreamcore AI image generator. The subject stays recognizable while the scene and light turn dreamlike.",
      difference: [
        "Is this a blur or pastel filter?",
        "No. Your photo is re-rendered as a faded 1970s–80s film print in soft pastel tones, and one impossible element is added and lit like part of the scene: a low moon, a cloud indoors, a ladder into the sky, or still water filling a room.",
      ],
      output: [
        "Will the subject stay exactly the same?",
        "The tool aims to preserve the subject, pose, and composition, but AI can change small details. Inspect faces, clothing, and objects before using the result.",
      ],
      exampleTitle: "A familiar subject in an unfamiliar dream",
      exampleNote:
        "AI results from the source photos: the place stays recognizable, the color turns to faded pastel film, and one quiet impossible detail appears. Your result may differ.",
    },
    "ai-fauvism-generator": {
      title: "AI Fauvism Generator",
      description:
        "Repaint a photo with vivid non-natural colors and loose, bold brushwork. Upload one photo; the expressive painting direction is applied automatically.",
      difference: [
        "Is this a color filter?",
        "No. The style rebuilds the scene as expressive painted color planes and visible brushstrokes while keeping the subject and composition readable.",
      ],
      output: [
        "Will it copy a particular artist?",
        "No artist is selected or named. The result is an AI painting inspired by broad Fauvist color and brushwork principles; inspect changed details before using it.",
      ],
      exampleTitle: "The same composition in expressive color",
      exampleNote:
        "AI style study from the source photo. Bold, non-natural color planes and brushwork remake the scene; your result may differ.",
    },
    "ai-christmas-photo": {
      title: "AI Christmas Photo Generator",
      description:
        "Upload one photo and turn it into a warm Christmas portrait with a decorated tree, warm string lights, and a snowy window, keeping the same recognizable face.",
      difference: [
        "Is this a sticker or a filter?",
        "No. The tool rebuilds the scene around the person you uploaded: a decorated tree, warm string lights, and a snowy window, while keeping the same face, pose, and crop. Nothing is pasted on top of the photo.",
      ],
      output: [
        "Will the face stay the same?",
        "The tool aims to preserve identity, pose, and composition, but AI can still change small details. Check faces, hands, glasses, and clothing before you send or print the result.",
      ],
      exampleTitle: "A phone snapshot, remade for the holidays",
      exampleNote:
        "AI style study from the source photo. The scene is rebuilt around the same subject; your result may differ.",
    },
    "ai-candy-cane-photo": {
      title: "AI Candy Cane Christmas Photo",
      seoTitle: "AI Candy Cane Photoshoot: One Selfie to a Glam Christmas Portrait",
      seoDescription:
        "Upload one selfie for the candy cane Christmas photoshoot look: red-and-white striped studio, giant candy canes, and a holiday outfit with your same face.",
      description:
        "Upload one photo and get a glam candy cane Christmas studio portrait with red-and-white stripes, giant peppermint canes, and a holiday outfit, keeping the same recognizable face.",
      difference: [
        "How is this different from the Christmas photo tool?",
        "The Christmas photo tool keeps a cozy living-room look. This one builds a styled studio shoot instead: a striped red-and-white set, oversized candy canes and an editorial holiday outfit, the look people post as a candy cane photoshoot.",
      ],
      output: [
        "Will it still look like me?",
        "The prompt keeps your face, hairstyle, skin tone and expression, and changes the set and outfit around you. AI can still shift small details, so check the face and hands before you post or print it.",
      ],
      exampleTitle: "A plain selfie, restyled as a candy cane studio shoot",
      exampleNote:
        "AI result from the source photo shown. The same face is kept while the set, outfit and lighting become a candy cane studio portrait; your result may differ.",
    },
  },
  "zh-CN": {
    "ai-dreamcore-generator": {
      title: "AI 梦核图像生成器",
      seoTitle: "AI 梦核图像生成器：一张照片变成胶片梦核（12 组示例）",
      seoDescription: `上传一张照片，生成褪色七八十年代胶片质感的梦核图：通向天空的梯子、室内的云、漫进教室的水。场景仍认得出，只多一个不可能的细节。附 12 组前后对比，新账户有 ${SIGNUP_BONUS_CREDITS} 积分。`,
      description:
        "上传一张照片，生成梦核风格的图像：褪色胶片色调，加上一个不可能的细节，主体仍可辨认。风格会自动应用。",
      faqTitle: "生成前要确认的问题",
      faqBody: "这些回答只说明源图是否合适、权限是否清楚、结果要检查哪里。",
      difference: [
        "这只是模糊或粉彩滤镜吗？",
        "不是。照片会被重新渲染成褪色的七八十年代胶片质感和柔和粉彩色调，并加入一个像场景本身一部分的不可能元素：低垂的月亮、室内的云、通向天空的梯子，或漫进房间的静水。",
      ],
      output: [
        "主体会完全保持不变吗？",
        "工具会尽量保留主体、姿态和构图，但 AI 可能改变细节。使用前请检查面部、服装和物品。",
      ],
      exampleTitle: "熟悉的主体，陌生的梦境",
      exampleNote:
        "基于展示原图生成的 AI 结果：地点仍可辨认，色调变成褪色的粉彩胶片，并多出一个安静的不可能细节。你的结果可能不同。",
    },
    "ai-fauvism-generator": {
      title: "AI 野兽派风格生成器",
      description:
        "用鲜明的非自然色彩和松散有力的笔触重新画出照片。上传一张照片，即可自动应用富有表现力的绘画风格。",
      seoDescription:
        "AI 野兽派风格生成器：上传照片即可用鲜明大胆的非自然色块与松散有力的表现主义笔触重绘画面，保留原主体与构图辨识度，无需手写提示词即可生成。",
      difference: [
        "这只是调色滤镜吗？",
        "不是。工具会把场景重画成有表现力的色面和可见笔触，同时保留主体与构图的辨识度。",
      ],
      output: [
        "会模仿某位画家吗？",
        "不会指定或提及画家。结果参考野兽派宽泛的用色和笔触特征；使用前请检查变化的细节。",
      ],
      exampleTitle: "相同构图，强烈色彩",
      exampleNote:
        "基于展示原图制作的 AI 风格示意。鲜明的非自然色面和笔触重画场景；你的生成结果可能不同。",
    },
    "ai-christmas-photo": {
      title: "AI 圣诞照片生成器",
      description:
        "上传一张照片，生成有圣诞树、暖色灯串和落雪窗景的节日肖像，尽量保留原本可辨认的面部特征。",
      seoDescription:
        "AI 圣诞照片生成器：上传一张日常人像，围绕同一张脸与姿态重建圣诞树、暖色灯串与落雪窗景的节日肖像，保留自然面部特征，无需写提示词即可在线生成。",
      difference: [
        "这是贴纸或滤镜吗？",
        "不是。工具会围绕你上传的人重新构建场景：装饰好的圣诞树、暖色灯串和落雪的窗户，同时保留同一张脸、姿态和构图，不在照片上贴素材。",
      ],
      output: [
        "脸会保持不变吗？",
        "工具会尽量保留人物可辨认的五官、姿态和构图，但 AI 仍可能改变细节。发送或打印前请检查面部、手部、眼镜和服装。",
      ],
      exampleTitle: "一张手机随手拍，变成节日肖像",
      exampleNote:
        "基于展示原图制作的 AI 风格示意。场景围绕同一主体重新构建，主体仍可辨认；你的生成结果可能不同。",
    },
    "ai-candy-cane-photo": {
      title: "AI 糖果棍圣诞写真",
      description:
        "上传一张照片，生成红白条纹影棚、巨型糖果棍和节日造型的圣诞写真，尽量保留原本可辨认的面孔。",
      seoDescription:
        "AI 糖果棍圣诞写真生成器：上传一张自拍，即可生成红白条纹影棚、巨型糖果棍与节日礼服造型的圣诞肖像，保留原本五官与表情，无需填写提示词。",
      difference: [
        "和 AI 圣诞照片有什么不同？",
        "AI 圣诞照片保留温馨客厅的氛围；这个工具改成有造型的影棚写真：红白条纹背景、超大的糖果棍和杂志感的节日服装，也就是社交平台上流行的糖果棍写真。",
      ],
      output: [
        "还会像我本人吗？",
        "提示词会保留你的五官、发型、肤色和表情，只改变背景和服装。AI 仍可能改变细节，发布或打印前请检查面部和手部。",
      ],
      exampleTitle: "一张普通自拍，变成糖果棍影棚写真",
      exampleNote:
        "基于展示原图生成的 AI 结果：保留同一张脸，背景、服装和光线变成糖果棍主题的影棚写真。你的结果可能不同。",
    },
  },
  ja: {
    "ai-dreamcore-generator": {
      title: "ドリームコア画像の作り方",
      primaryKeyword: "ドリームコア画像生成",
      description:
        "写真を1枚アップロードすると、ドリームコア画像をAIで生成できます。被写体を見分けられるまま、夢のような場面へ加工するメーカーです。",
      seoTitle: "ドリームコア画像12選と作り方｜写真1枚をAIでフィルム風に加工",
      seoDescription: `ドリームコア画像の例12枚と作り方。写真を1枚アップロードすると、色あせた70〜80年代フィルムの色に、空へのはしごや部屋に浮かぶ雲など、ありえない景色を一つ足して加工します。1枚${dreamcoreImageCredits}クレジット、新規登録で永続クレジット${SIGNUP_BONUS_CREDITS}。`,
      faqTitle: "作る前に確認すること",
      faqBody: "写真の形式、iPhoneからの加工、クレジット、仕上がりの確認だけをまとめます。",
      leadingFaqs: [
        [
          "ドリームコア画像の作り方は？",
          "写真を1枚アップロードし、ログインして生成します。仕上がりを見てから、ダウンロードするかキャンバスで編集を続けます。スタイルは自動で付くので、プロンプトは要りません。できるのは画像1枚で、動画にはなりません。",
        ],
        [
          "iPhoneの写真でもドリームコア加工できますか？",
          "iPhoneのブラウザでこのページを開けます。アプリは要りません。使えるのはJPG、PNG、WebPで、1枚20MBまでです。HEICファイルそのものはアップロードできません。",
        ],
      ],
      cost: [
        "ドリームコア画像の生成はいくらかかりますか？",
        `1枚につき${dreamcoreImageCredits}クレジットです。新規登録では永続クレジット${SIGNUP_BONUS_CREDITS}が一度だけ付きます。${dreamcoreDailyNote("ja")}${dreamcoreSignupCoverage("ja")}送信前にページの見積もりを確認できます。写真のプレビューだけではクレジットを使いません。`,
      ],
      difference: [
        "ぼかしやパステルのフィルターですか？",
        "いいえ。写真を70〜80年代の色あせたフィルム写真のようなパステル調に描き直し、低い月、室内の雲、空へのはしご、部屋を満たす静かな水など、ありえない要素を一つ場面になじませて加えます。",
      ],
      output: [
        "被写体は完全に同じになりますか？",
        "被写体、ポーズ、構図を保つことを目指しますが、細部が変わる場合があります。顔、服、物を確認してください。",
      ],
      exampleTitle: "見慣れた被写体を夢の場所へ",
      exampleNote:
        "表示した元写真から生成したAIの結果です。場所は見分けられたまま、色はパステルのフィルム調になり、静かでありえない要素が一つ加わります。実際の結果は異なる場合があります。",
    },
    "ai-fauvism-generator": {
      title: "AI フォーヴィスム生成ツール",
      description:
        "写真を鮮やかな非現実の色面と大胆な筆致で描き直します。写真を1枚アップロードするだけでスタイルを適用できます。",
      difference: [
        "色のフィルターですか？",
        "いいえ。被写体と構図を読み取れるまま、色面と見える筆致で場面全体を描き直します。",
      ],
      output: [
        "特定の画家を模倣しますか？",
        "画家の指定や名前は使いません。フォーヴィスムの広い色彩と筆致の特徴を参考にしたAI絵画です。細部を確認してください。",
      ],
      exampleTitle: "同じ構図を大胆な色彩で",
      exampleNote:
        "表示した元写真から作成したAIスタイルの参考例です。鮮やかな色面と筆致で描き直しています。実際の結果は異なる場合があります。",
    },
    "ai-christmas-photo": {
      title: "AI クリスマスフォト生成",
      description:
        "写真を1枚アップロードすると、飾られたツリー、暖かなライト、雪の窓があるクリスマス肖像に加工します。顔立ちは見分けられるまま、プロンプトは要りません。",
      difference: [
        "ステッカーやフィルターですか？",
        "いいえ。アップロードした人物を中心に、飾られたツリー、暖かなライト、雪の窓がある場面を作り直します。同じ顔、ポーズ、構図を保ち、写真の上に素材を貼ることはしません。",
      ],
      output: [
        "顔はそのまま残りますか？",
        "本人と分かる顔立ち、ポーズ、構図を保つことを目指しますが、細部が変わる場合があります。送信や印刷の前に顔、手、眼鏡、服装を確認してください。",
      ],
      exampleTitle: "スマホの一枚を、祝日の肖像に",
      exampleNote:
        "表示した元写真から作成したAIスタイルの参考例です。同じ被写体を中心に場面を作り直しています。実際の結果は異なる場合があります。",
    },
    "ai-candy-cane-photo": {
      title: "AI キャンディケイン・クリスマスフォト",
      description:
        "写真を1枚アップロードすると、赤白ストライプのスタジオ、大きなキャンディケイン、華やかな衣装のクリスマスポートレートにします。顔立ちは見分けられるままです。",
      difference: [
        "AI クリスマスフォトとの違いは？",
        "AI クリスマスフォトは温かなリビングの雰囲気です。こちらは赤白ストライプのセット、大きなキャンディケイン、雑誌風の衣装でスタジオ撮影のように仕上げます。",
      ],
      output: [
        "本人らしさは残りますか？",
        "顔立ち、髪型、肌の色、表情を保ち、セットと衣装だけを変えるよう指示しています。細部が変わることがあるため、投稿や印刷の前に顔と手を確認してください。",
      ],
      exampleTitle: "普通の自撮りを、キャンディケインのスタジオ写真に",
      exampleNote:
        "表示した元写真から作成したAIの結果です。同じ顔のまま、セット、衣装、照明をキャンディケインのスタジオ写真にしています。実際の結果は異なる場合があります。",
    },
  },
  ko: {
    "ai-dreamcore-generator": {
      title: "드림코어 캐릭터 만들기",
      primaryKeyword: "드림코어 캐릭터",
      description:
        "사진 한 장이나 캐릭터 그림, 인물 사진을 올리면 드림코어 이미지가 됩니다. 모습은 알아볼 수 있게 남기고, 처음부터 캐릭터를 만들지는 않습니다.",
      seoTitle: "드림코어 캐릭터 만들기 – 사진 한 장으로 필름 감성 드림코어",
      seoDescription: `드림코어 캐릭터 만들기 사이트입니다. 인물 사진이나 캐릭터 그림을 올리면 바랜 필름 색감에 하늘로 이어진 계단, 방 안의 구름 같은 불가능한 장면 하나를 더합니다. 예시 12장, 한 장 ${dreamcoreImageCredits}크레딧, 가입 시 영구 크레딧 ${SIGNUP_BONUS_CREDITS}.`,
      faqTitle: "만들기 전에 확인할 점",
      faqBody: "올리는 이미지, 캐릭터를 다루는 방식, 크레딧만 정리합니다.",
      leadingFaqs: [
        [
          "드림코어는 어떻게 만드나요?",
          "캐릭터 그림이나 사진 한 장을 올리고, 로그인한 뒤 생성하세요. 결과를 확인한 다음 다운로드하거나 캔버스에서 이어서 편집합니다. 스타일은 자동으로 적용됩니다. 이 페이지는 이미지를 만들며, 영상은 만들지 않습니다.",
        ],
        [
          "드림코어 캐릭터를 만들 수 있나요?",
          "빈 화면에서 캐릭터를 새로 만들지는 않습니다. 가진 캐릭터 아트나 인물 사진을 올리면, 알아볼 수 있는 모습을 유지한 채 드림코어 장면으로 바꿉니다.",
        ],
      ],
      cost: [
        "드림코어 이미지 한 장은 얼마인가요?",
        `한 장에 ${dreamcoreImageCredits}크레딧입니다. 새 계정은 영구 크레딧 ${SIGNUP_BONUS_CREDITS}을 한 번 받습니다. ${dreamcoreDailyNote("ko")} ${dreamcoreSignupCoverage("ko")} 제출 전에 예상 크레딧이 표시되고, 사진 미리보기만으로는 크레딧을 쓰지 않습니다.`,
      ],
      difference: [
        "흐림 효과나 파스텔 필터인가요?",
        "아니요. 사진을 70~80년대의 바랜 필름 사진 같은 파스텔 톤으로 다시 그리고, 낮게 뜬 달, 실내의 구름, 하늘로 이어진 사다리, 방을 채운 잔잔한 물처럼 불가능한 요소 하나를 장면에 자연스럽게 더합니다.",
      ],
      output: [
        "피사체가 정확히 같게 유지되나요?",
        "피사체, 자세와 구도를 유지하려 하지만 작은 부분은 달라질 수 있어요. 얼굴, 옷과 물체를 확인하세요.",
      ],
      exampleTitle: "익숙한 피사체, 낯선 꿈의 장소",
      exampleNote:
        "표시된 원본 사진으로 생성한 AI 결과입니다. 장소는 알아볼 수 있고, 색감은 바랜 파스텔 필름 톤이 되며, 조용하고 불가능한 요소 하나가 더해집니다. 실제 결과는 다를 수 있어요.",
    },
    "ai-fauvism-generator": {
      title: "AI 야수파 스타일 생성기",
      description:
        "사진을 선명한 비현실적 색면과 대담하고 자유로운 붓질로 다시 그리세요. 사진 한 장만 올리면 스타일이 자동 적용됩니다.",
      difference: [
        "색상 필터인가요?",
        "아니요. 피사체와 구도를 읽을 수 있게 유지하면서 색면과 드러나는 붓질로 장면 전체를 다시 그립니다.",
      ],
      output: [
        "특정 화가를 모방하나요?",
        "화가를 지정하거나 이름을 사용하지 않습니다. 야수파의 넓은 색채와 붓질 원리를 참고한 AI 그림이므로 바뀐 세부 사항을 확인하세요.",
      ],
      exampleTitle: "같은 구도, 대담한 색채",
      exampleNote:
        "표시된 원본 사진으로 만든 AI 스타일 참고 예시입니다. 선명한 색면과 붓질로 장면을 다시 그렸으며 실제 결과는 다를 수 있어요.",
    },
    "ai-christmas-photo": {
      title: "AI 크리스마스 사진 생성기",
      description:
        "사진 한 장을 올리면 장식한 트리, 따뜻한 조명, 눈 내린 창가가 있는 크리스마스 인물 사진으로 바꿉니다. 알아볼 수 있는 얼굴은 유지하며 프롬프트는 필요 없어요.",
      difference: [
        "스티커나 필터인가요?",
        "아니요. 업로드한 인물을 중심으로 장식한 트리, 따뜻한 조명, 눈 내린 창가 장면을 다시 만듭니다. 같은 얼굴, 자세, 구도를 유지하며 사진 위에 소재를 붙이지 않습니다.",
      ],
      output: [
        "얼굴이 그대로 유지되나요?",
        "본인임을 알아볼 수 있는 얼굴, 자세, 구도를 유지하려 하지만 작은 부분은 달라질 수 있어요. 보내거나 인쇄하기 전에 얼굴, 손, 안경, 옷을 확인하세요.",
      ],
      exampleTitle: "휴대폰 스냅 한 장, 연말 인물 사진으로",
      exampleNote:
        "표시된 원본 사진으로 만든 AI 스타일 참고 예시입니다. 같은 피사체를 중심으로 장면을 다시 만들며 실제 결과는 다를 수 있어요.",
    },
    "ai-candy-cane-photo": {
      title: "AI 캔디케인 크리스마스 사진",
      description:
        "사진 한 장을 올리면 빨간·흰 줄무늬 스튜디오, 커다란 캔디케인, 화려한 연말 의상의 크리스마스 화보로 바꿉니다. 알아볼 수 있는 얼굴은 유지해요.",
      difference: [
        "AI 크리스마스 사진과 무엇이 다른가요?",
        "AI 크리스마스 사진은 따뜻한 거실 분위기를 유지합니다. 이 도구는 줄무늬 세트, 커다란 캔디케인, 화보 같은 의상으로 스튜디오 촬영처럼 만듭니다.",
      ],
      output: [
        "제 얼굴처럼 보이나요?",
        "얼굴, 헤어스타일, 피부 톤, 표정은 유지하고 세트와 의상만 바꾸도록 지시합니다. 작은 부분은 달라질 수 있으니 올리거나 인쇄하기 전에 얼굴과 손을 확인하세요.",
      ],
      exampleTitle: "평범한 셀피, 캔디케인 스튜디오 화보로",
      exampleNote:
        "표시된 원본 사진으로 만든 AI 결과입니다. 같은 얼굴을 유지한 채 세트, 의상, 조명을 캔디케인 스튜디오 화보로 바꿨어요. 실제 결과는 다를 수 있어요.",
    },
  },
};

const shared = {
  en: {
    cost: [
      "Is generation free?",
      "Local preview is free. AI generation requires sign-in and Berryon credits; the estimate appears before you submit.",
    ],
    files: [
      "Which photo can I use?",
      "Upload one clear JPG, PNG, or WebP that you own or have permission to edit.",
    ],
    examples: "See the photo transformation",
    before: "SOURCE PHOTO",
    after: "AI STYLE STUDY",
    steps: [
      ["Upload a photo", "Choose one clear photo you own or have permission to edit."],
      ["Generate the style", "Sign in and review the credit estimate before generating."],
      [
        "Review the image",
        "Inspect identity and details, then download or continue in the canvas.",
      ],
    ],
  },
  "zh-CN": {
    cost: [
      "生成需要付费吗？",
      "本地预览免费。AI 生成需要登录并使用 Berryon 点数；提交前会显示费用预估。",
    ],
    files: ["可以使用什么照片？", "上传一张清晰的 JPG、PNG 或 WebP，并确认你拥有照片或编辑许可。"],
    examples: "查看照片的风格变化",
    before: "原始照片",
    after: "AI 风格示意",
    steps: [
      ["上传照片", "选择一张清晰、拥有或获准编辑的照片。"],
      ["生成风格", "登录并在生成前查看点数预估。"],
      ["检查图片", "检查主体与细节，再下载或进入画布继续编辑。"],
    ],
  },
  ja: {
    cost: [
      "生成は無料ですか？",
      "ローカルのプレビューは無料です。AI生成にはログインとBerryonクレジットが必要で、送信前に見積もりが表示されます。",
    ],
    files: [
      "どんな写真を使えますか？",
      "所有または編集許可のある鮮明なJPG、PNG、WebPを1枚アップロードしてください。",
    ],
    examples: "写真の変化を見る",
    before: "元の写真",
    after: "AIスタイル参考例",
    steps: [
      ["写真をアップロード", "所有または編集許可のある鮮明な写真を1枚選びます。"],
      ["スタイルを生成", "ログインし、生成前にクレジットの見積もりを確認します。"],
      ["結果を確認", "被写体と細部を確認し、ダウンロードするかキャンバスで編集します。"],
    ],
  },
  ko: {
    cost: [
      "생성은 무료인가요?",
      "로컬 미리보기는 무료입니다. AI 생성에는 로그인과 Berryon 크레딧이 필요하며 제출 전에 예상 비용이 표시됩니다.",
    ],
    files: [
      "어떤 사진을 사용할 수 있나요?",
      "소유했거나 편집 권한이 있는 선명한 JPG, PNG, WebP 한 장을 업로드하세요.",
    ],
    examples: "사진의 변화를 확인하세요",
    before: "원본 사진",
    after: "AI 스타일 참고 예시",
    steps: [
      ["사진 업로드", "소유했거나 편집 권한이 있는 선명한 사진 한 장을 선택하세요."],
      ["스타일 생성", "로그인하고 생성 전에 예상 크레딧을 확인하세요."],
      ["결과 확인", "피사체와 세부 사항을 확인하고 다운로드하거나 캔버스에서 편집하세요."],
    ],
  },
} satisfies Record<
  MarketingLocale,
  {
    cost: [string, string];
    files: [string, string];
    examples: string;
    before: string;
    after: string;
    steps: [string, string][];
  }
>;

const designStylePromptSlugs: Record<DesignStyleSlug, string> = {
  "ai-dreamcore-generator": "photo-to-dreamcore",
  "ai-fauvism-generator": "photo-to-fauvism",
  "ai-christmas-photo": "photo-to-christmas",
  "ai-candy-cane-photo": "photo-to-candy-cane",
};

const designStyleRelatedTools: Record<DesignStyleSlug, string[]> = {
  "ai-dreamcore-generator": [
    "ai-fauvism-generator",
    "photo-to-illustration",
    "photo-to-oil-painting",
  ],
  "ai-fauvism-generator": [
    "ai-dreamcore-generator",
    "photo-to-illustration",
    "photo-to-oil-painting",
  ],
  "ai-christmas-photo": ["ai-dreamcore-generator", "ai-fauvism-generator", "photo-to-illustration"],
  "ai-candy-cane-photo": ["ai-christmas-photo", "big-head-photo-maker", "photo-to-illustration"],
};

export function getDesignStylePage(
  slug: string,
  locale: MarketingLocale,
): MarketingToolPage | undefined {
  if (!designStyleSlugs.includes(slug as DesignStyleSlug)) return undefined;
  const style = slug as DesignStyleSlug;
  const text = copy[locale][style];
  const common = shared[locale];
  return {
    slug,
    route: `/${slug}`,
    title: text.title,
    description: text.description,
    primaryKeyword: text.primaryKeyword ?? text.title,
    ...(text.faqTitle ? { faqTitle: text.faqTitle } : {}),
    ...(text.faqBody ? { faqBody: text.faqBody } : {}),
    heroMode: "reference-redraw",
    requiresReferenceImage: true,
    promptPresetIds: [designStylePromptSlugs[style]],
    relatedTools: designStyleRelatedTools[style],
    faqs: [
      ...(text.leadingFaqs ?? []),
      text.difference,
      text.output,
      text.cost ?? common.cost,
      common.files,
    ].map(([question, answer]) => ({
      question,
      answer,
    })),
    seo: {
      title: text.seoTitle ?? `${text.title} | Berryon`,
      description: text.seoDescription ?? text.description,
      canonicalPath: `/${slug}`,
    },
  };
}

const designStyleExampleFiles: Record<
  Exclude<DesignStyleSlug, "ai-dreamcore-generator">,
  readonly (readonly [string, string])[]
> = {
  "ai-fauvism-generator": [["fauvism-source.webp", "fauvism-result.webp"]],
  "ai-christmas-photo": [
    ["christmas-source.webp", "christmas-result.webp"],
    ["christmas-pet-source.webp", "christmas-pet-result.webp"],
  ],
  "ai-candy-cane-photo": [["candy-cane-source.webp", "candy-cane-result.webp"]],
};

/** Two Christmas pairs: a portrait and a pet snapshot. */
const christmasExampleScenes: Record<MarketingLocale, { title: string; note: string }[]> = {
  en: [
    {
      title: "A casual selfie, remade as a Christmas portrait",
      note: "The same face and pose stay in place while the room gains a tree, warm string lights, and a snowy window.",
    },
    {
      title: "A pet snapshot in front of the tree",
      note: "The dog keeps its markings and pose as the scene becomes a warm Christmas interior.",
    },
  ],
  "zh-CN": [
    {
      title: "随手自拍，变成圣诞肖像",
      note: "同一张脸和姿态保持不变，房间加上圣诞树、暖色灯串和落雪的窗。",
    },
    {
      title: "宠物随手拍，移到圣诞树前",
      note: "狗的花色与姿态保持不变，场景变成温暖的圣诞室内。",
    },
  ],
  ja: [
    {
      title: "何気ない自撮りを、クリスマスの肖像に",
      note: "同じ顔とポーズのまま、部屋にツリー、暖かなライト、雪の窓が加わります。",
    },
    {
      title: "ツリーの前のペット写真",
      note: "犬の毛柄とポーズを保ちながら、場面が温かなクリスマスの室内になります。",
    },
  ],
  ko: [
    {
      title: "무심코 찍은 셀피, 크리스마스 초상으로",
      note: "같은 얼굴과 자세는 그대로 두고 방에 트리, 따뜻한 조명, 눈 내린 창가를 더합니다.",
    },
    {
      title: "트리 앞의 반려동물 스냅",
      note: "강아지의 무늬와 자세는 유지한 채 장면이 따뜻한 크리스마스 실내로 바뀝니다.",
    },
  ],
};

function exampleScenesForStyle(
  style: DesignStyleSlug,
  text: Copy,
  locale: MarketingLocale,
): { title: string; note: string }[] {
  const own = { title: text.exampleTitle, note: text.exampleNote };
  if (style === "ai-christmas-photo") return [...christmasExampleScenes[locale]];
  return [own];
}

export function getDesignStyleExamples(
  slug: string,
  locale: MarketingLocale,
): ToolPageExampleSection | undefined {
  const page = getDesignStylePage(slug, locale);
  if (!page) return undefined;
  const style = slug as DesignStyleSlug;
  const text = copy[locale][style];
  const common = shared[locale];
  const header = {
    title: common.examples,
    body: text.exampleNote,
    eyebrow: text.title,
    beforeLabel: common.before,
    afterLabel: common.after,
  };
  if (style === "ai-dreamcore-generator") {
    return {
      ...header,
      examples: dreamcoreExamples.map((example) => {
        const scene = example.copy[locale];
        return {
          title: scene.title,
          note: scene.note,
          beforeSrc: example.beforeSrc,
          afterSrc: example.afterSrc,
          beforeAlt: `${common.before}: ${scene.title}`,
          afterAlt: `${common.after}: ${scene.title}`,
          aspectRatio: example.aspectRatio,
        };
      }),
    };
  }
  const scenes = exampleScenesForStyle(style, text, locale);
  const files = designStyleExampleFiles[style];
  return {
    ...header,
    examples: scenes.map((scene, index) => {
      const pair = files[index];
      if (!pair) throw new Error(`Missing design-style example file at ${index}`);
      const [beforeFile, afterFile] = pair;
      return {
        title: scene.title,
        note: scene.note,
        beforeSrc: `/design-tools/${beforeFile}`,
        afterSrc: `/design-tools/${afterFile}`,
        beforeAlt: `${common.before}: ${scene.title}`,
        afterAlt: `${common.after}: ${scene.title}`,
        aspectRatio: "3 / 2",
      };
    }),
  };
}

export function getDesignStyleSections(
  slug: string,
  locale: MarketingLocale,
): ToolPageStandardSections | undefined {
  if (!designStyleSlugs.includes(slug as DesignStyleSlug)) return undefined;
  return {
    useCases: [],
    limits: [],
    steps: shared[locale].steps.map(([title, body]) => ({ title, body })),
  };
}
