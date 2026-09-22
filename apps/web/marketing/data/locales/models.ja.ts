import type { MarketingModelPage } from "../schemas";

type ModelPageCopy = Pick<MarketingModelPage, "bestFor" | "description" | "title"> & {
  faqs?: MarketingModelPage["faqs"];
  limits?: MarketingModelPage["limits"];
  practicalNotes?: MarketingModelPage["practicalNotes"];
  referenceLinks?: MarketingModelPage["referenceLinks"];
  seo: Pick<MarketingModelPage["seo"], "description" | "title">;
};

export const jaModelPageCopy: Record<string, ModelPageCopy> = {
  "gpt-image-2": {
    title: "ポスター、商品写真、確認できる編集",
    description:
      "OpenAI GPT Image 2 はテキストと画像から画像を生成・編集します。商業スチール、ポスター、分解図に使い、文字は必ず校正します。",
    bestFor: [
      "商業商品スチール",
      "ポスターとソーシャル枠",
      "分解図と注釈ボード",
      "参照画像を使う編集",
    ],
    faqs: [
      {
        question: "GPT Image 2 は最終タイポグラフィを作れますか？",
        answer:
          "使える文字は生成できますが、納品前に必ず校正し、重要な文字組みを作り直してください。",
      },
      {
        question: "実務の流れは？",
        answer:
          "制作ブリーフを作り、少数生成して構図と文字を確認し、選んだ結果をキャンバスへ進めます。",
      },
    ],
    seo: {
      title: "GPT Image 2 生成：ポスター・商品写真・編集 | Berryon",
      description:
        "OpenAI GPT Image 2 で画像を生成・編集。実際の商品写真、ポスター、分解図を見てから、このページで medium 品質の1枚を試せます。文字は校正してください。",
    },
  },
  "nano-banana-2": {
    title: "商品静物、ネイティブなバナーとストリップ",
    description:
      "1リクエストにつき1枚。ネイティブな 4:1 バナーと 1:4 ストリップを含みます。Nano Banana 2 の4つの仕事を見てから、自分の方向を試してください。",
    bestFor: [
      "商品と飲料の静物",
      "ネイティブな 4:1 バナーと 1:4 ストリップ",
      "速い単画像の方向確認",
    ],
    practicalNotes: [
      {
        title: "1枚見てから決める",
        body: "登録ルートは1リクエストにつき1枚です。長い編集の前に方向を確認する用途です。",
      },
      {
        title: "横長と縦長の比率がある",
        body: "1:4、4:1、1:8、8:1 と、一般的なSNS比率を使えます。",
      },
    ],
    limits: [
      {
        title: "バッチ生成ではない",
        body: "別の画像が必要なら、もう一度リクエストします。このルートはセットを返しません。",
      },
      {
        title: "背景削除ではない",
        body: "背景削除は別のツールです。Nano Banana 2 の機能ではありません。",
      },
    ],
    referenceLinks: [
      {
        source: "Google",
        title: "Nano Banana 2 発表記事",
        href: "https://blog.google/innovation-and-ai/technology/ai/nano-banana-2/",
        note: "Google の記事。Nano Banana 2 は Gemini 3.1 Flash Image のコミュニティ名です。",
      },
      {
        source: "Google DeepMind",
        title: "Gemini 3.1 Flash Image モデルページ",
        href: "https://deepmind.google/models/gemini-image/flash/",
        note: "この Flash 画像モデルの DeepMind ページです。",
      },
      {
        source: "Google DeepMind",
        title: "Gemini 3.1 Flash Image モデルカード",
        href: "https://storage.googleapis.com/deepmind-media/Model-Cards/Gemini-3-1-Flash-Image-Model-Card.pdf",
        note: "評価と安全性の文脈をまとめたモデルカードです。",
      },
      {
        source: "Reddit",
        title: "コミュニティの議論",
        href: "https://www.reddit.com/r/Bard/comments/1rea45x/nano_banana_2_is_real_gemini_31_flash_image_just/",
        note: "公開についてのコミュニティスレッドです。Berryon の結果ではありません。",
      },
    ],
    faqs: [
      {
        question: "Nano Banana 2 はいつ使いますか？",
        answer:
          "1枚の方向を速く確認するとき、特にバナー、ストリップ、その他の特殊な画角に向きます。",
      },
      {
        question: "バッチ生成できますか？",
        answer: "できません。登録ルートは1リクエストにつき1枚です。別の画像はもう一度実行します。",
      },
      {
        question: "背景は消せますか？",
        answer: "消せません。背景削除は別のツールです。",
      },
    ],
    seo: {
      title: "Nano Banana 2 生成：商品、バナー、ストリップ | Berryon",
      description:
        "Nano Banana 2（Gemini 3.1 Flash Image）で1枚ずつ生成。商品静物、柚子スパークリングティー、ネイティブな 4:1 バナーと 1:4 ストリップを見られます。",
    },
  },
  "seedance-2-0": {
    title: "カメラワーク検証向け Seedance 2.0",
    description:
      "15秒の Seedance 2.0 実クリップが2本。インドアバレーのラリーと陶芸スタジオのワンテイク。カメラ動作、被写体の安定、テンポを見てから 2.0 または 2.0 Fast を起動します。",
    bestFor: ["短いカメラワーク検証", "商品・編集向け動画", "15秒 720p のモーション研究"],
    faqs: [
      {
        question: "Seedance 2.0 の実例で何が分かりますか？",
        answer:
          "実際の15秒・720p・16:9出力で、カメラ動作、被写体の安定、テンポ、音声を確認できます。",
      },
      {
        question: "静止画にも使えますか？",
        answer: "静止画ではなく、先に画像モデルで方向性を決めてから動きを試します。",
      },
    ],
    seo: {
      title: "Seedance 2.0：15秒カメラワーク検証 | Berryon",
      description:
        "Seedance 2.0 の実映像：バレーラリーと陶芸スタジオ、15秒 720p。キャンバスで 2.0 を起動するか、同じプロンプトを 2.5 と比較できます。",
    },
  },
};
