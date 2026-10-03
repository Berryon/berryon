import { jaHomeHero } from "./home-hero";

export const jaPageCopy = {
  home: {
    seo: {
      title: "Berryon — AIキャンバスとデザインエージェント",
      description:
        "AIキャンバスでデザインエージェントと一緒に、ブランドやEC向けの画像を制作。商品リファレンスから生成し、結果を比較しながら対話で調整できます。",
    },
    hero: jaHomeHero,
    faqTitle: "始める前に。",
    faqs: [
      {
        question: "Berryon は何に使えますか？",
        answer:
          "Berryon は、AIキャンバスとデザインエージェントを組み合わせた、ブランドやEC向けの制作スペースです。商品リファレンスから画像を生成し、同じキャンバスで比較しながら調整できます。",
      },
      {
        question: "最初にどの Berryon ページを使うべきですか？",
        answer:
          "構造化された画像は GPT Image 2、速い画像検討は Nano Banana 2、モーションテストは Seedance 2.0、再利用できるブリーフはプロンプトライブラリから始めます。",
      },
      {
        question: "ブラウザ内だけで使える画像ツールはありますか？",
        answer:
          "あります。バッチ切り抜き、リサイズ、圧縮、形式変換、メタデータ削除、画像分割をアップロードなしで処理できます。",
      },
    ],
  },
  pricing: {
    seo: {
      title: "Berryon 料金 | サブスクリプションと AI クリエイティブクレジット",
      description:
        "画像、動画、クリエイティブキャンバス向けの Berryon Starter、Pro サブスクリプションと従量制クレジットを比較できます。",
    },
    jsonLdName: "Berryon プランとクレジット",
    jsonLdDescription:
      "AI 画像、動画、クリエイティブキャンバス向けの Berryon サブスクリプションと従量制クレジット。",
    eyebrow: "プランとクレジット",
    title: "料金",
    body: "継続的な制作には月額プランを、追加容量が必要なときには期限なしのクレジットを選べます。決済は Berryon アプリ内で安全に行われます。",
    subscriptionTitle: "サブスクリプション",
    subscriptionDescription:
      "Starter は低い負担で開始でき、Pro は月間クレジット、ストレージ、同時実行数を3段階で拡張できます。",
    subscriptionCta: "アプリでプランを選ぶ",
    monthlyCredits: "月間クレジット",
    monthlyBilling: "月払い",
    annualBilling: "年払い",
    perMonth: "/月",
    enterpriseName: "Enterprise",
    enterpriseDescription: "制作チーム向けのカスタムクレジット、導入支援、サポート。",
    enterpriseCta: "お問い合わせ",
    creditTitle: "従量制クレジット",
    creditDescription:
      "一時的な追加容量に使える期限なしのクレジットです。サブスクリプション特典は変更されません。",
    buyCta: "アプリでクレジットを購入",
    openCanvas: "キャンバスを開く",
    popular: "人気",
    earlyBird: "ベータ早期割引 · 20% オフ",
    credits: "クレジット",
    bonus: "ボーナス",
    baseline: "基準",
    expiry: "有効期限",
    neverExpires: "期限なし",
    packages: {
      starter: { name: "Starter Pack", description: "まず試すための低摩擦な初回購入" },
      professional: { name: "Standard Pack", description: "継続利用に向いたバランスのよいパック" },
      enterprise: { name: "Power Pack", description: "高頻度ユーザー向けの大容量パック" },
    },
    howEyebrow: "一つの料金データ",
    howTitle: "ここで比較し、アプリで決済。",
    notes: [
      "価格とクレジット数はアプリと同じ共有設定から表示されます。",
      "サブスクリプションとクレジットの決済はプロダクトアプリ内だけで行います。",
      "生成前にアプリがモデル単位のコストを表示します。",
    ],
  },
  changelog: {
    seo: {
      title: "Berryon 更新情報 | プロダクト更新とモデルリリース",
      description:
        "Berryon の AI クリエイティブキャンバス更新、モデルリリース、画像ツール、動画機能、改善情報を確認できます。",
    },
    jsonLdName: "Berryon 更新情報",
    jsonLdDescription:
      "Berryon の AI クリエイティブキャンバスに関するプロダクト更新とモデルリリース。",
    eyebrow: "プロダクト更新",
    title: "新着情報",
    body: "Berryon の AI クリエイティブキャンバスに関するプロダクト更新、モデルリリース、ユーティリティ、製品変更です。",
    cta: "キャンバスを開く",
    empty: "更新はまだありません。しばらくしてからご確認ください。",
    permalinkLabel: "{version} の更新リンクをコピー",
    permalinkCopied: "リンクをコピーしました",
  },
  imageTools: {
    seo: {
      title: "無料画像ツール：長画像スライサーと形式変換 | Berryon",
      description:
        "Berryon のクリエイティブキャンバスへ移る前に、ブラウザ内で長画像を分割し、カットラインを追加し、PNG、JPG、WebP を変換できます。",
    },
    eyebrow: "無料画像ツール",
    title: "長画像スライサーと形式変換",
    body: "画像をブラウザ内でローカル処理します。長いスクリーンショットをきれいなパーツに分割し、手動カットラインを追加し、PNG、JPG、WebP を変換できます。",
    asideEyebrow: "ローカル優先",
    rows: [
      ["ファイル", "ブラウザ内に保持"],
      ["出力", "PNG、JPG、WebP"],
      ["次のステップ", "キャンバスを開く"],
    ],
  },
  prompts: {
    index: {
      seoTitle: "商品写真・ポスター・分解図のプロンプト | Berryon",
      seoDescription:
        "フィールドウォッチの商品写真、チェリーレッドのスニーカー、アナログ机、分解ダイバーズウォッチ、霧の高架ポスター。キャンバスのモーションテストは Seedance 2.0。",
      eyebrow: "プロンプトライブラリ",
      title: "商品写真、ポスター、分解図、モーションテスト。",
      body: "静画を開くと対応するプロンプトを使えます。キャンバスのモーションテストは Seedance 2.0 です。",
      proofCaption: "静画を開く",
      proof: {
        watch: "フィールドウォッチ",
        sneakers: "レーシングスニーカー",
        desk: "アナログ机",
        exploded: "分解ダイバーズウォッチ",
        poster: "霧の高架ポスター",
      },
      relatedLabel: "関連ツール",
      relatedGptImage2: "GPT Image 2",
      relatedSeedance20: "Seedance 2.0 モーション",
      relatedSeedance25: "Seedance 2.5",
      browseCta: "すべてのプロンプトを見る",
      categories: "カテゴリー",
      all: "すべて",
      showingAll: "すべて表示",
      showing: "表示中",
      prompts: "件のプロンプト",
    },
  },
} as const;
