import type { MarketingModelPage } from "../schemas";

type ModelPageCopy = Pick<MarketingModelPage, "bestFor" | "description" | "title"> & {
  faqs?: MarketingModelPage["faqs"];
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
    title: "高速画像イテレーション向け Nano Banana 2",
    description:
      "Nano Banana 2 は、高速な単一画像探索、幅広いアスペクト比テスト、素早く判断したいビジュアル方向に向きます。",
    bestFor: [
      "高速な単一画像プロンプトテスト",
      "ファッション、商品、SNS ビジュアルのバリエーション",
      "横長・縦長フォーマットの実験",
    ],
    faqs: [
      {
        question: "Nano Banana 2 はいつ使いますか？",
        answer:
          "単一画像の方向性を素早く判断するとき、特に極端な横長・縦長比率のテストに向きます。",
      },
      {
        question: "バッチ生成できますか？",
        answer: "現在のルートは1リクエスト1出力なので、必要な数だけ実行します。",
      },
    ],
    seo: {
      title: "Nano Banana 2 画像生成ツール | Berryon",
      description:
        "Nano Banana 2 の強み、制限、アスペクト比対応、外部参考、商品・ファッション・SNS 向けプロンプト例を確認できます。",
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
