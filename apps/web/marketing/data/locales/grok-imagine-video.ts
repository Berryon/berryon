import type { MarketingLocale } from "../../lib/i18n";
import type { grokImagineVideoModelIds } from "../grok-imagine-video";

type ModelCopy = {
  id: (typeof grokImagineVideoModelIds)[number];
  name: string;
  role: string;
  points: readonly string[];
};

type GrokImagineVideoCopy = {
  title: string;
  description: string;
  h1: string;
  eyebrow: string;
  facts: string;
  lede: string;
  canvasCta: string;
  plansCta: string;
  posterAlt: string;
  posterCaption: string;
  posterNote: string;
  watchSource: string;
  modelsTitle: string;
  modelsIntro: string;
  models: readonly ModelCopy[];
  sharedTitle: string;
  shared: readonly string[];
  pricesNote: string;
  availabilityTitle: string;
  availabilityBody: string;
  workflowTitle: string;
  workflow: readonly (readonly [string, string])[];
  faqTitle: string;
  faqs: readonly (readonly [string, string])[];
  relatedTitle: string;
  related: readonly (readonly [string, string])[];
  sourcesTitle: string;
  sources: readonly (readonly [string, string])[];
};

const en: GrokImagineVideoCopy = {
  title: "Prompt to a short clip — Grok Imagine Video | Berryon",
  description:
    "Grok Imagine Video is 1.5, 1.5 Lite, and an editing model: 1–15s clips with audio, up to 1080p. Berryon does not generate with it yet.",
  h1: "A short clip with sound: Grok Imagine Video",
  eyebrow: "xAI · Imagine video",
  facts: "1–15s · up to 1080p · audio on every current model",
  lede: "Describe a shot, start from a still, or pass references. xAI’s Grok Imagine Video family returns a short clip with audio. Berryon does not run these models yet. Open the canvas for the video models already available here.",
  canvasCta: "Open the canvas",
  plansCta: "See subscription plans",
  posterAlt:
    "Official still from the Grok Imagine Video 1.5 announcement, a cinematic frame from the Odyssey trailer",
  posterCaption:
    "Official still from xAI’s Grok Imagine Video 1.5 announcement. David Thompson made the Odyssey trailer with Grok Imagine 1.5.",
  posterNote: "Published by xAI. This is not a Berryon generation.",
  watchSource: "Watch the announcement",
  modelsTitle: "Three API models in one family",
  modelsIntro:
    "Names and limits follow xAI’s current video overview. The family name people search for is Grok Imagine Video.",
  models: [
    {
      id: "grok-imagine-video-1.5",
      name: "Grok Imagine Video 1.5",
      role: "References, voices, pinned frames, native 1080p",
      points: [
        "Text-to-video and image-to-video at native 1080p.",
        "Up to 14 reference images, on clips up to 15 seconds at 720p.",
        "Up to 3 preset voices, with lip-synced speech.",
        "Pin the first frame, the last frame, and up to 4 keyframes.",
        "480p, 720p, or 1080p. xAI lists $0.08, $0.14, and $0.25 per second.",
        "Does not edit or extend an existing video.",
      ],
    },
    {
      id: "grok-imagine-video-1.5-lite",
      name: "Grok Imagine Video 1.5 Lite",
      role: "Lowest price for text and image to video",
      points: [
        "Text-to-video and image-to-video. 1080p is upscaled from 720p.",
        "Lip-synced speech. Duration is 1–15 seconds.",
        "No reference images, voices, pinned frames, editing, or extension.",
        "xAI recommends it for simple videos.",
        "xAI lists $0.02, $0.03, and $0.14 per second at 480p, 720p, and 1080p.",
      ],
    },
    {
      id: "grok-imagine-video",
      name: "Grok Imagine Video",
      role: "Editing, extension, and generation up to 720p",
      points: [
        "Text-to-video and image-to-video up to 720p, with generated audio.",
        "Up to 7 reference images, on clips up to 10 seconds at 720p.",
        "Edits a source clip up to 8.7 seconds.",
        "Extends a clip by 2–10 seconds.",
        "No voice references and no pinned frames.",
        "xAI lists $0.05 per second at 480p and $0.07 at 720p.",
      ],
    },
  ],
  sharedTitle: "What the three models share",
  shared: [
    "Duration is 1–15 seconds.",
    "Aspect ratios include 1:1, 16:9, 9:16, 4:3, 3:4, 3:2, 2:3, 21:9, and 5:2.",
    "Image-to-video keeps the still’s aspect ratio. aspect_ratio is ignored.",
    "On 1.5 and 1.5 Lite, text-to-video draws a first frame, then animates it. That frame is not returned.",
  ],
  pricesNote: "Prices above are xAI’s per-second API list prices, not Berryon credits.",
  availabilityTitle: "Not in Berryon yet",
  availabilityBody:
    "Berryon does not generate with grok-imagine-video, grok-imagine-video-1.5, or grok-imagine-video-1.5-lite. The canvas opens a project on the video models Berryon already offers. Subscription plans are the way to add credits for those models.",
  workflowTitle: "How the official models take a brief",
  workflow: [
    [
      "Text to video",
      "Describe the shot, camera, light, and sound. 1.5 renders native 1080p. Lite reaches 1080p by upscaling 720p. The original model stops at 720p.",
    ],
    [
      "Image to video",
      "The still becomes the first frame. The prompt says what happens next, and the clip keeps the still’s shape.",
    ],
    [
      "References, voices, and edits",
      "1.5 takes up to 14 reference images, up to 3 preset voices, and pinned frames. The original model edits or extends a clip. Lite does neither. Voice files of your own are limited to trusted partners.",
    ],
  ],
  faqTitle: "Grok Imagine Video FAQ",
  faqs: [
    [
      "Can I generate Grok Imagine Video in Berryon?",
      "No. Those model ids are not in Berryon’s generator. Open the canvas to use Veo, Kling, Seedance, or Happy Horse.",
    ],
    [
      "Does Grok Imagine Video include sound?",
      "1.5 and 1.5 Lite generate native audio with lip-synced speech. The original model generates audio; the overview does not call that audio lip-synced speech.",
    ],
    [
      "What is Video 1.5 Fast?",
      "On June 16, 2026, xAI announced Video 1.5 Fast on grok.com/imagine and the mobile apps, and said a 6-second 720p clip takes about 25 seconds. The API overview names grok-imagine-video-1.5-lite separately. This page does not treat Fast and Lite as the same product.",
    ],
    [
      "Which resolution should I expect?",
      "1.5 renders text-to-video and image-to-video at native 1080p. Reference-to-video on 1.5 stays at 720p. Lite’s 1080p is upscaled from 720p. The original model outputs 480p or 720p.",
    ],
  ],
  relatedTitle: "Video models you can open in Berryon",
  related: [
    ["Veo 3.1", "/veo-3-1"],
    ["Kling 3.0", "/kling-3-0"],
    ["Seedance 1.5 Pro", "/seedance-1-5-pro"],
    ["Happy Horse", "/happy-horse"],
  ],
  sourcesTitle: "Sources",
  sources: [
    ["Video overview", "https://docs.x.ai/developers/model-capabilities/video/overview"],
    ["Video generation", "https://docs.x.ai/developers/model-capabilities/video/generation"],
    ["Grok Imagine Video 1.5 announcement", "https://x.ai/news/grok-imagine-video-1-5"],
    ["1.5 Lite model page", "https://docs.x.ai/developers/models/grok-imagine-video-1.5-lite"],
  ],
};

const zh: GrokImagineVideoCopy = {
  title: "提示词变成短片：Grok Imagine Video | Berryon",
  description:
    "Grok Imagine Video 包含 1.5、1.5 Lite 和用于剪辑延长的原版：1–15 秒、带声音、最高 1080p。Berryon 目前还不能用它生成。",
  h1: "一段有声短片：Grok Imagine Video",
  eyebrow: "xAI · Imagine 视频",
  facts: "1–15 秒 · 最高 1080p · 当前三个模型都带声音",
  lede: "写镜头、给一张静帧，或传入参考图。xAI 的 Grok Imagine Video 会返回一段带声音的短片。Berryon 还没有接入这些模型。打开画布，可以使用这里已经提供的视频模型。",
  canvasCta: "打开画布",
  plansCta: "查看订阅方案",
  posterAlt: "Grok Imagine Video 1.5 发布页上的官方静帧，取自 Odyssey 预告",
  posterCaption:
    "这是 xAI《Grok Imagine Video 1.5》发布说明中的官方静帧。David Thompson 用 Grok Imagine 1.5 制作了 Odyssey 预告。",
  posterNote: "由 xAI 发布。这不是 Berryon 的生成结果。",
  watchSource: "观看发布说明",
  modelsTitle: "一个系列里的三个 API 模型",
  modelsIntro: "名称和限制以 xAI 当前的视频概览为准。人们搜索的系列名称是 Grok Imagine Video。",
  models: [
    {
      id: "grok-imagine-video-1.5",
      name: "Grok Imagine Video 1.5",
      role: "参考图、声音、锁定帧，原生 1080p",
      points: [
        "文生视频和图生视频为原生 1080p。",
        "最多 14 张参考图，参考视频最长 15 秒、720p。",
        "最多 3 个预设声音，口型与语音同步。",
        "可锁定首帧、尾帧，以及最多 4 个中间关键帧。",
        "480p、720p 或 1080p。xAI 标价为每秒 $0.08、$0.14、$0.25。",
        "不能剪辑或延长已有视频。",
      ],
    },
    {
      id: "grok-imagine-video-1.5-lite",
      name: "Grok Imagine Video 1.5 Lite",
      role: "文生视频和图生视频里单价最低",
      points: [
        "支持文生视频和图生视频。1080p 由 720p 放大而来。",
        "口型与语音同步。时长 1–15 秒。",
        "不支持参考图、声音参考、锁定帧、剪辑或延长。",
        "xAI 建议用它做简单视频。",
        "xAI 标价为 480p / 720p / 1080p 每秒 $0.02、$0.03、$0.14。",
      ],
    },
    {
      id: "grok-imagine-video",
      name: "Grok Imagine Video",
      role: "剪辑、延长，以及最高 720p 的生成",
      points: [
        "文生视频和图生视频最高 720p，并生成音频。",
        "最多 7 张参考图，参考视频最长 10 秒、720p。",
        "可剪辑最长 8.7 秒的源视频。",
        "可把成片延长 2–10 秒。",
        "没有声音参考，也不能锁定首尾帧。",
        "xAI 标价为 480p 每秒 $0.05、720p 每秒 $0.07。",
      ],
    },
  ],
  sharedTitle: "三个模型共同的输出范围",
  shared: [
    "时长都是 1–15 秒。",
    "画幅包括 1:1、16:9、9:16、4:3、3:4、3:2、2:3、21:9 和 5:2。",
    "图生视频沿用静帧的画幅，aspect_ratio 会被忽略。",
    "1.5 和 1.5 Lite 的文生视频会先画出首帧再让它动起来，这一帧不会返回。",
  ],
  pricesNote: "上面的价格是 xAI 按秒计的 API 标价，不是 Berryon 积分。",
  availabilityTitle: "Berryon 尚未接入",
  availabilityBody:
    "Berryon 不能用 grok-imagine-video、grok-imagine-video-1.5 或 grok-imagine-video-1.5-lite 生成。画布会打开 Berryon 已经提供的视频模型。这些模型的积分通过订阅方案增加。",
  workflowTitle: "官方模型怎么接一条需求",
  workflow: [
    [
      "文生视频",
      "写下镜头、运镜、光线和声音。1.5 输出原生 1080p。Lite 的 1080p 由 720p 放大。原版最高 720p。",
    ],
    ["图生视频", "静帧成为第一帧。提示词描述接下来发生的事，成片保持这张图的画幅。"],
    [
      "参考、声音和剪辑",
      "1.5 接受最多 14 张参考图、最多 3 个预设声音，以及锁定帧。原版负责剪辑或延长。Lite 两者都不做。自有声音文件只对受信任的合作方开放。",
    ],
  ],
  faqTitle: "Grok Imagine Video 常见问题",
  faqs: [
    [
      "可以在 Berryon 里生成 Grok Imagine Video 吗？",
      "不能。这些模型 id 不在 Berryon 的生成器里。打开画布可以使用 Veo、Kling、Seedance 或 Happy Horse。",
    ],
    [
      "Grok Imagine Video 带声音吗？",
      "1.5 和 1.5 Lite 会生成与口型同步的原生音频。原版会生成音频；概览没有把它写成口型同步语音。",
    ],
    [
      "Video 1.5 Fast 是什么？",
      "2026 年 6 月 16 日，xAI 宣布在 grok.com/imagine 和移动应用中提供 Video 1.5 Fast，并称 6 秒 720p 大约需要 25 秒。API 概览另行列出 grok-imagine-video-1.5-lite。本页不把 Fast 和 Lite 当成同一个产品。",
    ],
    [
      "分辨率怎么理解？",
      "1.5 的文生视频和图生视频是原生 1080p。1.5 的参考图生视频停在 720p。Lite 的 1080p 由 720p 放大。原版输出 480p 或 720p。",
    ],
  ],
  relatedTitle: "可以在 Berryon 打开的视频模型",
  related: [
    ["Veo 3.1", "/veo-3-1"],
    ["Kling 3.0", "/kling-3-0"],
    ["Seedance 1.5 Pro", "/seedance-1-5-pro"],
    ["Happy Horse", "/happy-horse"],
  ],
  sourcesTitle: "来源",
  sources: [
    ["视频概览", "https://docs.x.ai/developers/model-capabilities/video/overview"],
    ["视频生成", "https://docs.x.ai/developers/model-capabilities/video/generation"],
    ["Grok Imagine Video 1.5 发布说明", "https://x.ai/news/grok-imagine-video-1-5"],
    ["1.5 Lite 模型页", "https://docs.x.ai/developers/models/grok-imagine-video-1.5-lite"],
  ],
};

const ja: GrokImagineVideoCopy = {
  title: "プロンプトから短い映像 — Grok Imagine Video | Berryon",
  description:
    "Grok Imagine Video は 1.5、1.5 Lite、編集用の従来モデルです。1–15 秒、音声あり、最大 1080p。Berryon ではまだ生成できません。",
  h1: "音声つきの短い映像：Grok Imagine Video",
  eyebrow: "xAI · Imagine 動画",
  facts: "1–15 秒 · 最大 1080p · 現行 3 モデルは音声あり",
  lede: "ショットを書く、静止画から始める、または参照を渡します。xAI の Grok Imagine Video は音声つきの短い映像を返します。Berryon はこれらのモデルをまだ実行しません。キャンバスでは、すでに使える動画モデルを開けます。",
  canvasCta: "キャンバスを開く",
  plansCta: "サブスクリプションを見る",
  posterAlt: "Grok Imagine Video 1.5 発表の公式スチル。Odyssey 予告の一場面",
  posterCaption:
    "xAI の Grok Imagine Video 1.5 発表にある公式スチルです。David Thompson は Grok Imagine 1.5 で Odyssey の予告を制作しました。",
  posterNote: "xAI が公開しています。Berryon の生成結果ではありません。",
  watchSource: "発表を見る",
  modelsTitle: "一つの系列にある 3 つの API モデル",
  modelsIntro:
    "名称と制限は xAI の現行ビデオ概要に従います。検索される系列名は Grok Imagine Video です。",
  models: [
    {
      id: "grok-imagine-video-1.5",
      name: "Grok Imagine Video 1.5",
      role: "参照、声、固定フレーム、ネイティブ 1080p",
      points: [
        "テキストと画像から、ネイティブ 1080p の動画を作ります。",
        "参照画像は最大 14 枚。参照動画は 15 秒、720p までです。",
        "プリセットの声は最大 3 つ。口の動きと音声が揃います。",
        "最初と最後のフレーム、および最大 4 つのキーフレームを固定できます。",
        "480p、720p、1080p。xAI の表示価格は 1 秒あたり $0.08、$0.14、$0.25 です。",
        "既存動画の編集と延長はできません。",
      ],
    },
    {
      id: "grok-imagine-video-1.5-lite",
      name: "Grok Imagine Video 1.5 Lite",
      role: "テキストと画像からの動画で最も低い単価",
      points: [
        "テキストと画像から動画を作ります。1080p は 720p からのアップスケールです。",
        "口の動きと音声が揃います。長さは 1–15 秒です。",
        "参照画像、声、固定フレーム、編集、延長はありません。",
        "xAI は単純な動画にこのモデルを勧めています。",
        "xAI の表示価格は 480p / 720p / 1080p で 1 秒あたり $0.02、$0.03、$0.14 です。",
      ],
    },
    {
      id: "grok-imagine-video",
      name: "Grok Imagine Video",
      role: "編集、延長、そして 720p までの生成",
      points: [
        "テキストと画像から最大 720p。生成された音声が付きます。",
        "参照画像は最大 7 枚。参照動画は 10 秒、720p までです。",
        "最長 8.7 秒の素材を編集できます。",
        "2–10 秒延長できます。",
        "声の参照も、フレームの固定もありません。",
        "xAI の表示価格は 480p が 1 秒 $0.05、720p が 1 秒 $0.07 です。",
      ],
    },
  ],
  sharedTitle: "3 モデルに共通する出力",
  shared: [
    "長さは 1–15 秒です。",
    "画面比は 1:1、16:9、9:16、4:3、3:4、3:2、2:3、21:9、5:2 です。",
    "画像からの動画は静止画の比率を保ちます。aspect_ratio は無視されます。",
    "1.5 と 1.5 Lite のテキスト動画は、最初のフレームを描いてから動かします。そのフレームは返りません。",
  ],
  pricesNote: "上記は xAI の秒単位 API 表示価格であり、Berryon のクレジットではありません。",
  availabilityTitle: "Berryon にはまだありません",
  availabilityBody:
    "Berryon は grok-imagine-video、grok-imagine-video-1.5、grok-imagine-video-1.5-lite では生成しません。キャンバスは、Berryon がすでに提供している動画モデルを開きます。それらのクレジットはサブスクリプションで追加します。",
  workflowTitle: "公式モデルがブリーフを受け取る方法",
  workflow: [
    [
      "テキストから動画",
      "ショット、カメラ、光、音を書きます。1.5 はネイティブ 1080p。Lite の 1080p は 720p からの拡大。従来モデルは 720p までです。",
    ],
    [
      "画像から動画",
      "静止画が最初のフレームになります。プロンプトは次に起きることを示し、映像はその比率を保ちます。",
    ],
    [
      "参照、声、編集",
      "1.5 は参照画像最大 14 枚、プリセットの声最大 3 つ、固定フレームを受けます。従来モデルが編集または延長を担当します。Lite はどちらもしません。自分の音声ファイルは信頼されたパートナー向けです。",
    ],
  ],
  faqTitle: "Grok Imagine Video の質問",
  faqs: [
    [
      "Berryon で Grok Imagine Video を生成できますか？",
      "できません。これらのモデル id は Berryon のジェネレーターにありません。キャンバスで Veo、Kling、Seedance、Happy Horse を使えます。",
    ],
    [
      "Grok Imagine Video に音声はありますか？",
      "1.5 と 1.5 Lite は口の動きに合った音声を生成します。従来モデルも音声を生成しますが、概要はそれを口の同期とは書いていません。",
    ],
    [
      "Video 1.5 Fast とは何ですか？",
      "2026 年 6 月 16 日、xAI は grok.com/imagine とモバイルアプリの Video 1.5 Fast を発表し、6 秒・720p が約 25 秒と述べました。API 概要は grok-imagine-video-1.5-lite を別に記載しています。このページは Fast と Lite を同一製品としては扱いません。",
    ],
    [
      "解像度はどう違いますか？",
      "1.5 のテキスト動画と画像動画はネイティブ 1080p です。1.5 の参照動画は 720p までです。Lite の 1080p は 720p からの拡大です。従来モデルは 480p または 720p です。",
    ],
  ],
  relatedTitle: "Berryon で開ける動画モデル",
  related: [
    ["Veo 3.1", "/veo-3-1"],
    ["Kling 3.0", "/kling-3-0"],
    ["Seedance 1.5 Pro", "/seedance-1-5-pro"],
    ["Happy Horse", "/happy-horse"],
  ],
  sourcesTitle: "出典",
  sources: [
    ["動画の概要", "https://docs.x.ai/developers/model-capabilities/video/overview"],
    ["動画生成", "https://docs.x.ai/developers/model-capabilities/video/generation"],
    ["Grok Imagine Video 1.5 の発表", "https://x.ai/news/grok-imagine-video-1-5"],
    ["1.5 Lite のモデルページ", "https://docs.x.ai/developers/models/grok-imagine-video-1.5-lite"],
  ],
};

const ko: GrokImagineVideoCopy = {
  title: "프롬프트로 짧은 영상 — Grok Imagine Video | Berryon",
  description:
    "Grok Imagine Video는 1.5, 1.5 Lite, 편집용 기본 모델입니다. 1–15초, 오디오 포함, 최대 1080p. Berryon에서는 아직 생성할 수 없습니다.",
  h1: "소리가 있는 짧은 영상: Grok Imagine Video",
  eyebrow: "xAI · Imagine 비디오",
  facts: "1–15초 · 최대 1080p · 현재 세 모델 모두 오디오",
  lede: "샷을 적거나, 스틸에서 시작하거나, 참고 이미지를 넘깁니다. xAI의 Grok Imagine Video는 소리가 있는 짧은 영상을 돌려줍니다. Berryon은 이 모델들을 아직 실행하지 않습니다. 캔버스에서는 이미 제공되는 비디오 모델을 열 수 있습니다.",
  canvasCta: "캔버스 열기",
  plansCta: "구독 플랜 보기",
  posterAlt: "Grok Imagine Video 1.5 발표의 공식 스틸. Odyssey 예고편의 한 장면",
  posterCaption:
    "xAI의 Grok Imagine Video 1.5 발표에 있는 공식 스틸입니다. David Thompson은 Grok Imagine 1.5로 Odyssey 예고편을 만들었습니다.",
  posterNote: "xAI가 공개한 이미지입니다. Berryon 생성 결과가 아닙니다.",
  watchSource: "발표 보기",
  modelsTitle: "한 제품군의 API 모델 세 가지",
  modelsIntro:
    "이름과 한계는 xAI의 현재 비디오 개요를 따릅니다. 사람들이 검색하는 제품군 이름은 Grok Imagine Video입니다.",
  models: [
    {
      id: "grok-imagine-video-1.5",
      name: "Grok Imagine Video 1.5",
      role: "참고 이미지, 음성, 고정 프레임, 네이티브 1080p",
      points: [
        "텍스트와 이미지로 네이티브 1080p 영상을 만듭니다.",
        "참고 이미지는 최대 14장. 참고 영상은 15초, 720p까지입니다.",
        "프리셋 음성은 최대 3개이며, 입 모양과 음성이 맞습니다.",
        "첫 프레임, 마지막 프레임, 키프레임 최대 4개를 고정할 수 있습니다.",
        "480p, 720p, 1080p. xAI 표시 가격은 초당 $0.08, $0.14, $0.25입니다.",
        "기존 영상을 편집하거나 연장하지 않습니다.",
      ],
    },
    {
      id: "grok-imagine-video-1.5-lite",
      name: "Grok Imagine Video 1.5 Lite",
      role: "텍스트·이미지 영상 중 가장 낮은 단가",
      points: [
        "텍스트와 이미지로 영상을 만듭니다. 1080p는 720p를 확대한 결과입니다.",
        "입 모양과 음성이 맞습니다. 길이는 1–15초입니다.",
        "참고 이미지, 음성, 고정 프레임, 편집, 연장은 없습니다.",
        "xAI는 단순한 영상에 이 모델을 권합니다.",
        "xAI 표시 가격은 480p / 720p / 1080p에서 초당 $0.02, $0.03, $0.14입니다.",
      ],
    },
    {
      id: "grok-imagine-video",
      name: "Grok Imagine Video",
      role: "편집, 연장, 그리고 720p까지의 생성",
      points: [
        "텍스트와 이미지로 최대 720p. 생성된 오디오가 함께 나옵니다.",
        "참고 이미지는 최대 7장. 참고 영상은 10초, 720p까지입니다.",
        "최대 8.7초 소스를 편집합니다.",
        "2–10초를 연장합니다.",
        "음성 참고와 프레임 고정은 없습니다.",
        "xAI 표시 가격은 480p 초당 $0.05, 720p 초당 $0.07입니다.",
      ],
    },
  ],
  sharedTitle: "세 모델이 공유하는 출력",
  shared: [
    "길이는 1–15초입니다.",
    "화면 비율은 1:1, 16:9, 9:16, 4:3, 3:4, 3:2, 2:3, 21:9, 5:2입니다.",
    "이미지 투 비디오는 스틸의 비율을 유지합니다. aspect_ratio는 무시됩니다.",
    "1.5와 1.5 Lite의 텍스트 영상은 첫 프레임을 그린 뒤 움직입니다. 그 프레임은 반환되지 않습니다.",
  ],
  pricesNote: "위 가격은 xAI의 초당 API 표시 가격이며 Berryon 크레딧이 아닙니다.",
  availabilityTitle: "Berryon에는 아직 없습니다",
  availabilityBody:
    "Berryon은 grok-imagine-video, grok-imagine-video-1.5, grok-imagine-video-1.5-lite로 생성하지 않습니다. 캔버스는 Berryon이 이미 제공하는 비디오 모델을 엽니다. 그 모델의 크레딧은 구독 플랜으로 추가합니다.",
  workflowTitle: "공식 모델이 브리프를 받는 방식",
  workflow: [
    [
      "텍스트에서 영상",
      "샷, 카메라, 빛, 소리를 적습니다. 1.5는 네이티브 1080p입니다. Lite의 1080p는 720p 확대입니다. 기본 모델은 720p까지입니다.",
    ],
    [
      "이미지에서 영상",
      "스틸이 첫 프레임이 됩니다. 프롬프트는 다음에 일어날 일을 말하고, 영상은 그 비율을 유지합니다.",
    ],
    [
      "참고, 음성, 편집",
      "1.5는 참고 이미지 최대 14장, 프리셋 음성 최대 3개, 고정 프레임을 받습니다. 기본 모델이 편집하거나 연장합니다. Lite는 둘 다 하지 않습니다. 자신의 음성 파일은 신뢰된 파트너에게만 열립니다.",
    ],
  ],
  faqTitle: "Grok Imagine Video 질문",
  faqs: [
    [
      "Berryon에서 Grok Imagine Video를 생성할 수 있나요?",
      "아니요. 이 모델 id는 Berryon 생성기에 없습니다. 캔버스에서 Veo, Kling, Seedance, Happy Horse를 사용할 수 있습니다.",
    ],
    [
      "Grok Imagine Video에 소리가 있나요?",
      "1.5와 1.5 Lite는 입 모양에 맞는 오디오를 생성합니다. 기본 모델도 오디오를 생성하지만, 개요는 그것을 입 모양 동기화 음성으로 적지 않습니다.",
    ],
    [
      "Video 1.5 Fast는 무엇인가요?",
      "2026년 6월 16일 xAI는 grok.com/imagine과 모바일 앱의 Video 1.5 Fast를 발표하며, 6초 720p가 약 25초라고 했습니다. API 개요는 grok-imagine-video-1.5-lite를 따로 적습니다. 이 페이지는 Fast와 Lite를 같은 제품으로 다루지 않습니다.",
    ],
    [
      "해상도는 어떻게 다르나요?",
      "1.5의 텍스트·이미지 영상은 네이티브 1080p입니다. 1.5의 참고 영상은 720p까지입니다. Lite의 1080p는 720p를 확대한 것입니다. 기본 모델은 480p 또는 720p입니다.",
    ],
  ],
  relatedTitle: "Berryon에서 열 수 있는 비디오 모델",
  related: [
    ["Veo 3.1", "/veo-3-1"],
    ["Kling 3.0", "/kling-3-0"],
    ["Seedance 1.5 Pro", "/seedance-1-5-pro"],
    ["Happy Horse", "/happy-horse"],
  ],
  sourcesTitle: "출처",
  sources: [
    ["비디오 개요", "https://docs.x.ai/developers/model-capabilities/video/overview"],
    ["비디오 생성", "https://docs.x.ai/developers/model-capabilities/video/generation"],
    ["Grok Imagine Video 1.5 발표", "https://x.ai/news/grok-imagine-video-1-5"],
    ["1.5 Lite 모델 페이지", "https://docs.x.ai/developers/models/grok-imagine-video-1.5-lite"],
  ],
};

const copy = { en, "zh-CN": zh, ja, ko } as const satisfies Record<
  MarketingLocale,
  GrokImagineVideoCopy
>;

export function getGrokImagineVideoCopy(locale: MarketingLocale) {
  return copy[locale];
}
