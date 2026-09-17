import type { MarketingModelPage } from "../schemas";

type ModelPageCopy = Pick<MarketingModelPage, "bestFor" | "description" | "title"> & {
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
    seo: {
      title: "Seedance 2.0：15秒カメラワーク検証 | Berryon",
      description:
        "Seedance 2.0 の実映像：バレーラリーと陶芸スタジオ、15秒 720p。キャンバスで 2.0 を起動するか、同じプロンプトを 2.5 と比較できます。",
    },
  },
};
