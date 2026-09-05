import type { MarketingModelPage } from "../schemas";

type ModelPageCopy = Pick<MarketingModelPage, "bestFor" | "description" | "title"> & {
  seo: Pick<MarketingModelPage["seo"], "description" | "title">;
};

export const jaModelPageCopy: Record<string, ModelPageCopy> = {
  "gpt-image-2": {
    title: "クリエイティブ制作向け GPT Image 2",
    description:
      "GPT Image 2 はテキストと画像を入力し、画像を生成・編集します。キャンペーン方向、構造化ビジュアルの下書き、参照画像編集、人が確認するSNS制作で試す価値があります。",
    bestFor: [
      "キャンペーンと広告方向の検討",
      "インフォグラフィックと図解の下書き",
      "参照画像を使う編集",
      "SNSフォーマットの試作",
    ],
    seo: {
      title: "GPT Image 2 生成・用途・制限 | Berryon",
      description:
        "GPT Image 2 の概要、OpenAI の公開情報、制作での用途と制限を確認し、Berryon で画像を1枚試せます。",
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
