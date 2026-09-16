import type { MarketingModelPage } from "../schemas";

type ModelPageCopy = Pick<MarketingModelPage, "bestFor" | "description" | "title"> & {
  seo: Pick<MarketingModelPage["seo"], "description" | "title">;
};

export const jaModelPageCopy: Record<string, ModelPageCopy> = {
  "gpt-image-2": {
    title: "ポスター、商品写真、確認できる編集",
    description:
      "OpenAI GPT Image 2 はテキストと画像から画像を生成・編集します。商業スチール、ポスター、図解に使い、文字は必ず校正します。",
    bestFor: [
      "商業商品スチール",
      "ポスターとソーシャル枠",
      "インフォグラフィックと図解の下書き",
      "参照画像を使う編集",
    ],
    seo: {
      title: "GPT Image 2 生成：ポスター・商品写真・編集 | Berryon",
      description:
        "OpenAI GPT Image 2 で画像を生成・編集。実際の商品写真、ポスター、図解を見てから、このページで medium 品質の1枚を試せます。文字は校正してください。",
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
    title: "AI 動画生成向け Seedance 2.0",
    description:
      "Seedance 2.0 は、カメラ動作、参照フレームの安定性、テンポ、複数ショットの方向性が重要な短いモーションテストに向きます。",
    bestFor: [
      "映画的な画像から動画へのテスト",
      "商品モーション短編",
      "編集・キャンペーン動画の検討",
    ],
    seo: {
      title: "Seedance 2.0 AI 動画生成向け | Berryon",
      description:
        "Seedance 2.0 の強み、制限、公式参考、画像から動画へのプロンプト例を確認できます。",
    },
  },
};
