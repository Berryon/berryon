import { MARKETING_BILLING } from "../../lib/format-usd";
import { MARKETING_PRICES as PRICES } from "../../lib/marketing-price";
import type { MarketingModelPage } from "../schemas";

type ModelPageCopy = Pick<MarketingModelPage, "bestFor" | "description" | "title"> & {
  faqs?: MarketingModelPage["faqs"];
  proofs?: Array<{ id: string; title: string; caption: string }>;
  limits?: MarketingModelPage["limits"];
  practicalNotes?: MarketingModelPage["practicalNotes"];
  referenceLinks?: MarketingModelPage["referenceLinks"];
  seo: Pick<MarketingModelPage["seo"], "description" | "title">;
};

export const jaModelPageCopy: Record<string, ModelPageCopy> = {
  "gpt-image-2": {
    title: "キャンペーン静止画を生成",
    description:
      "制作 brief から写実的なルックブック静止画を作ります。Berryon で 1 枚生成し、結果を確認します。",
    bestFor: [
      "写実的なキャンペーン静止画",
      "制作 brief のプロンプト",
      "キャンバスでの参照画像編集",
      "確認が必要な画像内文字",
    ],
    practicalNotes: [
      {
        title: "プロンプトを制作 brief として書く",
        body: "成果物、被写体、光、クロップ、フレーム外に残すものを指定します。このページのカードがその静止画を作った brief です。",
      },
      {
        title: "生成文字は下書き",
        body: "文字の位置と明瞭さはまだ失敗します。一語ずつ確認し、最終の文字組みは作り直します。",
      },
      {
        title: "このページとキャンバスは別です",
        body: "このページは 1 回 1 枚、6 つの一般的な比率、初期品質は medium です。参照編集、最大 4 枚、規則内のカスタムサイズはキャンバスにあります。",
      },
    ],
    limits: [
      {
        title: "一語ずつ確認する",
        body: "画像内の文字は誤記やずれが出ます。法務文、価格、最終組版は作り直します。",
      },
      {
        title: "次の生成は変わり得る",
        body: "人物、衣服、小さな印は生成ごとに変わります。毎回比べます。",
      },
      {
        title: "品質で価格が変わります",
        body: `このページの low は ${PRICES.gptImage2Low}、medium は ${PRICES.gptImage2Medium}、high は ${PRICES.gptImage2High} で、比率によって変わります。価格は提供元の公開価格で、実行前に表示されます。`,
      },
      {
        title: "正確な寸法は別のツール",
        body: "マスクや図面はここでは案内です。ピクセルが仕様と一致する必要があるときは決定的なツールを使います。",
      },
    ],
    faqs: [
      {
        question: "GPT Image 2 の 1 枚はいくらですか？",
        answer: `low は ${PRICES.gptImage2Low}、medium は ${PRICES.gptImage2Medium}、high は ${PRICES.gptImage2High} で、比率によって変わります。新規登録で ${MARKETING_BILLING.signupBalance} の残高が付きます。`,
      },
      {
        question: "GPT Image 2 のプロンプトには何を書く？",
        answer:
          "成果物、被写体、光、クロップ、フレーム外に残すものを書きます。このページのカードが静止画を作ったプロンプトです。コピーして被写体を変えてください。画像内の文字は確認します。",
      },
      {
        question: "Berryon は GPT Image 2 の API を販売しますか？",
        answer:
          "販売しません。OpenAI が GPT Image 2 の API を公開しています。Berryon は API アクセスを販売しません。このページかキャンバスで生成します。",
      },
      {
        question: "GPT Image 2 は最終タイポグラフィを作れますか？",
        answer: "使える文字は生成できますが、納品前に校正し、重要な文字組みは作り直してください。",
      },
    ],
    seo: {
      title: "GPT Image 2：キャンペーン静止画を生成 | Berryon",
      description: `Berryon で GPT Image 2 の写実的なキャンペーン静止画を生成。medium の 1 枚は ${PRICES.gptImage2Medium} です。`,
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
      "スタジオ開業のマインドマップ、4言語のハーバーデザイン週ポスター、工房の肖像、赤い印から直した机。4点とも Seedream 5.0 Lite の生成です。",
    bestFor: ["密度の高いレイアウト", "多言語ポスター", "写真のような肖像", "スケッチ誘導の編集"],
    practicalNotes: [
      {
        title: "言葉はプロンプトに書く",
        body: "Berryon の Seedream 5.0 Lite は最新情報を調べません。ラベルを入れ、結果を校正します。",
      },
      {
        title: "行ごとに文字種を指定する",
        body: "韓国語の行はハングルのみ。指定するまで漢字が混ざりました。",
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
        note: "公式モデルページ。レイアウト、多言語テキスト、写真、注釈編集。",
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
        answer: `2K と 3K、1回につき最大4枚。比率は 1:1、3:2、2:3、3:4、4:3、9:16、16:9、21:9。サインインが必要で、1 枚 ${PRICES.seedream5Lite} です。リアルタイムのウェブ検索は使えません。`,
      },
      {
        question: "このページの画像は Berryon の生成ですか？",
        answer: "はい。製品と同じ Seedream 5.0 Lite の APIMart ルートで Berryon が生成しました。",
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
      description: `Berryon のキャンバスで Seedream 5.0 Lite：レイアウト、多言語テキスト、スケッチ編集。2K または 3K、最大4枚。静止画は Berryon の生成です。1 枚 ${PRICES.seedream5Lite} です。`,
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
        answer: `1K と 2K、1回につき1枚、参照画像は最大10枚。比率は 1:1、3:2、2:3、3:4、4:3、9:16、16:9、21:9。サインインが必要で、1 枚 1K は ${PRICES.seedream5Pro1K}、2K は ${PRICES.seedream5Pro2K} です。`,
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
      description: `Berryon のキャンバスで Seedream 5.0 Pro の画像生成と編集：図解、多言語ポスター、肖像、スケッチ編集。1K は 1 枚 ${PRICES.seedream5Pro1K}、2K は ${PRICES.seedream5Pro2K} です。`,
    },
  },
  "seedream-5-5": {
    title: "何度直しても、触っていない場所は動かさない",
    description:
      "Seedream 5.5 は編集を重ねても未編集の領域を保ち、小さな文字の精度と写実性を上げました。Berryon では 1K または 2K、参照画像は最大10枚、1回につき1枚です。",
    bestFor: [
      "同じ画像への多段編集",
      "ポスターや図解の密な小さい文字",
      "写実的な商品・人物の質感",
      "参照画像からのレタッチ",
    ],
    practicalNotes: [
      {
        title: "作業用の1枚を決めておく",
        body: "各パスは前回の結果を入力にします。数ラウンドごとに保存してください。未編集部分は旧世代より長く保ちますが、無劣化が永久に続くわけではありません。",
      },
      {
        title: "事実はプロンプトに書き、文字は校正する",
        body: "Seedream 5.5 は検索しません。ラベル、価格、数値をプロンプトに入れ、100% 表示で一つずつ確認します。",
      },
      {
        title: "行ごとに文字種を指定する",
        body: "密な中国語と英語はこのモデルの得意分野ですが、自動合格ではありません。他の文字種は行ごとに確認します。",
      },
    ],
    limits: [
      {
        title: "1回1枚、1K または 2K",
        body: "Berryon は1回につき1枚、1K または 2K、参照画像は最大10枚です。APIMart はこのモデルに 4K を用意していません。",
      },
      {
        title: "透過出力はまだありません",
        body: "Seedream 5.5 は RGBA をネイティブに出力できますが、Berryon のこの経路は通常の画像を返します。切り抜きが必要なら背景除去ツールを使ってください。",
      },
      {
        title: "レイヤーは別ツール",
        body: "生成結果は1枚の平面画像です。分けるときは Seedream 5.0 Pro のレイヤーツールを使います。",
      },
      {
        title: "調査はしません",
        body: "モデルはブラウズしません。図表や価格表のデータは自分で用意します。",
      },
    ],
    referenceLinks: [
      {
        source: "ByteDance Seed",
        title: "Seedream 5.5",
        href: "https://seed.bytedance.com/en/seedream5_5",
        note: "公式モデルページ。多段編集、RGBA 素材、テキスト描画。",
      },
      {
        source: "ByteDance Seed",
        title: "Seedream 5.5 の紹介",
        href: "https://seed.bytedance.com/en/blog/more-realistic-images-more-stable-editing-across-100-rounds-introducing-seedream-5-5",
        note: "2026-11-09 公開のリリースノート。",
      },
    ],
    faqs: [
      {
        question: "Berryon の Seedream 5.5 で何が指定できますか？",
        answer: `1K と 2K、1回につき1枚、参照画像は最大10枚。比率は 1:1、3:2、2:3、3:4、4:3、9:16、16:9、21:9。サインインが必要で、1 枚 1K は ${PRICES.seedream55Price1K}、2K は ${PRICES.seedream55Price2K} です。`,
      },
      {
        question: "100 ラウンドの編集は本当ですか？",
        answer:
          "その数字は ByteDance 自身が同じ画像を繰り返し編集して評価したものです。Berryon では各パスが独立した実行なので、前回の結果を自分で戻す必要があります。頼る前に毎回確認してください。",
      },
      {
        question: "透過画像は出ますか？",
        answer:
          "いいえ。モデルは RGBA を出力できますが、Berryon のこの経路は通常の画像を返します。切り抜きが必要なら別工程で背景を消してください。",
      },
      {
        question: "Seedream 5.5 は Pro ですか？",
        answer:
          "いいえ。ByteDance はまず 5.5 を公開し、このシリーズの Pro 版は後日としています。レイヤーツールは現在も Seedream 5.0 Pro です。",
      },
    ],
    proofs: [
      {
        id: "hero-desk",
        title: "光でまとめたデスク",
        caption:
          "木目、空気中のほこり、真鍮ランプのハイライトまで。2K の一発生成で、参照画像なし。",
      },
      {
        id: "edit-source",
        title: "元の静止画",
        caption:
          "本は7冊固定、陶器の花瓶、真鍮の時計、額装プリント。以降の各パスはこれらを動かせません。",
      },
      {
        id: "edit-round-1",
        title: "1回目 · スツールを追加",
        caption:
          "編み座面のウォールナットのスツールがラグに加わりました。本の順番も枝の形もそのまま。",
      },
      {
        id: "edit-round-2",
        title: "2回目 · 張地を変更",
        caption: "肘掛け椅子はオリーブのベルベットに。しわは保たれ、新しいスツールと本は元の位置。",
      },
      {
        id: "edit-round-3",
        title: "3回目 · 額装だけ差し替え",
        caption:
          "3パス後、壁のプリントは木炭デッサンに。位置もサイズも同じで、カメラ位置・椅子・スツール・影も残っています。",
      },
      {
        id: "text-poster",
        title: "小さい文字も読める",
        caption:
          "8pt 相当の本文3段、中国語のタイトルブロック、4つの日付、フッター1行。すべて指定どおりに綴られました。",
      },
      {
        id: "portrait-baker",
        title: "2つの光源下のリアルな肌",
        caption:
          "片側は窯の暖色、もう片側は青い厨房。毛穴、指の粉、小さなやけど跡まで 2K で残ります。",
      },
    ],
    seo: {
      title: "Seedream 5.5：多段編集の安定性と小さい文字の精度 | Berryon",
      description: `Berryon のキャンバスで Seedream 5.5 を利用：編集を重ねても未編集領域を保ち、密な小さい文字の精度を上げ、1K または 2K、参照画像は最大10枚。1K は 1 枚 ${PRICES.seedream55Price1K}、2K は ${PRICES.seedream55Price2K} です。`,
    },
  },
  "kling-image-4-0": {
    title: "商品ディテールを、ぶれずに",
    description:
      "Kling Image 4.0 は Kling の静止画モデルで、動画ラインとは別です。Berryon では 2K または 4K、参照画像は最大10枚、1回1〜4枚、21:9 を含む主要比率に対応します。",
    bestFor: [
      "商品・パッケージのディテール",
      "ポスターの密な小さい文字",
      "参照画像からの構図",
      "21:9 のワイド",
    ],
    practicalNotes: [
      {
        title: "形容詞より参照画像",
        body: "最大10枚の参照画像を渡せます。各画像の役割（主体・パッケージ・質感）をプロンプトで指定する方が安定します。",
      },
      {
        title: "比率を先に決める",
        body: "受け付けるのは比率か auto のみで、ピクセル指定はできません。21:9 にも対応しています。",
      },
      {
        title: "文字は良好だが校正は必要",
        body: "密な小さい文字は前世代より良くなりましたが、ラベルは 100% 表示で確認してください。",
      },
    ],
    limits: [
      {
        title: "ここでは 2K と 4K のみ",
        body: `APIMart は 8K も用意していますが、Berryon は 2K と 4K を公開。どちらも 1枚 ${PRICES.klingImage} です。`,
      },
      {
        title: "静止画のみ",
        body: "Kling の画像モデルです。Kling の動画は別入口で、料金も別です。",
      },
      {
        title: "組図モードは未対応",
        body: "APIMart には 2〜4 枚の関連画像セットがありますが、Berryon は通常の 1〜4 枚を送ります。",
      },
      {
        title: "長図は別モデル",
        body: "Berryon の Kling Image 4.0 Long Image ページで、EC 詳細ページや Web ページの長図を生成できます。",
        href: "/kling-image-4-0-long-image",
      },
    ],
    faqs: [
      {
        question: "Berryon の Kling Image 4.0 では何を設定できますか？",
        answer: `2K と 4K、1回1〜4枚、参照画像は最大10枚、比率は auto、16:9、9:16、1:1、4:3、3:4、3:2、2:3、21:9。サインインが必要で、1 枚 ${PRICES.klingImage} です。`,
      },
      {
        question: "Kling の動画と同じモデルですか？",
        answer: "いいえ。Kling Image 4.0 は静止画のみです。動画は別入口・別料金です。",
      },
      {
        question: "8K はなぜありませんか？",
        answer: `APIMart は 2K/4K/8K を用意していますが、Berryon は 2K と 4K を公開しています。どちらも 1枚 ${PRICES.klingImage} です。`,
      },
      {
        question: "関連する画像セットは返りますか？",
        answer:
          "APIMart には 2〜4 枚のセット生成がありますが、Berryon は通常リクエストで最大4枚、それぞれ独立した結果です。",
      },
    ],
    proofs: [
      {
        id: "hero-wide",
        title: "カメラを物撮りするように",
        caption:
          "ヘアラインのアルミ、マットなボディ、濃いウォールナット。2K の一発生成、参照画像なし。",
      },
      {
        id: "beauty-set",
        title: "1:1 のビューティー静物",
        caption: "すりガラスの瓶、クリームの皿、蘭を一枝。サイド光と自然な接影。",
      },
      {
        id: "dense-poster",
        title: "ポスターの文字を指定どおりに",
        caption: "タイトル、本文3行、4つの時間、フッター1行。2K で全て指定どおりに出力。",
      },
    ],
    seo: {
      title: "Kling Image 4.0：商品ディテール、密な文字、21:9 | Berryon",
      description: `Berryon のキャンバスで Kling Image 4.0 を利用：2K または 4K の静止画、参照画像は最大10枚、密な小さい文字と 21:9。1 枚 ${PRICES.klingImage} です。`,
    },
  },
  "seedance-2-0": {
    title: "バレーのラリーと陶芸スタジオ、15秒の Seedance 2.0 クリップ",
    description:
      "このページで試せます。インドアバレーのラリーと陶芸スタジオ、15秒・720p・16:9。2.0 または 2.0 Fast を起動。",
    bestFor: ["短いカメラワーク検証", "商品・編集向け動画", "15秒 720p のモーション研究"],
    faqs: [
      {
        question: "Seedance 2.0 の実例で何が分かりますか？",
        answer:
          "実際の15秒・720p・16:9出力で、カメラ動作、被写体の安定、テンポ、音声を確認できます。",
      },
      {
        question: "静止画にも使えますか？",
        answer: "いいえ。先に画像モデルで方向性を決め、そのあと Seedance で動きを試します。",
      },
    ],
    seo: {
      title: "Seedance 2.0：バレーと陶芸の15秒を試す | Berryon",
      description:
        "Berryon で Seedance 2.0 を試す。バレーのラリーと陶芸スタジオ、15秒・720p・16:9。2.0 または 2.0 Fast を起動。",
    },
  },
};
