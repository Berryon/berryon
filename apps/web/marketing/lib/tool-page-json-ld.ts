import { getLocalizedModelPages, type MarketingPrompt, type MarketingToolPage } from "../data";
import { getLocalizedPath, type MarketingLocale } from "./i18n";
import { marketingAssetUrl } from "./marketing-assets";
import { getPromptAspectRatio } from "./marketing-tools-api";
import { createBreadcrumbJsonLd, createFaqJsonLd, getCanonicalUrl, type JsonLd } from "./page-meta";
import { getLocalizedPromptDetailPath } from "./prompt-routes";
import { appUrl, siteUrl } from "./routes";

type CreateToolPageJsonLdInput = {
  locale: MarketingLocale;
  page: MarketingToolPage;
  prompts: MarketingPrompt[];
  structuredDataMode?: "operation" | "prompt";
  usesInlineToolRunner: boolean;
};

const toolPageStructuredDataCopy = {
  en: {
    breadcrumbRoot: "AI tools",
    softwareCategory: "AI visual creation tool",
    freeOffer: "Public tool page with credit-based generation after sign-in",
    browserRequirements: "Modern web browser. AI generation requires a Berryon account.",
    inlineAction: "Generate the first result on this tool page",
    canvasAction: "Open the prepared Berryon canvas",
    howToName: "How to use",
    howToDescription:
      "Choose a real prompt, run the first generation, then continue in Berryon's canvas when the result is worth deeper editing.",
    operationHowToDescription:
      "Upload a source image, run one AI operation, then review the result before downloading or continuing in Berryon's canvas.",
    choosePrompt: "Choose a real prompt preset",
    choosePromptText:
      "Start from a structured prompt with a recommended model, output format, and intended creative direction.",
    generateHere: "Generate the first result on the page",
    generateHereText:
      "Sign in, spend credits, and run one medium-quality image generation without leaving the marketing tool page.",
    openCanvas: "Open the prepared canvas",
    openCanvasText:
      "Send the selected prompt, model, and generation settings into Berryon's canvas workspace.",
    continueCanvas: "Continue in canvas",
    continueCanvasText:
      "Move the result into Berryon for references, variants, comparison, and deeper visual editing.",
    uploadSource: "Upload the source image",
    uploadSourceText:
      "Choose the product photo, portrait, or object image you want to process on this page.",
    runOperation: "Run the AI operation",
    runOperationText:
      "Sign in, spend credits, and generate one task result without leaving the tool page.",
    reviewOperation: "Review the result",
    reviewOperationText:
      "Check subject edges, transparent areas, labels, faces, and shadows before downloading or continuing in canvas.",
    promptListName: "prompt presets",
    promptAction: "Use this prompt in Berryon",
  },
  "zh-CN": {
    breadcrumbRoot: "AI 工具",
    softwareCategory: "AI 视觉创作工具",
    freeOffer: "公开工具页；登录后按点数生成",
    browserRequirements: "现代浏览器。AI 生成需要 Berryon 账号。",
    inlineAction: "在当前工具页生成第一张结果",
    canvasAction: "打开已准备好的 Berryon 画布",
    howToName: "使用方法",
    howToDescription: "选择真实提示词，先完成第一次生成；结果可信后再进入 Berryon 画布深度编辑。",
    operationHowToDescription:
      "上传源图片，运行一次 AI 处理；下载或进入 Berryon 画布前先检查结果。",
    choosePrompt: "选择真实提示词预设",
    choosePromptText: "从带有推荐模型、输出画幅和创作方向的结构化提示词开始。",
    generateHere: "在页面生成第一张结果",
    generateHereText: "登录后消耗点数，在营销工具页内生成 1 张中等质量图片。",
    openCanvas: "打开已准备好的画布",
    openCanvasText: "把选中的提示词、模型和生成设置带入 Berryon 画布工作区。",
    continueCanvas: "进入画布继续",
    continueCanvasText: "把结果带到 Berryon，用于参考图、变体、对比和更深的视觉编辑。",
    uploadSource: "上传源图片",
    uploadSourceText: "选择要在当前页面处理的商品图、人像或物体图片。",
    runOperation: "运行 AI 处理",
    runOperationText: "登录后消耗点数，在当前工具页完成一次处理任务。",
    reviewOperation: "检查结果",
    reviewOperationText: "下载或进入画布前，检查主体边缘、透明区域、标签、人脸和阴影。",
    promptListName: "提示词预设",
    promptAction: "在 Berryon 使用这个提示词",
  },
  ja: {
    breadcrumbRoot: "AI ツール",
    softwareCategory: "AI ビジュアル制作ツール",
    freeOffer: "公開ツールページ。ログイン後はクレジットで生成",
    browserRequirements: "モダンブラウザ。AI 生成には Berryon アカウントが必要です。",
    inlineAction: "このツールページで最初の結果を生成",
    canvasAction: "準備済みの Berryon キャンバスを開く",
    howToName: "使い方",
    howToDescription:
      "実際のプロンプトを選び、最初の生成を行い、結果が有用な場合は Berryon のキャンバスでさらに編集します。",
    operationHowToDescription:
      "元画像をアップロードし、AI 処理を 1 回実行してから、ダウンロードまたは Berryon キャンバスで続ける前に結果を確認します。",
    choosePrompt: "実際のプロンプトプリセットを選ぶ",
    choosePromptText: "推奨モデル、出力形式、制作方向を持つ構造化プロンプトから始めます。",
    generateHere: "ページ上で最初の結果を生成",
    generateHereText:
      "ログイン後、クレジットを使ってマーケティングツールページ内で中品質画像を 1 枚生成します。",
    openCanvas: "準備済みキャンバスを開く",
    openCanvasText: "選んだプロンプト、モデル、生成設定を Berryon のキャンバスに渡します。",
    continueCanvas: "キャンバスで続ける",
    continueCanvasText:
      "結果を Berryon に移し、参照、バリエーション、比較、さらに深い編集を行います。",
    uploadSource: "元画像をアップロード",
    uploadSourceText: "このページで処理する商品写真、人物写真、またはオブジェクト画像を選びます。",
    runOperation: "AI 処理を実行",
    runOperationText: "ログイン後、クレジットを使ってこのツールページ内で 1 回処理します。",
    reviewOperation: "結果を確認",
    reviewOperationText:
      "ダウンロードまたはキャンバスで続ける前に、エッジ、透明部分、ラベル、顔、影を確認します。",
    promptListName: "プロンプトプリセット",
    promptAction: "Berryon でこのプロンプトを使う",
  },
  ko: {
    breadcrumbRoot: "AI 도구",
    softwareCategory: "AI 비주얼 제작 도구",
    freeOffer: "공개 도구 페이지. 로그인 후 크레딧 기반 생성",
    browserRequirements: "최신 웹 브라우저. AI 생성에는 Berryon 계정이 필요합니다.",
    inlineAction: "이 도구 페이지에서 첫 결과 생성",
    canvasAction: "준비된 Berryon 캔버스 열기",
    howToName: "사용 방법",
    howToDescription:
      "실제 프롬프트를 선택하고 첫 생성을 실행한 뒤 결과가 유용할 때 Berryon 캔버스에서 더 깊게 편집합니다.",
    operationHowToDescription:
      "원본 이미지를 업로드하고 AI 작업을 한 번 실행한 뒤 다운로드하거나 Berryon 캔버스에서 계속하기 전에 결과를 확인합니다.",
    choosePrompt: "실제 프롬프트 프리셋 선택",
    choosePromptText: "추천 모델, 출력 형식, 제작 방향이 연결된 구조화 프롬프트에서 시작합니다.",
    generateHere: "페이지에서 첫 결과 생성",
    generateHereText:
      "로그인 후 크레딧을 사용해 마케팅 도구 페이지 안에서 중간 품질 이미지 1장을 생성합니다.",
    openCanvas: "준비된 캔버스 열기",
    openCanvasText: "선택한 프롬프트, 모델, 생성 설정을 Berryon 캔버스 작업 공간으로 보냅니다.",
    continueCanvas: "캔버스에서 계속",
    continueCanvasText:
      "결과를 Berryon으로 가져가 레퍼런스, 변형, 비교, 더 깊은 비주얼 편집을 이어갑니다.",
    uploadSource: "원본 이미지 업로드",
    uploadSourceText: "이 페이지에서 처리할 제품 사진, 인물 사진, 오브젝트 이미지를 선택합니다.",
    runOperation: "AI 작업 실행",
    runOperationText: "로그인 후 크레딧을 사용해 이 도구 페이지 안에서 작업 결과를 생성합니다.",
    reviewOperation: "결과 확인",
    reviewOperationText:
      "다운로드하거나 캔버스에서 계속하기 전에 가장자리, 투명 영역, 라벨, 얼굴, 그림자를 확인합니다.",
    promptListName: "프롬프트 프리셋",
    promptAction: "Berryon에서 이 프롬프트 사용",
  },
} as const satisfies Record<MarketingLocale, Record<string, string>>;

export function createToolPageJsonLd({
  locale,
  page,
  prompts,
  structuredDataMode = prompts.length > 0 ? "prompt" : "operation",
  usesInlineToolRunner,
}: CreateToolPageJsonLdInput): JsonLd[] {
  const copy = toolPageStructuredDataCopy[locale];
  const usesPromptWorkflow = structuredDataMode === "prompt";
  const pageUrl = getCanonicalUrl({
    title: page.seo.title,
    description: page.seo.description,
    canonicalPath: page.seo.canonicalPath,
    locale,
  });

  const jsonLd = [
    createFaqJsonLd(page.faqs),
    createBreadcrumbJsonLd(
      [
        { name: copy.breadcrumbRoot, path: "/image-tools" },
        { name: page.title, path: page.route },
      ],
      locale,
    ),
    createSoftwareApplicationJsonLd({
      copy,
      page,
      pageUrl,
      usesPromptWorkflow,
      usesInlineToolRunner,
    }),
    createHowToJsonLd({
      copy,
      page,
      pageUrl,
      usesPromptWorkflow,
      usesInlineToolRunner,
    }),
  ];
  return prompts.length > 0
    ? [...jsonLd, createPromptItemListJsonLd({ copy, locale, page, pageUrl, prompts })]
    : jsonLd;
}

function createSoftwareApplicationJsonLd({
  copy,
  page,
  pageUrl,
  usesPromptWorkflow,
  usesInlineToolRunner,
}: {
  copy: (typeof toolPageStructuredDataCopy)[MarketingLocale];
  page: MarketingToolPage;
  pageUrl: string;
  usesPromptWorkflow: boolean;
  usesInlineToolRunner: boolean;
}): JsonLd {
  return {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    "@id": `${pageUrl}#tool`,
    name: page.title,
    description: page.description,
    url: pageUrl,
    applicationCategory: "DesignApplication",
    applicationSubCategory: copy.softwareCategory,
    operatingSystem: "Web",
    browserRequirements: copy.browserRequirements,
    isAccessibleForFree: true,
    offers: {
      "@type": "Offer",
      category: copy.freeOffer,
      url: pageUrl,
    },
    featureList: [
      page.primaryKeyword,
      ...(usesPromptWorkflow
        ? ["Prompt presets", "Prompt editing"]
        : ["Source image upload", "AI image operation"]),
      usesInlineToolRunner ? "Current-page first generation" : "Canvas launch handoff",
      "Canvas continuation",
    ],
    potentialAction: {
      "@type": "CreateAction",
      name: usesInlineToolRunner ? copy.inlineAction : copy.canvasAction,
      target: {
        "@type": "EntryPoint",
        urlTemplate: usesInlineToolRunner ? pageUrl : siteUrl(appUrl("/")),
      },
    },
  };
}

function createHowToJsonLd({
  copy,
  page,
  pageUrl,
  usesPromptWorkflow,
  usesInlineToolRunner,
}: {
  copy: (typeof toolPageStructuredDataCopy)[MarketingLocale];
  page: MarketingToolPage;
  pageUrl: string;
  usesPromptWorkflow: boolean;
  usesInlineToolRunner: boolean;
}): JsonLd {
  const secondStep = usesInlineToolRunner
    ? { name: copy.generateHere, text: copy.generateHereText }
    : { name: copy.openCanvas, text: copy.openCanvasText };

  return {
    "@context": "https://schema.org",
    "@type": "HowTo",
    "@id": `${pageUrl}#how-to`,
    name: `${copy.howToName} ${page.title}`,
    description: usesPromptWorkflow ? copy.howToDescription : copy.operationHowToDescription,
    mainEntityOfPage: pageUrl,
    step: usesPromptWorkflow
      ? [
          {
            "@type": "HowToStep",
            position: 1,
            name: copy.choosePrompt,
            text: copy.choosePromptText,
          },
          { "@type": "HowToStep", position: 2, url: pageUrl, ...secondStep },
          {
            "@type": "HowToStep",
            position: 3,
            name: copy.continueCanvas,
            text: copy.continueCanvasText,
          },
        ]
      : [
          {
            "@type": "HowToStep",
            position: 1,
            name: copy.uploadSource,
            text: copy.uploadSourceText,
          },
          {
            "@type": "HowToStep",
            position: 2,
            url: pageUrl,
            name: usesInlineToolRunner ? copy.runOperation : copy.openCanvas,
            text: usesInlineToolRunner ? copy.runOperationText : copy.openCanvasText,
          },
          {
            "@type": "HowToStep",
            position: 3,
            name: copy.reviewOperation,
            text: copy.reviewOperationText,
          },
        ],
  };
}

function createPromptItemListJsonLd({
  copy,
  locale,
  page,
  pageUrl,
  prompts,
}: {
  copy: (typeof toolPageStructuredDataCopy)[MarketingLocale];
  locale: MarketingLocale;
  page: MarketingToolPage;
  pageUrl: string;
  prompts: MarketingPrompt[];
}): JsonLd {
  const modelPages = getLocalizedModelPages(locale);

  return {
    "@context": "https://schema.org",
    "@type": "ItemList",
    "@id": `${pageUrl}#prompt-presets`,
    name: `${page.title} ${copy.promptListName}`,
    mainEntityOfPage: pageUrl,
    itemListElement: prompts.map((prompt, index) => {
      const modelPage = modelPages.find((model) => model.modelId === prompt.recommendedModel);
      const modelUrl = modelPage ? siteUrl(getLocalizedPath(modelPage.route, locale)) : undefined;

      return {
        "@type": "ListItem",
        position: index + 1,
        url: getPromptDetailUrl(prompt, locale),
        item: {
          "@type": "CreativeWork",
          "@id": `${pageUrl}#prompt-${prompt.slug}`,
          name: prompt.title,
          description: prompt.description,
          text: prompt.prompt,
          image: absoluteAssetUrl(prompt.thumbnail),
          encodingFormat: prompt.mediaType,
          about: modelUrl
            ? { "@type": "SoftwareApplication", name: prompt.recommendedModel, url: modelUrl }
            : prompt.recommendedModel,
          keywords: [
            ...prompt.category,
            prompt.recommendedModel,
            getPromptAspectRatio(prompt),
            page.primaryKeyword,
          ],
          potentialAction: {
            "@type": "CreateAction",
            name: copy.promptAction,
            target: {
              "@type": "EntryPoint",
              urlTemplate: siteUrl(
                `${getLocalizedPath(page.route, locale)}#prompt=${encodeURIComponent(prompt.slug)}`,
              ),
            },
          },
        },
      };
    }),
  };
}

function getPromptDetailUrl(prompt: MarketingPrompt, locale: MarketingLocale) {
  return siteUrl(getLocalizedPromptDetailPath(prompt, locale));
}

function absoluteAssetUrl(src: string) {
  return new URL(marketingAssetUrl(src), siteUrl("/")).href;
}
