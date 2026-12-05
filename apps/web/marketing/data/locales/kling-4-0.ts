import type { MarketingLocale } from "../../lib/i18n";
import { kling40Sources } from "../kling-4-0";

type ModelCopy = {
  name: string;
  role: string;
  points: readonly string[];
};

type Kling40Copy = {
  title: string;
  description: string;
  h1: string;
  eyebrow: string;
  facts: string;
  lede: string;
  canvasCta: string;
  plansCta: string;
  fightAlt: string;
  fightCaption: string;
  dragonAlt: string;
  dragonCaption: string;
  stillNote: string;
  guideLink: string;
  modelsTitle: string;
  modelsIntro: string;
  models: readonly ModelCopy[];
  sharedTitle: string;
  shared: readonly string[];
  availabilityTitle: string;
  availabilityBody: string;
  todayTitle: string;
  todayBody: string;
  proofNote: string;
  faqTitle: string;
  faqs: readonly (readonly [string, string])[];
  relatedTitle: string;
  related: readonly (readonly [string, string])[];
  sourcesTitle: string;
  sources: readonly string[];
};

const en: Kling40Copy = {
  title: "A 30-second cinematic clip — Kling 4.0 | Berryon",
  description:
    "Kling 4.0 is a 3–30 second multimodal video model. Flash is a 20-second 720p cut in limited access. Berryon does not generate with either yet.",
  h1: "A 30-second cinematic clip: Kling 4.0",
  eyebrow: "Kling AI · video",
  facts: "3–30s on the full model · stereo · Flash stays at 720p",
  lede: "Kling 4.0 is built for a longer shot: native clips from 3 to 30 seconds, up to 10 keyframes, and references for people, motion, and voice. The wider release is October 2026. Flash is in limited access. Berryon does not generate with either yet. The canvas still runs Kling 3.0 Pro.",
  canvasCta: "Open the canvas",
  plansCta: "See subscription plans",
  fightAlt:
    "Official Kling still of a woman in a black suit moving through a hotel lobby, published with the 4.0 guide",
  fightCaption:
    'Official still from Kling’s September 30, 2026 guide. The published prompt is: "A woman defeats five men one after another in a hotel lobby."',
  dragonAlt:
    "Official Kling still of a dragon on a cliff above a burning city, published with the 30-second generation section",
  dragonCaption:
    'Official still from the same guide, in the 30-second generation section. The published prompt is: "A giant dragon stands atop a cliff, roaring at the burning city below."',
  stillNote: "Published by Kling AI. This is not a Berryon generation.",
  guideLink: "Read the Kling 4.0 guide",
  modelsTitle: "Full Kling 4.0, and the Flash cut",
  modelsIntro:
    "Names and limits follow Kling’s feature page, the September 30 guide, and the 4.0 vs 3.0 comparison. Kling has not published an API model id for either one.",
  models: [
    {
      name: "Kling 4.0",
      role: "Longer scenes, keyframes, stereo",
      points: [
        "Native clips run from 3 to 30 seconds.",
        "Text, a still, or start and end frames can open the shot. Up to 10 keyframes can mark moments on the timeline.",
        "Listed output is 720p, 1080p, and 4K, in 21:9, 16:9, 1:1, 9:16, or Smart.",
        "The feature page and the 4.0 vs 3.0 table list 10-bit HDR at 1080p and 4K. The September 30 guide says that HDR support is coming soon.",
        "Audio is two-channel stereo. Kling 3.0’s audio is single-channel.",
        "A prompt can run to 8,000 tokens.",
        "The wider release is October 2026.",
      ],
    },
    {
      name: "Kling 4.0 Flash",
      role: "Faster everyday clips, limited access",
      points: [
        "Text-to-video, image-to-video, and Omni Reference.",
        "Up to 20 seconds in one pass, at up to 720p, 8-bit SDR.",
        "No first and last frames, and no multi-keyframes.",
        "Limited access from September 28, 2026. The introducing post reserves that access for Ultra Yearly subscribers.",
        "It does not replace the full model, which is still set for October 2026.",
      ],
    },
  ],
  sharedTitle: "What the full model adds around the shot",
  shared: [
    "One generation can combine up to 15 references: 10 images, 5 videos totaling 30 seconds, 7 subjects with up to 3 from video, and voice references. Those caps sit inside the total of 15.",
    "Speech adds Portuguese, German, French, and Hindi to Chinese, English, Japanese, Korean, and Spanish. Named accents include American, British, and Indian English, plus Cantonese and Sichuanese.",
    "On-screen text, logos, and emoji use that same language list, and the guide says more.",
    "Editing on the full model takes up to 5 video inputs, one of them primary, totaling 30 seconds.",
    "Creative Recreation follows a reference video’s pacing and camera, then brings in other characters or products.",
    "Extending a clip forward or backward, up to 2 minutes across passes, is marked coming soon.",
  ],
  availabilityTitle: "Not in Berryon yet",
  availabilityBody:
    "Berryon generates video with kling-v3-pro, on the Kling 3.0 page. No Kling 4.0 or Flash id is in that registry. Kling’s API index, read on October 9, 2026, lists 3.0, 3.0 Omni, 3.0 Turbo, O1, 2.6, and 2.5 Turbo. It does not list 4.0 or Flash. The canvas opens the video models Berryon already runs. Subscription plans add credits for those models.",
  todayTitle: "Clips the canvas can make today",
  todayBody:
    "These two clips were generated on Berryon with Kling 3.0 Pro. They show the motion you can render now. They are not Kling 4.0 output.",
  proofNote: "Kling 3.0 Pro · kling-v3-pro · generated on Berryon",
  faqTitle: "Kling 4.0 FAQ",
  faqs: [
    [
      "Can I generate Kling 4.0 in Berryon?",
      "No. Open the canvas for Kling 3.0 Pro, Veo, Seedance, or Happy Horse. Those are the video models Berryon already runs.",
    ],
    [
      "What is Kling 4.0 Flash?",
      "A faster subset: text, image, and Omni Reference, up to 20 seconds, up to 720p, 8-bit SDR. It does not take first and last frames or multiple keyframes. Access is limited, from September 28, 2026.",
    ],
    [
      "How long can a Kling 4.0 clip be?",
      "The full model generates 3–30 seconds in one pass. Extension to 2 minutes is listed as coming soon. Flash stops at 20 seconds.",
    ],
    [
      "Does Kling 4.0 already output 10-bit HDR?",
      "The feature page and the comparison table say 10-bit HDR at 1080p and 4K. The September 30 guide says that support is coming soon. This page does not treat HDR as already shipping on every surface.",
    ],
  ],
  relatedTitle: "Video models you can open in Berryon",
  related: [
    ["Kling 3.0", "/kling-3-0"],
    ["Veo 3.1", "/veo-3-1"],
    ["Seedance 1.5 Pro", "/seedance-1-5-pro"],
    ["Happy Horse", "/happy-horse"],
    ["AI video generator", "/ai-video-generator"],
  ],
  sourcesTitle: "Sources",
  sources: [
    "Kling 4.0 feature page",
    "Inside Kling 4.0 · September 30, 2026",
    "Kling 4.0 vs 3.0",
    "Introducing Kling 4.0",
    "Kling API index",
  ],
};

const zh: Kling40Copy = {
  title: "30 秒电影感短片：Kling 4.0 | Berryon",
  description:
    "Kling 4.0 可一次生成 3–30 秒的多模态视频。Flash 是限量开放的 20 秒、720p 版本。Berryon 目前还不能用它们生成。",
  h1: "一段 30 秒的电影感短片：Kling 4.0",
  eyebrow: "Kling AI · 视频",
  facts: "完整版 3–30 秒 · 立体声 · Flash 停在 720p",
  lede: "Kling 4.0 用来拍更长的镜头：原生 3–30 秒，最多 10 个关键帧，也可以用人物、动作和声音做参考。更广的发布在 2026 年 10 月。Flash 仍是限量开放。Berryon 还不能用这两个版本生成。画布上现在跑的是 Kling 3.0 Pro。",
  canvasCta: "打开画布",
  plansCta: "查看订阅方案",
  fightAlt: "Kling 4.0 指南中的官方静帧：一名穿黑西装的女性在酒店大堂中动作",
  fightCaption:
    "这是 Kling 2026 年 9 月 30 日指南里的官方静帧。页面上的提示词是：“A woman defeats five men one after another in a hotel lobby.”",
  dragonAlt: "Kling 30 秒生成章节中的官方静帧：巨龙立在悬崖上，俯视燃烧的城市",
  dragonCaption:
    "同一篇指南里，30 秒生成一节的官方静帧。页面上的提示词是：“A giant dragon stands atop a cliff, roaring at the burning city below.”",
  stillNote: "由 Kling AI 发布。这不是 Berryon 的生成结果。",
  guideLink: "阅读 Kling 4.0 指南",
  modelsTitle: "完整版 Kling 4.0，以及 Flash",
  modelsIntro:
    "名称和限制来自 Kling 的功能页、9 月 30 日指南，以及 4.0 与 3.0 的对比。Kling 还没有公布这两个版本的 API 模型 id。",
  models: [
    {
      name: "Kling 4.0",
      role: "更长的场景、关键帧、立体声",
      points: [
        "原生时长是 3–30 秒。",
        "可以用文字、静帧，或首尾帧开场。时间线上最多放 10 个关键帧。",
        "列出的输出是 720p、1080p 和 4K，画幅为 21:9、16:9、1:1、9:16 或 Smart。",
        "功能页和 4.0 对比 3.0 的表写了 1080p 与 4K 的 10-bit HDR。9 月 30 日的指南写的是 HDR 即将推出。",
        "声音是双声道立体声。Kling 3.0 的声音是单声道。",
        "提示词最长 8,000 tokens。",
        "更广的发布在 2026 年 10 月。",
      ],
    },
    {
      name: "Kling 4.0 Flash",
      role: "更快的日常短片，限量开放",
      points: [
        "支持文生视频、图生视频和 Omni Reference。",
        "一次最长 20 秒，最高 720p，8-bit SDR。",
        "不支持首尾帧，也不支持多个关键帧。",
        "2026 年 9 月 28 日起限量开放。介绍文章把这次开放写给 Ultra 年付订阅用户。",
        "它不代替完整版。完整版仍定在 2026 年 10 月。",
      ],
    },
  ],
  sharedTitle: "完整版在镜头之外还加了什么",
  shared: [
    "一次生成最多组合 15 个参考：10 张图、合计 30 秒的 5 段视频、最多 7 个主体（其中最多 3 个来自视频），以及声音参考。这些单项上限都算在 15 个之内。",
    "语音在中文、英文、日文、韩文、西班牙文之外，增加葡萄牙文、德文、法文和印地文。点名的口音包括美式、英式和印度英语，以及粤语和四川话。",
    "画面文字、标志和 emoji 使用同一组语言，指南还写了“以及更多”。",
    "完整版的编辑最多接受 5 段视频输入，其中一段是主视频，合计 30 秒。",
    "Creative Recreation 沿用参考视频的节奏和运镜，再换上别的人物或产品。",
    "向前或向后延长、多次累计最长 2 分钟，页面标明为即将推出。",
  ],
  availabilityTitle: "Berryon 尚未接入",
  availabilityBody:
    "Berryon 用 kling-v3-pro 生成视频，页面在 Kling 3.0。注册表里没有 Kling 4.0 或 Flash 的 id。2026 年 10 月 9 日读到的 Kling API 目录列出了 3.0、3.0 Omni、3.0 Turbo、O1、2.6 和 2.5 Turbo，没有 4.0 或 Flash。画布打开的是 Berryon 已经提供的视频模型。这些模型的积分通过订阅方案增加。",
  todayTitle: "画布今天就能做的片段",
  todayBody:
    "下面两段是在 Berryon 上用 Kling 3.0 Pro 生成的。它们说明现在能渲染出的运动。它们不是 Kling 4.0 的成片。",
  proofNote: "Kling 3.0 Pro · kling-v3-pro · 由 Berryon 生成",
  faqTitle: "Kling 4.0 常见问题",
  faqs: [
    [
      "可以在 Berryon 里生成 Kling 4.0 吗？",
      "不能。打开画布可以使用 Kling 3.0 Pro、Veo、Seedance 或 Happy Horse。这些是 Berryon 已经提供的视频模型。",
    ],
    [
      "Kling 4.0 Flash 是什么？",
      "它是更快的子集：文字、图片和 Omni Reference，最长 20 秒，最高 720p，8-bit SDR。不接受首尾帧，也不接受多个关键帧。2026 年 9 月 28 日起限量开放。",
    ],
    [
      "Kling 4.0 能做多长？",
      "完整版一次生成 3–30 秒。延长到 2 分钟被标为即将推出。Flash 停在 20 秒。",
    ],
    [
      "Kling 4.0 现在就输出 10-bit HDR 吗？",
      "功能页和对比表写的是 1080p 与 4K 的 10-bit HDR。9 月 30 日的指南写的是这项支持即将推出。本页不把它写成每个入口都已经上线。",
    ],
  ],
  relatedTitle: "可以在 Berryon 打开的视频模型",
  related: [
    ["Kling 3.0", "/kling-3-0"],
    ["Veo 3.1", "/veo-3-1"],
    ["Seedance 1.5 Pro", "/seedance-1-5-pro"],
    ["Happy Horse", "/happy-horse"],
    ["AI video generator", "/ai-video-generator"],
  ],
  sourcesTitle: "来源",
  sources: [
    "Kling 4.0 功能页",
    "Inside Kling 4.0 · 2026 年 9 月 30 日",
    "Kling 4.0 对比 3.0",
    "Kling 4.0 介绍",
    "Kling API 目录",
  ],
};

const ja: Kling40Copy = {
  title: "30秒の映像にする — Kling 4.0 | Berryon",
  description:
    "Kling 4.0 は 3–30 秒のマルチモーダル動画です。Flash は 20 秒・720p の限定公開です。Berryon ではまだどちらも生成できません。",
  h1: "30秒まで続く映像：Kling 4.0",
  eyebrow: "Kling AI · 動画",
  facts: "フルモデルは 3–30 秒 · ステレオ · Flash は 720p",
  lede: "Kling 4.0 は長いショット向けです。ネイティブで 3–30 秒、キーフレームは最大 10、人物・動き・声を参照できます。広い公開は 2026 年 10 月です。Flash は限定公開です。Berryon はまだどちらも生成しません。キャンバスで動くのは Kling 3.0 Pro です。",
  canvasCta: "キャンバスを開く",
  plansCta: "サブスクリプションを見る",
  fightAlt: "Kling 4.0 ガイドの公式スチル。黒いスーツの女性がホテルのロビーで動いている",
  fightCaption:
    "Kling の 2026 年 9 月 30 日ガイドにある公式スチルです。掲載プロンプトは次のとおりです。“A woman defeats five men one after another in a hotel lobby.”",
  dragonAlt: "30 秒生成の節にある公式スチル。崖の上のドラゴンが燃える街を見下ろしている",
  dragonCaption:
    "同じガイドの 30 秒生成の節にある公式スチルです。掲載プロンプトは次のとおりです。“A giant dragon stands atop a cliff, roaring at the burning city below.”",
  stillNote: "Kling AI が公開しています。Berryon の生成結果ではありません。",
  guideLink: "Kling 4.0 ガイドを読む",
  modelsTitle: "フルの Kling 4.0 と Flash",
  modelsIntro:
    "名称と制限は、機能ページ、9 月 30 日のガイド、4.0 と 3.0 の比較に従います。Kling はどちらにも API のモデル id を公開していません。",
  models: [
    {
      name: "Kling 4.0",
      role: "長いシーン、キーフレーム、ステレオ",
      points: [
        "ネイティブの長さは 3–30 秒です。",
        "テキスト、静止画、または最初と最後のフレームから始められます。タイムラインには最大 10 個のキーフレームを置けます。",
        "記載されている出力は 720p、1080p、4K。画面比は 21:9、16:9、1:1、9:16、または Smart です。",
        "機能ページと比較表は、1080p と 4K の 10-bit HDR を挙げています。9 月 30 日のガイドは、HDR は近日対応と書いています。",
        "音声は 2 チャンネルのステレオです。Kling 3.0 の音声はモノラルです。",
        "プロンプトは最大 8,000 トークンです。",
        "広い公開は 2026 年 10 月です。",
      ],
    },
    {
      name: "Kling 4.0 Flash",
      role: "速い日常の映像。限定公開",
      points: [
        "テキスト、画像、Omni Reference に対応します。",
        "1 回あたり最大 20 秒。最大 720p、8-bit SDR です。",
        "最初と最後のフレームも、複数キーフレームもありません。",
        "2026 年 9 月 28 日から限定公開です。紹介記事は、その公開を Ultra 年額の購読者向けとしています。",
        "フルモデルの代わりではありません。フルモデルは 2026 年 10 月のままです。",
      ],
    },
  ],
  sharedTitle: "フルモデルがショットの周りに足すもの",
  shared: [
    "1 回の生成で参照は最大 15。内訳は画像 10、合計 30 秒の動画 5、主体 7（うち動画由来は最大 3）、そして声の参照です。個別の上限は 15 の内側です。",
    "音声は中国語、英語、日本語、韓国語、スペイン語に、ポルトガル語、ドイツ語、フランス語、ヒンディー語を足します。挙げられている訛りには、アメリカ、イギリス、インドの英語、広東語、四川語があります。",
    "画面内の文字、ロゴ、絵文字も同じ言語リストで、ガイドは「さらに」と書いています。",
    "フルモデルの編集は動画入力が最大 5 本。そのうち 1 本が主映像で、合計 30 秒です。",
    "Creative Recreation は参照動画のテンポとカメラをたどり、別の人物や製品を入れます。",
    "前または後ろへの延長は、複数回で合計 2 分までが近日対応と書かれています。",
  ],
  availabilityTitle: "Berryon にはまだありません",
  availabilityBody:
    "Berryon の動画生成は kling-v3-pro で、Kling 3.0 のページにあります。登録簿に Kling 4.0 も Flash もありません。2026 年 10 月 9 日に読んだ Kling の API 目次は、3.0、3.0 Omni、3.0 Turbo、O1、2.6、2.5 Turbo を載せ、4.0 と Flash は載せていません。キャンバスは、Berryon がすでに提供している動画モデルを開きます。それらのクレジットはサブスクリプションで追加します。",
  todayTitle: "キャンバスが今日作れる映像",
  todayBody:
    "この 2 本は Berryon で Kling 3.0 Pro により生成しました。今レンダリングできる動きを示すためのものです。Kling 4.0 の出力ではありません。",
  proofNote: "Kling 3.0 Pro · kling-v3-pro · Berryon で生成",
  faqTitle: "Kling 4.0 の質問",
  faqs: [
    [
      "Berryon で Kling 4.0 を生成できますか？",
      "できません。キャンバスでは Kling 3.0 Pro、Veo、Seedance、Happy Horse を使えます。これらが Berryon にある動画モデルです。",
    ],
    [
      "Kling 4.0 Flash とは何ですか？",
      "速い一部機能です。テキスト、画像、Omni Reference。最大 20 秒、最大 720p、8-bit SDR。最初と最後のフレームも複数キーフレームもありません。2026 年 9 月 28 日からの限定公開です。",
    ],
    [
      "Kling 4.0 はどれくらいの長さですか？",
      "フルモデルは 1 回で 3–30 秒です。2 分までの延長は近日対応と書かれています。Flash は 20 秒までです。",
    ],
    [
      "Kling 4.0 はすでに 10-bit HDR を出しますか？",
      "機能ページと比較表は、1080p と 4K の 10-bit HDR と書いています。9 月 30 日のガイドは、その対応は近日と書いています。このページは、HDR がすべての入口で公開済みだとは扱いません。",
    ],
  ],
  relatedTitle: "Berryon で開ける動画モデル",
  related: [
    ["Kling 3.0", "/kling-3-0"],
    ["Veo 3.1", "/veo-3-1"],
    ["Seedance 1.5 Pro", "/seedance-1-5-pro"],
    ["Happy Horse", "/happy-horse"],
    ["AI video generator", "/ai-video-generator"],
  ],
  sourcesTitle: "出典",
  sources: [
    "Kling 4.0 の機能ページ",
    "Inside Kling 4.0 · 2026 年 9 月 30 日",
    "Kling 4.0 と 3.0",
    "Kling 4.0 の紹介",
    "Kling API 目次",
  ],
};

const ko: Kling40Copy = {
  title: "30초 시네마틱 클립 — Kling 4.0 | Berryon",
  description:
    "Kling 4.0은 3–30초 멀티모달 영상입니다. Flash는 20초·720p의 제한 공개입니다. Berryon에서는 아직 둘 다 생성할 수 없습니다.",
  h1: "30초까지 이어지는 영상: Kling 4.0",
  eyebrow: "Kling AI · 비디오",
  facts: "전체 모델 3–30초 · 스테레오 · Flash는 720p",
  lede: "Kling 4.0은 더 긴 샷을 위한 모델입니다. 네이티브로 3–30초, 키프레임은 최대 10개, 인물·동작·목소리를 참고할 수 있습니다. 더 넓은 출시는 2026년 10월입니다. Flash는 제한 공개입니다. Berryon은 아직 둘 다 생성하지 않습니다. 캔버스에서 도는 모델은 Kling 3.0 Pro입니다.",
  canvasCta: "캔버스 열기",
  plansCta: "구독 플랜 보기",
  fightAlt: "Kling 4.0 가이드의 공식 스틸. 검은 수트의 여성이 호텔 로비에서 움직인다",
  fightCaption:
    "Kling의 2026년 9월 30일 가이드에 있는 공식 스틸입니다. 적힌 프롬프트는 다음과 같습니다. “A woman defeats five men one after another in a hotel lobby.”",
  dragonAlt: "30초 생성 절의 공식 스틸. 절벽 위의 드래곤이 불타는 도시를 내려다본다",
  dragonCaption:
    "같은 가이드의 30초 생성 절에 있는 공식 스틸입니다. 적힌 프롬프트는 다음과 같습니다. “A giant dragon stands atop a cliff, roaring at the burning city below.”",
  stillNote: "Kling AI가 공개한 이미지입니다. Berryon 생성 결과가 아닙니다.",
  guideLink: "Kling 4.0 가이드 읽기",
  modelsTitle: "전체 Kling 4.0과 Flash",
  modelsIntro:
    "이름과 한계는 기능 페이지, 9월 30일 가이드, 4.0과 3.0 비교를 따릅니다. Kling은 둘 다 API 모델 id를 공개하지 않았습니다.",
  models: [
    {
      name: "Kling 4.0",
      role: "더 긴 장면, 키프레임, 스테레오",
      points: [
        "네이티브 길이는 3–30초입니다.",
        "텍스트, 스틸, 또는 첫·마지막 프레임으로 시작할 수 있습니다. 타임라인에 키프레임을 최대 10개 둘 수 있습니다.",
        "적힌 출력은 720p, 1080p, 4K입니다. 화면 비율은 21:9, 16:9, 1:1, 9:16 또는 Smart입니다.",
        "기능 페이지와 비교표는 1080p와 4K의 10-bit HDR을 적습니다. 9월 30일 가이드는 HDR 지원이 곧 온다고 적습니다.",
        "오디오는 2채널 스테레오입니다. Kling 3.0의 오디오는 모노입니다.",
        "프롬프트는 최대 8,000토큰입니다.",
        "더 넓은 출시는 2026년 10월입니다.",
      ],
    },
    {
      name: "Kling 4.0 Flash",
      role: "더 빠른 일상 영상, 제한 공개",
      points: [
        "텍스트, 이미지, Omni Reference를 지원합니다.",
        "한 번에 최대 20초, 최대 720p, 8-bit SDR입니다.",
        "첫·마지막 프레임도, 여러 키프레임도 없습니다.",
        "2026년 9월 28일부터 제한 공개입니다. 소개 글은 그 공개를 Ultra 연간 구독자에게 둡니다.",
        "전체 모델을 대신하지 않습니다. 전체 모델은 여전히 2026년 10월입니다.",
      ],
    },
  ],
  sharedTitle: "전체 모델이 샷 주변에 더하는 것",
  shared: [
    "한 번의 생성에 참고는 최대 15개입니다. 이미지 10장, 합계 30초인 영상 5개, 피사체 7개(영상에서 온 것은 최대 3개), 그리고 목소리 참고입니다. 개별 한도는 15개 안에 있습니다.",
    "음성은 중국어, 영어, 일본어, 한국어, 스페인어에 포르투갈어, 독일어, 프랑스어, 힌디어를 더합니다. 적힌 억양에는 미국·영국·인도 영어, 광둥어, 쓰촨어가 있습니다.",
    "화면 글자, 로고, 이모지도 같은 언어 목록을 쓰며, 가이드는 그 이상을 적습니다.",
    "전체 모델의 편집은 영상 입력 최대 5개입니다. 그중 하나가 주 영상이고, 합계 30초입니다.",
    "Creative Recreation은 참고 영상의 리듬과 카메라를 따르고, 다른 인물이나 제품을 넣습니다.",
    "앞이나 뒤로 연장해 여러 번에 걸쳐 최대 2분까지는 곧 지원으로 적혀 있습니다.",
  ],
  availabilityTitle: "Berryon에는 아직 없습니다",
  availabilityBody:
    "Berryon의 영상 생성은 kling-v3-pro이며 Kling 3.0 페이지에 있습니다. 레지스트리에 Kling 4.0이나 Flash id는 없습니다. 2026년 10월 9일에 읽은 Kling API 목록은 3.0, 3.0 Omni, 3.0 Turbo, O1, 2.6, 2.5 Turbo를 올리고 4.0과 Flash는 올리지 않습니다. 캔버스는 Berryon이 이미 제공하는 비디오 모델을 엽니다. 그 모델의 크레딧은 구독 플랜으로 추가합니다.",
  todayTitle: "캔버스가 오늘 만들 수 있는 클립",
  todayBody:
    "이 두 클립은 Berryon에서 Kling 3.0 Pro로 생성했습니다. 지금 렌더할 수 있는 움직임을 보여 줍니다. Kling 4.0 출력이 아닙니다.",
  proofNote: "Kling 3.0 Pro · kling-v3-pro · Berryon에서 생성",
  faqTitle: "Kling 4.0 질문",
  faqs: [
    [
      "Berryon에서 Kling 4.0을 생성할 수 있나요?",
      "아니요. 캔버스에서 Kling 3.0 Pro, Veo, Seedance, Happy Horse를 사용할 수 있습니다. 이것이 Berryon에 있는 비디오 모델입니다.",
    ],
    [
      "Kling 4.0 Flash는 무엇인가요?",
      "더 빠른 일부 기능입니다. 텍스트, 이미지, Omni Reference. 최대 20초, 최대 720p, 8-bit SDR. 첫·마지막 프레임과 여러 키프레임은 없습니다. 2026년 9월 28일부터 제한 공개입니다.",
    ],
    [
      "Kling 4.0은 얼마나 긴가요?",
      "전체 모델은 한 번에 3–30초입니다. 2분까지 연장은 곧 지원으로 적혀 있습니다. Flash는 20초까지입니다.",
    ],
    [
      "Kling 4.0은 이미 10-bit HDR을 내보내나요?",
      "기능 페이지와 비교표는 1080p와 4K의 10-bit HDR이라고 적습니다. 9월 30일 가이드는 그 지원이 곧이라고 적습니다. 이 페이지는 HDR이 모든 입구에서 이미 출시된 것으로 다루지 않습니다.",
    ],
  ],
  relatedTitle: "Berryon에서 열 수 있는 비디오 모델",
  related: [
    ["Kling 3.0", "/kling-3-0"],
    ["Veo 3.1", "/veo-3-1"],
    ["Seedance 1.5 Pro", "/seedance-1-5-pro"],
    ["Happy Horse", "/happy-horse"],
    ["AI video generator", "/ai-video-generator"],
  ],
  sourcesTitle: "출처",
  sources: [
    "Kling 4.0 기능 페이지",
    "Inside Kling 4.0 · 2026년 9월 30일",
    "Kling 4.0과 3.0",
    "Kling 4.0 소개",
    "Kling API 목록",
  ],
};

const copy = { en, "zh-CN": zh, ja, ko } as const satisfies Record<MarketingLocale, Kling40Copy>;

export function getKling40Copy(locale: MarketingLocale) {
  const page = copy[locale];
  if (page.sources.length !== kling40Sources.length) {
    throw new Error(`Kling 4.0 source labels out of sync for ${locale}`);
  }
  return page;
}
