import { type MarketingLocale, stripLocaleFromPath } from "../lib/i18n";
import type { MarketingToolPage } from "./schemas";

export type CartoonStyleSlug = "photo-to-anime" | "photo-to-comic" | "ai-claymation-filter";

type Example = {
  beforeSrc: string;
  afterSrc: string;
};

export type CartoonStylePageCopy = {
  seoTitle: string;
  seoDescription: string;
  badge: string;
  title: string;
  body: string;
  runnerTitle: string;
  runnerBody: string;
  primaryKeyword: string;
  cta: string;
  viewExamples: string;
  chips: readonly string[];
  beforeLabel: string;
  afterLabel: string;
  styleRuleBody: string;
  resultBody: string;
  examplesTitle: string;
  examplesBody: string;
  steps: readonly (readonly [string, string, string])[];
  faqs: readonly (readonly [string, string])[];
  examples: readonly { title: string; note: string }[];
  finalTitle: string;
  finalBody: string;
};

export type CartoonStylePageDefinition = {
  slug: CartoonStyleSlug;
  route: `/${CartoonStyleSlug}`;
  promptSlug: string;
  examples: readonly Example[];
  copy: Record<MarketingLocale, CartoonStylePageCopy>;
};

export const cartoonStylePages = [
  {
    slug: "photo-to-anime",
    route: "/photo-to-anime",
    promptSlug: "photo-to-anime-redraw",
    examples: [
      {
        beforeSrc: "/style-collection/anime-before.webp",
        afterSrc: "/style-collection/anime-after.webp",
      },
      {
        beforeSrc: "/cartoon-styles/anime-city-source.webp",
        afterSrc: "/cartoon-styles/anime-city.webp",
      },
      {
        beforeSrc: "/cartoon-styles/anime-running-source.webp",
        afterSrc: "/cartoon-styles/anime-running.webp",
      },
    ],
    copy: {
      en: {
        seoTitle: "Image to Anime | Photo to Anime | Berryon",
        seoDescription:
          "Turn a photo into a hand-drawn anime film still while keeping the person, pose, outfit, and scene recognizable. No prompt required.",
        badge: "Photo to anime",
        title: "Image to anime",
        body: "Upload one portrait and redraw it as a hand-drawn anime film frame—keeping the person, pose, clothing, and setting intact without writing a prompt.",
        runnerTitle: "Turn an image into anime",
        runnerBody: "Upload one photo. Berryon applies the anime direction automatically.",
        primaryKeyword: "image to anime",
        cta: "Create anime portrait",
        viewExamples: "View examples",
        chips: ["One photo", "Fixed anime style", "No prompt needed"],
        beforeLabel: "PHOTO",
        afterLabel: "ANIME",
        styleRuleBody:
          "Clean linework, cinematic color, believable adult proportions, and recognizable identity.",
        resultBody: "A finished anime portrait rather than a generic cartoon filter.",
        examplesTitle: "One anime direction, different people and scenes.",
        examplesBody:
          "Studio portraits, street photos, and movement all keep their original composition while receiving the same coherent anime treatment.",
        steps: [
          [
            "1",
            "Choose a clear portrait",
            "Use a photo with a readable face, pose, and silhouette.",
          ],
          ["2", "Upload it", "No style menu or prompt writing is required."],
          [
            "3",
            "Generate and review",
            "Check the face, hands, clothing, and background before reuse.",
          ],
        ],
        faqs: [
          [
            "How do I turn an image or photo into anime?",
            "Upload one portrait and generate. Image to anime and photo to anime are the same treatment on this page, applied automatically.",
          ],
          [
            "Will it keep the same person?",
            "It aims to preserve identity, pose, clothing, and scene, but stylization can change small facial details.",
          ],
          [
            "Do I need an anime prompt?",
            "No. This page uses one fixed anime treatment so the upload is the only creative input.",
          ],
        ],
        examples: [
          {
            title: "Iceland travel",
            note: "The orange dress, wind and mountain slope become an animated travel scene.",
          },
          {
            title: "City walk",
            note: "The street, pose, and blue jacket stay readable in a cinematic frame.",
          },
          {
            title: "Running motion",
            note: "The low angle and stride remain intact instead of becoming a static avatar.",
          },
        ],
        finalTitle: "Make one photo feel like a finished anime frame.",
        finalBody:
          "Upload a portrait, generate here, then continue with the result in Berryon's canvas.",
      },
      "zh-CN": {
        seoTitle: "图片转动漫 | 照片转动漫 | Berryon",
        seoDescription:
          "图片转动漫与照片转动漫 AI 工具：上传一张人像或风景照片，保留原人物五官、姿势、服装与场景辨识度，自动应用清透线稿与电影感配色，无需填写提示词。",
        badge: "照片转动漫",
        title: "图片转动漫",
        body: "上传一张照片，重绘成电影质感的手绘动漫画面——保留人物五官、姿态、穿搭与原场景，不用自己写提示词。",
        runnerTitle: "把图片转成动漫",
        runnerBody: "上传一张照片，Berryon 会自动应用动漫风格。",
        primaryKeyword: "图片转动漫",
        cta: "生成动漫人像",
        viewExamples: "查看示例",
        chips: ["上传一张照片", "固定动漫风格", "无需提示词"],
        beforeLabel: "原图",
        afterLabel: "动漫",
        styleRuleBody: "清晰线稿、电影感色彩、自然的成人比例，以及可辨认的人物特征。",
        resultBody: "得到一张完整动漫人像，而不是套上普通卡通滤镜。",
        examplesTitle: "同一种动漫语言，不同的人和场景。",
        examplesBody: "旅行、街头和运动照片都保留原构图，再统一转成成熟、连贯的动漫画面。",
        steps: [
          ["1", "选择清晰人像", "脸、姿势和人物轮廓越清楚，结果越稳定。"],
          ["2", "上传照片", "不用选择 preset，也不用编写提示词。"],
          ["3", "生成并检查", "重点检查五官、手、服装和背景细节。"],
        ],
        faqs: [
          [
            "怎样把图片或照片转成动漫？",
            "上传一张人像并生成即可。图片转动漫和照片转动漫是同一套处理，页面会自动应用。",
          ],
          [
            "生成后还是同一个人吗？",
            "系统会尽量保留身份、姿势、服装和环境，但风格化仍可能改变细小五官。",
          ],
          [
            "需要自己写动漫提示词吗？",
            "不需要。这个页面只有一种明确的动漫方向，照片就是你的输入。",
          ],
        ],
        examples: [
          { title: "冰岛旅行", note: "橙色裙摆、风和山坡，一起变成动漫电影里的旅行瞬间。" },
          { title: "城市街拍", note: "街景、姿态和蓝色外套都保留在电影感画面里。" },
          { title: "跑步动态", note: "仰视角和跨步动作仍然成立，不会变成静态头像。" },
        ],
        finalTitle: "把一张照片做成完整的动漫画面。",
        finalBody: "上传人像，在这里生成，然后到 Berryon 画布里继续编辑结果。",
      },
      ja: {
        seoTitle: "画像をアニメに | 写真をアニメに | Berryon",
        seoDescription:
          "写真を1枚アップロードするだけで、人物・ポーズ・服装・背景を保ったまま映画のような手描きアニメ画へ変換。プロンプト不要です。",
        badge: "写真をアニメに",
        title: "画像をアニメに",
        body: "人物写真を1枚アップロードすると、表情・ポーズ・服装・背景の雰囲気を保ったまま、映画のワンシーンのような手描きアニメへ描き直します。プロンプト入力は不要です。",
        runnerTitle: "画像をアニメに変換",
        runnerBody: "写真を 1 枚アップロードすると、アニメ表現を自動で適用します。",
        primaryKeyword: "画像をアニメに",
        cta: "アニメ画像を作る",
        viewExamples: "作例を見る",
        chips: ["写真1枚", "固定アニメ表現", "プロンプト不要"],
        beforeLabel: "写真",
        afterLabel: "アニメ",
        styleRuleBody: "明快な線、映画的な色、自然な大人の比率、識別できる人物像。",
        resultBody: "単純なフィルターではなく、完成したアニメの一場面に仕上げます。",
        examplesTitle: "同じ表現で、異なる人物と場面を。",
        examplesBody: "旅先、街、ランニングの構図を保ちながら、統一したアニメ表現へ変換します。",
        steps: [
          ["1", "鮮明な写真を選ぶ", "顔とポーズが分かる写真が適しています。"],
          ["2", "アップロード", "プリセットも文章入力も不要です。"],
          ["3", "生成して確認", "顔、手、服、背景を確認します。"],
        ],
        faqs: [
          [
            "画像や写真をアニメにするには？",
            "人物写真を 1 枚アップロードして生成します。画像をアニメにするのも、写真をアニメにするのも、このページでは同じ処理です。",
          ],
          [
            "同じ人物に見えますか？",
            "人物らしさを保ちますが、細かな顔立ちは変わる場合があります。",
          ],
          ["プロンプトは必要ですか？", "不要です。固定されたアニメ表現を自動で適用します。"],
        ],
        examples: [
          { title: "アイスランドの旅", note: "オレンジのドレスと山の景色をアニメ映画の一場面へ。" },
          { title: "街歩き", note: "街並みと青いジャケットを映画的に再構成。" },
          { title: "ランニング", note: "ローアングルと動きをそのまま活かします。" },
        ],
        finalTitle: "写真を、完成したアニメの一場面へ。",
        finalBody: "ここで生成し、Berryonのキャンバスで続けて編集できます。",
      },
      ko: {
        seoTitle: "이미지를 애니메이션으로 | 사진을 애니메이션으로 | Berryon",
        seoDescription:
          "사진 한 장을 올리면 인물, 포즈, 의상과 배경을 유지한 채 영화 같은 손그림 애니메이션 장면으로 변환합니다. 프롬프트는 필요 없습니다.",
        badge: "사진을 애니메이션으로",
        title: "이미지를 애니메이션으로",
        body: "인물 사진 한 장을 올리면 얼굴 특징, 포즈, 의상과 배경 분위기를 살린 채 영화의 한 장면 같은 손그림 애니메이션으로 다시 그립니다. 프롬프트는 필요 없습니다.",
        runnerTitle: "이미지를 애니메이션으로",
        runnerBody: "사진 한 장을 올리면 애니메이션 방향을 자동으로 적용합니다.",
        primaryKeyword: "이미지를 애니메이션으로",
        cta: "애니메이션 인물 만들기",
        viewExamples: "예시 보기",
        chips: ["사진 한 장", "고정 애니메이션 스타일", "프롬프트 불필요"],
        beforeLabel: "사진",
        afterLabel: "애니메이션",
        styleRuleBody: "깔끔한 선, 영화 같은 색감, 자연스러운 성인 비율과 알아볼 수 있는 인물.",
        resultBody: "흔한 카툰 필터가 아닌 완성된 애니메이션 장면을 만듭니다.",
        examplesTitle: "하나의 스타일, 서로 다른 인물과 장면.",
        examplesBody: "여행, 거리, 러닝 사진의 구도를 유지하며 같은 애니메이션 언어로 바꿉니다.",
        steps: [
          ["1", "선명한 인물 선택", "얼굴과 포즈가 잘 보이는 사진이 좋습니다."],
          ["2", "사진 업로드", "프리셋이나 프롬프트 작성이 필요 없습니다."],
          ["3", "생성 후 확인", "얼굴, 손, 의상과 배경을 확인하세요."],
        ],
        faqs: [
          [
            "이미지나 사진을 애니메이션으로 바꾸려면?",
            "인물 사진 한 장을 올리고 생성하면 됩니다. 이미지를 애니메이션으로 바꾸는 것과 사진을 애니메이션으로 바꾸는 것은 이 페이지에서 같은 처리입니다.",
          ],
          [
            "같은 인물로 유지되나요?",
            "정체성과 포즈를 유지하지만 작은 얼굴 특징은 달라질 수 있습니다.",
          ],
          ["프롬프트가 필요한가요?", "필요 없습니다. 사진만 올리면 됩니다."],
        ],
        examples: [
          { title: "아이슬란드 여행", note: "주황색 원피스와 산 풍경을 애니메이션의 한 장면으로." },
          { title: "도시 산책", note: "거리와 파란 재킷을 영화적인 프레임으로 유지합니다." },
          { title: "러닝 동작", note: "로우 앵글과 보폭을 그대로 살립니다." },
        ],
        finalTitle: "사진 한 장을 완성된 애니메이션 장면으로.",
        finalBody: "여기서 생성한 뒤 Berryon 캔버스에서 계속 편집하세요.",
      },
    },
  },
  {
    slug: "photo-to-comic",
    route: "/photo-to-comic",
    promptSlug: "photo-to-western-comic",
    examples: [
      {
        beforeSrc: "/style-collection/comic-before.webp",
        afterSrc: "/style-collection/comic-after.webp",
      },
      {
        beforeSrc: "/cartoon-styles/comic-editorial-source.webp",
        afterSrc: "/cartoon-styles/comic-editorial.webp",
      },
      {
        beforeSrc: "/cartoon-styles/comic-cafe-source.webp",
        afterSrc: "/cartoon-styles/comic-cafe.webp",
      },
    ],
    copy: {
      en: {
        seoTitle: "AI Comic Filter | Turn Photos into Comic Art | Berryon",
        seoDescription:
          "Turn a portrait into Western comic art with inked contours, halftone texture, and a graphic-novel color palette.",
        badge: "AI comic filter",
        title: "Turn a Photo into Comic Art",
        body: "Upload a portrait and rebuild it as a Western comic panel with confident ink, halftone texture, and restrained print color. No style picker or prompt writing.",
        runnerTitle: "Apply the comic treatment",
        runnerBody: "Upload one photo. Berryon applies the Western comic direction automatically.",
        primaryKeyword: "AI comic filter",
        cta: "Create comic portrait",
        viewExamples: "View examples",
        chips: ["Portrait to comic", "Ink and halftone", "No prompt needed"],
        beforeLabel: "PHOTO",
        afterLabel: "COMIC",
        styleRuleBody:
          "Bold hand-inked contours, controlled halftone, paper grain, and mature proportions.",
        resultBody: "A composed graphic-novel frame, not an anime look or a sticker effect.",
        examplesTitle: "Comic art that responds to the original scene.",
        examplesBody:
          "Street, editorial, and café portraits keep their distinct composition while sharing one clear Western comic language.",
        steps: [
          [
            "1",
            "Choose a strong portrait",
            "Clear lighting and silhouette give the ink structure.",
          ],
          ["2", "Upload it", "The comic direction is already built in."],
          [
            "3",
            "Review the panel",
            "Check identity, hands, clothing, and small background details.",
          ],
        ],
        faqs: [
          [
            "What is an AI comic filter?",
            "It redraws a photo with comic ink, halftone shading, paper texture, and a limited print palette.",
          ],
          [
            "Is this an anime filter?",
            "No. This page targets Western comic and graphic-novel language rather than anime.",
          ],
          [
            "Do I need to write a comic prompt?",
            "No. Upload one photo and the fixed treatment is applied automatically.",
          ],
        ],
        examples: [
          {
            title: "Skate park motion",
            note: "A skate park trick becomes a graphic-novel frame with inked edges and halftone.",
          },
          {
            title: "Editorial fashion",
            note: "Strong styling gains ink weight and aged print texture.",
          },
          {
            title: "Café portrait",
            note: "Warm wood and a quiet pose become a contemporary graphic-novel frame.",
          },
        ],
        finalTitle: "Turn one portrait into a real comic panel.",
        finalBody:
          "Generate the first result here, then continue variants and edits in Berryon's canvas.",
      },
      "zh-CN": {
        seoTitle: "AI 漫画滤镜 | 照片转欧美漫画 | Berryon",
        seoDescription:
          "AI 漫画滤镜与照片转欧美漫画工具：上传人像或街拍照片，自动重绘为粗细墨线、半色调网点与克制印刷配色的图像小说分镜，无需写提示词，支持画布续编。",
        badge: "AI 漫画滤镜",
        title: "把照片变成欧美漫画",
        body: "上传一张人像，用有力墨线、半色调网点和克制印刷色重绘成欧美漫画画面。不用挑风格，也不用写提示词。",
        runnerTitle: "应用欧美漫画风格",
        runnerBody: "上传一张照片，Berryon 会自动完成欧美漫画重绘。",
        primaryKeyword: "AI 漫画滤镜",
        cta: "生成漫画人像",
        viewExamples: "查看示例",
        chips: ["人像转漫画", "墨线与网点", "无需提示词"],
        beforeLabel: "原图",
        afterLabel: "漫画",
        styleRuleBody: "手绘粗细墨线、克制网点、纸张颗粒，以及自然的成人比例。",
        resultBody: "得到完整的图像小说画面，而不是动漫风或贴纸滤镜。",
        examplesTitle: "漫画风格也应该回应原来的场景。",
        examplesBody: "街头、时装和咖啡馆人像各自保留构图，同时共享清晰的欧美漫画语言。",
        steps: [
          ["1", "选择有力量的人像", "清楚的光线和轮廓能给墨线提供结构。"],
          ["2", "上传照片", "漫画方向已经固定在页面里。"],
          ["3", "检查画面", "确认人物、手、服装和背景小细节。"],
        ],
        faqs: [
          ["什么是 AI 漫画滤镜？", "它会用漫画墨线、半色调阴影、纸张纹理和有限印刷色重绘照片。"],
          ["这是动漫滤镜吗？", "不是。这个页面明确针对欧美漫画和图像小说，而不是日系动漫。"],
          ["需要自己写漫画提示词吗？", "不需要，上传一张照片即可自动应用固定风格。"],
        ],
        examples: [
          { title: "滑板瞬间", note: "海边滑板腾空的一刻，用有力墨线与网点定格。" },
          { title: "时装编辑", note: "强烈造型获得更重的墨线和旧印刷肌理。" },
          { title: "咖啡馆人像", note: "暖木空间和安静姿态转成当代图像小说画面。" },
        ],
        finalTitle: "把一张人像做成真正的漫画分镜。",
        finalBody: "先在这里生成，再到 Berryon 画布里继续做变体和编辑。",
      },
      ja: {
        seoTitle: "AIコミックフィルター | 写真をアメコミ風に | Berryon",
        seoDescription:
          "写真を欧米コミック・グラフィックノベル風に変換する AI コミックフィルター。力強いインク線とハーフトーン網点、抑えた印刷色をプロンプト不要で自動適用します。",
        badge: "AIコミックフィルター",
        title: "写真をコミックアートに",
        body: "人物写真を、力強い線とハーフトーン、印刷色を使った欧米コミックの一場面へ変換します。文章入力は不要です。",
        runnerTitle: "コミック表現を適用",
        runnerBody: "写真を1枚アップロードすると、欧米コミック表現を自動で適用します。",
        primaryKeyword: "AI コミック フィルター",
        cta: "コミック画像を作る",
        viewExamples: "作例を見る",
        chips: ["写真をコミック化", "インクと網点", "プロンプト不要"],
        beforeLabel: "写真",
        afterLabel: "コミック",
        styleRuleBody: "手描きの太い線、ハーフトーン、紙の粒子、自然な大人の比率。",
        resultBody: "アニメやステッカーではなく、構成されたグラフィックノベルの一場面。",
        examplesTitle: "元の場面を活かすコミック表現。",
        examplesBody:
          "街、ファッション、カフェの構図を保ちながら、一貫した欧米コミック表現にします。",
        steps: [
          ["1", "輪郭の明快な写真", "光とシルエットが線画の骨格になります。"],
          ["2", "アップロード", "コミック表現は自動で適用されます。"],
          ["3", "結果を確認", "顔、手、服、背景を確認します。"],
        ],
        faqs: [
          ["AIコミックフィルターとは？", "写真をインク線、網点、紙質、限定色で描き直す機能です。"],
          ["アニメ風ですか？", "いいえ。欧米コミックとグラフィックノベルの表現です。"],
          ["プロンプトは必要ですか？", "不要です。写真をアップロードするだけです。"],
        ],
        examples: [
          { title: "スケートパーク", note: "空中の一瞬を、インク線と網点で描いた一コマに。" },
          { title: "ファッション", note: "スタイリングを重いインクと印刷質感で表現。" },
          { title: "カフェ", note: "暖かな空間を現代的なコミックの一場面へ。" },
        ],
        finalTitle: "人物写真を、本物のコミックの一場面へ。",
        finalBody: "ここで生成し、Berryonのキャンバスで続きを編集できます。",
      },
      ko: {
        seoTitle: "AI 코믹 필터 | 사진을 서양 만화로 | Berryon",
        seoDescription:
          "인물과 거리 사진을 굵은 잉크선, 하프톤 망점, 절제된 인쇄 색상의 서양 코믹 아트로 바꾸는 AI 코믹 필터. 프롬프트 입력 없이 사진 한 장으로 생성하세요.",
        badge: "AI 코믹 필터",
        title: "사진을 코믹 아트로",
        body: "인물 사진을 강한 잉크선, 하프톤과 절제된 인쇄 색상의 서양 코믹 장면으로 바꿉니다. 스타일 선택이나 프롬프트가 필요 없습니다.",
        runnerTitle: "코믹 스타일 적용",
        runnerBody: "사진 한 장을 올리면 서양 코믹 스타일을 자동 적용합니다.",
        primaryKeyword: "AI 코믹 필터",
        cta: "코믹 인물 만들기",
        viewExamples: "예시 보기",
        chips: ["인물 코믹 변환", "잉크와 하프톤", "프롬프트 불필요"],
        beforeLabel: "사진",
        afterLabel: "코믹",
        styleRuleBody: "손으로 그린 듯한 선, 절제된 하프톤, 종이 질감과 자연스러운 성인 비율.",
        resultBody: "애니메이션이나 스티커 효과가 아닌 완성된 그래픽 노블 장면.",
        examplesTitle: "원래 장면에 반응하는 코믹 아트.",
        examplesBody: "거리, 패션, 카페 인물의 구도를 유지하며 하나의 서양 코믹 언어로 바꿉니다.",
        steps: [
          ["1", "강한 인물 사진 선택", "선명한 빛과 실루엣이 잉크 구조를 만듭니다."],
          ["2", "사진 업로드", "코믹 방향은 이미 설정되어 있습니다."],
          ["3", "결과 확인", "인물, 손, 의상과 배경을 확인하세요."],
        ],
        faqs: [
          [
            "AI 코믹 필터란 무엇인가요?",
            "사진을 잉크선, 하프톤, 종이 질감과 제한된 색상으로 다시 그립니다.",
          ],
          ["애니메이션 필터인가요?", "아닙니다. 서양 코믹과 그래픽 노블 표현을 목표로 합니다."],
          ["프롬프트가 필요한가요?", "필요 없습니다. 사진만 업로드하면 됩니다."],
        ],
        examples: [
          { title: "스케이트 파크", note: "공중에 뜬 순간을 잉크 선과 망점으로 포착합니다." },
          { title: "에디토리얼 패션", note: "스타일링을 묵직한 잉크와 인쇄 질감으로 표현합니다." },
          { title: "카페 인물", note: "따뜻한 공간을 현대적인 그래픽 노블 장면으로 바꿉니다." },
        ],
        finalTitle: "인물 사진 한 장을 진짜 코믹 패널로.",
        finalBody: "여기서 생성한 뒤 Berryon 캔버스에서 변형하고 편집하세요.",
      },
    },
  },
  {
    slug: "ai-claymation-filter",
    route: "/ai-claymation-filter",
    promptSlug: "photo-to-claymation",
    examples: [
      {
        beforeSrc: "/style-collection/clay-before.webp",
        afterSrc: "/style-collection/clay-after.webp",
      },
      {
        beforeSrc: "/cartoon-styles/clay-pet-source.webp",
        afterSrc: "/cartoon-styles/clay-pet.webp",
      },
      {
        beforeSrc: "/cartoon-styles/clay-flowers-source.webp",
        afterSrc: "/cartoon-styles/clay-flowers.webp",
      },
    ],
    copy: {
      en: {
        seoTitle: "AI Claymation Filter | Turn Photos into Clay Art | Berryon",
        seoDescription:
          "Turn a portrait into a tactile stop-motion clay scene with matte modeling texture and handmade miniature details.",
        badge: "AI claymation filter",
        title: "Turn a Photo into Claymation",
        body: "Upload a person, pet, or still life and rebuild it as an unmistakably handmade stop-motion clay scene: chunky forms, sculpted seams, fingerprints, and miniature lighting. No prompt writing.",
        runnerTitle: "Create your clay scene",
        runnerBody: "Upload one photo. Berryon applies the handmade clay direction automatically.",
        primaryKeyword: "AI claymation filter",
        cta: "Create clay portrait",
        viewExamples: "View examples",
        chips: ["Photo to clay", "Handmade texture", "No prompt needed"],
        beforeLabel: "PHOTO",
        afterLabel: "CLAY",
        styleRuleBody:
          "Matte modeling clay, visible sculpting marks, miniature lighting, and mature proportions.",
        resultBody: "A tactile stop-motion scene rather than glossy 3D plastic or a toy filter.",
        examplesTitle: "People, pets, and flowers all work in clay.",
        examplesBody:
          "A meadow lamb, a family dog, and a flower arrangement become small handcrafted worlds while preserving their original subject and composition.",
        steps: [
          [
            "1",
            "Choose a readable photo",
            "Clear faces, clothing, and silhouettes translate best into clay.",
          ],
          ["2", "Upload it", "The handmade material direction is already set."],
          ["3", "Inspect the sculpture", "Review identity, hands, seams, and small scene details."],
        ],
        faqs: [
          [
            "What is an AI claymation filter?",
            "It rebuilds a photo as a stop-motion-inspired scene made from tactile modeling clay.",
          ],
          [
            "Will it look like glossy 3D?",
            "No. The fixed direction asks for matte clay, fingerprints, seams, and practical miniature lighting.",
          ],
          [
            "Do I need a claymation prompt?",
            "No. Upload one photo and Berryon applies the treatment automatically.",
          ],
        ],
        examples: [
          {
            title: "Lamb in the meadow",
            note: "Wool and grass become individually sculpted pieces of matte clay.",
          },
          {
            title: "Family pet",
            note: "Rolled clay fur and simplified paws turn the dog into a stop-motion puppet.",
          },
          {
            title: "Flower arrangement",
            note: "Pressed petals and lumpy stems make the still life unmistakably handmade.",
          },
        ],
        finalTitle: "Build a tiny clay world from one photo.",
        finalBody:
          "Generate the first clay scene here, then continue editing it in Berryon's canvas.",
      },
      "zh-CN": {
        seoTitle: "AI 黏土动画滤镜 | 照片转黏土风 | Berryon",
        seoDescription:
          "AI 黏土动画滤镜与照片转黏土风工具：将人物、宠物或静物照片重绘为哑光黏土质感、手工指纹塑形与微缩实景布光的定格动画画面，无需填写提示词即可生成。",
        badge: "AI 黏土动画滤镜",
        title: "把照片变成黏土动画",
        body: "上传人物、宠物或静物，把它重建成一眼可见的手工定格黏土场景：概括体块、塑形接缝、指纹和微缩布光。不需要写提示词。",
        runnerTitle: "生成你的黏土场景",
        runnerBody: "上传一张照片，Berryon 会自动应用手工黏土方向。",
        primaryKeyword: "AI 黏土动画滤镜",
        cta: "生成黏土人像",
        viewExamples: "查看示例",
        chips: ["照片转黏土", "手工材质", "无需提示词"],
        beforeLabel: "原图",
        afterLabel: "黏土",
        styleRuleBody: "哑光黏土、可见塑形痕迹、微缩布光，以及自然的成人比例。",
        resultBody: "得到有触感的定格动画场景，而不是油亮 3D 塑料或玩具滤镜。",
        examplesTitle: "动物、宠物和花卉都可以变成黏土。",
        examplesBody: "草地小羊、家养宠物和花艺静物都会变成小型手工世界，同时保留原主体与构图。",
        steps: [
          ["1", "选择容易识别的照片", "脸、服装和轮廓清楚时，黏土转化更稳定。"],
          ["2", "上传照片", "手工材质方向已经固定。"],
          ["3", "检查塑形结果", "重点检查身份、手、接缝和场景小细节。"],
        ],
        faqs: [
          ["什么是 AI 黏土动画滤镜？", "它会把照片重建成带有真实塑形触感的定格黏土场景。"],
          ["结果会像油亮的 3D 吗？", "不会。固定方向强调哑光黏土、指纹、接缝和微缩实景光。"],
          ["需要自己写黏土风提示词吗？", "不需要，上传一张照片即可自动生成。"],
        ],
        examples: [
          { title: "草地上的小羊", note: "羊毛和草叶变成一块块捏出来的哑光黏土。" },
          { title: "家养宠物", note: "卷出的黏土毛发和概括爪子让狗真正像定格动画偶。" },
          { title: "花艺静物", note: "压出的花瓣和不规则枝干让手工感一眼可见。" },
        ],
        finalTitle: "用一张照片搭出一个小小的黏土世界。",
        finalBody: "先在这里生成黏土画面，再到 Berryon 画布里继续编辑。",
      },
      ja: {
        seoTitle: "AIクレイアニメフィルター | 写真を粘土風に | Berryon",
        seoDescription:
          "人物・ペット・静物写真をマットな粘土質感と指跡、ミニチュア照明のストップモーション風に変換する AI クレイアニメフィルター。プロンプト不要で生成できます。",
        badge: "AIクレイアニメフィルター",
        title: "写真をクレイアニメに",
        body: "人物、ペット、静物を、太い造形、指跡、継ぎ目、ミニチュア照明を持つ明快な手作りクレイアニメへ変換します。",
        runnerTitle: "クレイシーンを作成",
        runnerBody: "写真を1枚アップロードすると、手作りの粘土表現を自動で適用します。",
        primaryKeyword: "AI クレイアニメ フィルター",
        cta: "クレイ画像を作る",
        viewExamples: "作例を見る",
        chips: ["写真を粘土化", "手作りの質感", "プロンプト不要"],
        beforeLabel: "写真",
        afterLabel: "クレイ",
        styleRuleBody: "マットな粘土、造形跡、ミニチュア照明、自然な大人の比率。",
        resultBody: "光沢のある3Dではなく、触感のあるストップモーションの一場面。",
        examplesTitle: "人物も、ペットも、花もクレイに。",
        examplesBody: "草原の子羊、犬、花の静物を、元の構図を保った小さな手作り世界へ変換します。",
        steps: [
          ["1", "分かりやすい写真", "顔、服、輪郭が明快な写真が適しています。"],
          ["2", "アップロード", "粘土の質感は自動で適用されます。"],
          ["3", "造形を確認", "人物、手、継ぎ目、背景を確認します。"],
        ],
        faqs: [
          [
            "AIクレイアニメフィルターとは？",
            "写真を触感のある粘土のストップモーション風に再構成します。",
          ],
          [
            "光沢のある3Dになりますか？",
            "いいえ。マットな粘土、指跡、継ぎ目、ミニチュア照明を重視します。",
          ],
          ["プロンプトは必要ですか？", "不要です。写真を1枚アップロードするだけです。"],
        ],
        examples: [
          { title: "草原の子羊", note: "羊毛と草を、一つずつこねたマットな粘土に。" },
          { title: "家族のペット", note: "丸めた毛と簡略化した足でストップモーションの犬に。" },
          { title: "花の静物", note: "押し出した花びらと不揃いな茎で手作り感を出します。" },
        ],
        finalTitle: "写真1枚から、小さな粘土の世界を。",
        finalBody: "ここで生成し、Berryonのキャンバスで続けて編集できます。",
      },
      ko: {
        seoTitle: "AI 클레이메이션 필터 | 사진을 점토 스타일로 | Berryon",
        seoDescription:
          "인물·반려동물·정물 사진을 무광 점토 질감, 손으로 빚은 자국과 미니어처 조명의 스톱모션 장면으로 바꾸는 AI 클레이메이션 필터. 프롬프트 없이 생성하세요.",
        badge: "AI 클레이메이션 필터",
        title: "사진을 클레이메이션으로",
        body: "인물, 반려동물 또는 정물을 두툼한 형태, 지문, 이음새와 미니어처 조명이 분명한 수제 스톱모션 장면으로 바꿉니다.",
        runnerTitle: "클레이 장면 만들기",
        runnerBody: "사진 한 장을 올리면 수제 점토 스타일을 자동으로 적용합니다.",
        primaryKeyword: "AI 클레이메이션 필터",
        cta: "클레이 인물 만들기",
        viewExamples: "예시 보기",
        chips: ["사진을 점토로", "수제 질감", "프롬프트 불필요"],
        beforeLabel: "사진",
        afterLabel: "클레이",
        styleRuleBody: "무광 점토, 보이는 조형 자국, 미니어처 조명과 자연스러운 성인 비율.",
        resultBody: "반짝이는 3D 장난감이 아닌 촉감 있는 스톱모션 장면.",
        examplesTitle: "사람, 반려동물과 꽃도 모두 클레이로.",
        examplesBody:
          "풀밭의 아기 양, 반려견과 꽃 정물을 원래 구도를 살린 작은 수제 세계로 바꿉니다.",
        steps: [
          ["1", "알아보기 쉬운 사진", "얼굴, 의상과 실루엣이 선명한 사진이 좋습니다."],
          ["2", "사진 업로드", "수제 점토 방향은 이미 설정되어 있습니다."],
          ["3", "조형 확인", "인물, 손, 이음새와 배경을 확인하세요."],
        ],
        faqs: [
          ["AI 클레이메이션 필터란?", "사진을 촉감 있는 점토 스톱모션 장면으로 재구성합니다."],
          [
            "반짝이는 3D처럼 보이나요?",
            "아닙니다. 무광 점토, 지문, 이음새와 미니어처 조명을 강조합니다.",
          ],
          ["프롬프트가 필요한가요?", "필요 없습니다. 사진 한 장만 업로드하세요."],
        ],
        examples: [
          { title: "풀밭의 아기 양", note: "양털과 풀잎을 하나씩 빚은 무광 점토로 바꿉니다." },
          { title: "반려동물", note: "말아 만든 털과 단순한 발로 스톱모션 강아지를 만듭니다." },
          { title: "꽃 정물", note: "눌러 만든 꽃잎과 불규칙한 줄기로 수제 감각을 보여 줍니다." },
        ],
        finalTitle: "사진 한 장으로 작은 점토 세계를.",
        finalBody: "여기서 생성한 뒤 Berryon 캔버스에서 계속 편집하세요.",
      },
    },
  },
] as const satisfies readonly CartoonStylePageDefinition[];

export function getCartoonStylePageBySlug(slug: string) {
  return cartoonStylePages.find((page) => page.slug === slug);
}

export function getCartoonStylePageByPathname(pathname: string) {
  const route = stripLocaleFromPath(pathname.split(/[?#]/)[0] || "/");
  return cartoonStylePages.find((page) => page.route === route);
}

export function getCartoonStyleToolPageDefinition(
  definition: CartoonStylePageDefinition,
  locale: MarketingLocale,
): MarketingToolPage {
  const copy = definition.copy[locale];
  const peerStyleSlug = definition.slug === "photo-to-anime" ? "photo-to-comic" : "photo-to-anime";
  return {
    slug: definition.slug,
    route: definition.route,
    title: copy.runnerTitle,
    description: copy.runnerBody,
    heroMode: "reference-redraw",
    primaryKeyword: copy.primaryKeyword,
    requiresReferenceImage: true,
    relatedTools: [peerStyleSlug, "ai-age-filter", "ai-image-upscaler"],
    promptPresetIds: [definition.promptSlug],
    faqs: copy.faqs.map(([question, answer]) => ({ question, answer })),
    seo: {
      title: copy.seoTitle,
      description: copy.seoDescription,
      canonicalPath: definition.route,
    },
  };
}

export function getCartoonStyleToolPageBySlug(
  slug: string,
  locale: MarketingLocale,
): MarketingToolPage | undefined {
  const definition = getCartoonStylePageBySlug(slug);
  return definition ? getCartoonStyleToolPageDefinition(definition, locale) : undefined;
}
