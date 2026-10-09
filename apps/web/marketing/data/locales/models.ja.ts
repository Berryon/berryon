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
    title: "商品スチール、ポスター、分解図",
    description:
      "時計の商品写真、机の静物、スニーカー分解図、港のポスター。このページの GPT Image 2 実生成です。1枚試し、文字は校正してください。",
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
      title: "GPT Image 2：実物スチールとポスターを試す | Berryon",
      description:
        "商品スチール、ポスター、分解図。GPT Image 2 の実例4枚をこのページで見て1枚試し、文字は必ず校正してください。",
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
  "seedream-5-lite": {
    title: "レイアウト、多言語の文字、スケッチ編集",
    description:
      "キッチンのマインドマップ、年間レビューのスライド、聖堂の写真、色面から直したスマホ写真。4点とも Seedream 5.0 Lite の ByteDance 公式例です。",
    bestFor: ["密度の高いレイアウト", "スライド", "写真のような静止画", "スケッチ誘導の編集"],
    practicalNotes: [
      {
        title: "言葉はプロンプトに書く",
        body: "Berryon の Seedream 5.0 Lite は最新情報を調べません。ラベルを入れ、結果を校正します。",
      },
      {
        title: "行ごとに文字種を指定する",
        body: "このページの公式例は英語です。中国語、日本語、韓国語は文字種を書きます。韓国語の行はハングルのみ。",
      },
    ],
    limits: [
      {
        title: "最大4枚、2K または 3K",
        body: "Berryon は1回につき最大4枚、2K または 3K です。このページの試用は1枚です。",
      },
      {
        title: "レイヤーは Pro のツール",
        body: "Lite はレイヤーを返しません。分けるときは Seedream 5.0 Pro のレイヤーツールを使います。",
      },
    ],
    referenceLinks: [
      {
        source: "ByteDance Seed",
        title: "Seedream 5.0 Lite",
        href: "https://seed.bytedance.com/en/seedream5_0_lite",
        note: "公式モデルページ。このページの静止画はここから取っています。",
      },
      {
        source: "ByteDance Seed",
        title: "Seedream 5.0 Lite の紹介",
        href: "https://seed.bytedance.com/en/blog/deeper-thinking-more-accurate-generation-introducing-seedream-5-0-lite",
        note: "公開ノート。",
      },
    ],
    faqs: [
      {
        question: "Berryon の Seedream 5.0 Lite で何が指定できますか？",
        answer:
          "2K と 3K、1回につき最大4枚。比率は 1:1、3:2、2:3、3:4、4:3、9:16、16:9、21:9。サインインが必要で、生成ごとにクレジットを使います。リアルタイムのウェブ検索は使えません。",
      },
      {
        question: "このページの画像は Berryon の生成ですか？",
        answer: "いいえ。Seedream 5.0 Lite 製品ページの ByteDance 公式例です。",
      },
      {
        question: "Lite の生成はレイヤーですか？",
        answer: "いいえ。レイヤー分離は Seedream 5.0 Pro のツールです。",
      },
      {
        question: "図や多言語の行を調べてくれますか？",
        answer:
          "調べません。言葉をプロンプトに入れ、行ごとに文字種を書き、結果を校正します。韓国語の行はハングルのみ。",
      },
    ],
    seo: {
      title: "Seedream 5.0 Lite：レイアウト、多言語テキスト、スケッチ編集 | Berryon",
      description:
        "Berryon のキャンバスで Seedream 5.0 Lite：レイアウト、多言語テキスト、スケッチ編集。2K または 3K、最大4枚。静止画は公式例です。サインインが必要で、クレジットを使います。",
    },
  },
  "seedream-5-pro": {
    title: "図解、多言語ポスター、スケッチ編集",
    description:
      "コーヒーの図解、4言語の映画祭ポスター、夜明けの肖像、赤い印から直したリビング。4点とも Seedream 5.0 Pro の生成です。",
    bestFor: ["密度の高い図解", "スケッチ誘導の編集", "写真のような肖像", "多言語ポスター"],
    practicalNotes: [
      {
        title: "事実はプロンプトに書く",
        body: "Seedream 5.0 Pro は最新情報を調べません。ラベルと数値を入れ、結果を校正します。",
      },
      {
        title: "行ごとに文字種を指定する",
        body: "韓国語の行はハングルのみ。指定するまで漢字が混ざりました。",
      },
    ],
    limits: [
      {
        title: "1回1枚、1K または 2K",
        body: "Berryon は1回につき1枚、1K または 2K、参照画像は最大10枚です。",
      },
      {
        title: "レイヤーは別ツール",
        body: "画像生成はレイヤーを返しません。分けるときは Seedream 5.0 Pro のレイヤーツールを使います。",
      },
    ],
    referenceLinks: [
      {
        source: "ByteDance Seed",
        title: "Seedream 5.0 Pro",
        href: "https://seed.bytedance.com/en/seedream5_0_pro",
        note: "公式モデルページ。図解、位置指定の編集、写真表現、多言語テキスト。",
      },
      {
        source: "ByteDance Seed",
        title: "Seedream 5.0 Pro の紹介",
        href: "https://seed.bytedance.com/en/blog/beyond-generation-it-understands-design-introducing-seedream-5-0-pro",
        note: "公開ノート。",
      },
    ],
    faqs: [
      {
        question: "Berryon の Seedream 5.0 Pro で何が指定できますか？",
        answer:
          "1K と 2K、1回につき1枚、参照画像は最大10枚。比率は 1:1、3:2、2:3、3:4、4:3、9:16、16:9、21:9。サインインが必要で、生成ごとにクレジットを使います。",
      },
      {
        question: "生成結果はレイヤーですか？",
        answer: "いいえ。リビングの編集は1枚の画像です。レイヤー分離は Berryon の別ツールです。",
      },
      {
        question: "多言語ポスターの文字を崩さないには？",
        answer:
          "行ごとに文字種を書きます。映画祭ポスターの最初の一枚は、ハングルのみと書くまで韓国語の行に漢字が混ざりました。すべての行を確認します。",
      },
      {
        question: "図解の事実を調べてくれますか？",
        answer: "調べません。ラベルと数値をプロンプトに入れ、結果を校正します。",
      },
    ],
    seo: {
      title: "Seedream 5.0 Pro：図解、多言語ポスター、スケッチ編集 | Berryon",
      description:
        "Berryon のキャンバスで Seedream 5.0 Pro の画像生成と編集：図解、多言語ポスター、肖像、スケッチ編集。サインインが必要で、クレジットを使います。",
    },
  },
  "seedance-2-0": {
    title: "Seedance 2.0 の実クリップ：バレーと陶芸",
    description:
      "15秒の Seedance 2.0 実クリップが2本。インドアバレーのラリーと陶芸スタジオのワンテイク、720p 16:9。このページのキャンバスで 2.0 または 2.0 Fast を起動できます。",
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
      title: "Seedance 2.0：15秒の実クリップ | Berryon",
      description:
        "バレーのラリーと陶芸スタジオ。Seedance 2.0 の実クリップ、15秒・720p・16:9。キャンバスで 2.0 または 2.0 Fast を起動できます。",
    },
  },
};
