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
  onPageCta: string;
  plansCta: string;
  proofAlt: string;
  proofCaption: string;
  proofGap: string;
  generatorTitle: string;
  generatorNote: string;
  brandPrompt: string;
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
    "Grok Imagine Video 1.5 runs on Berryon: 1–15s clips with audio, up to 1080p. Generate on this page or open the canvas with grok-imagine-video-1.5.",
  h1: "A short clip with sound: Grok Imagine Video",
  eyebrow: "xAI · Imagine video",
  facts: "1–15s · up to 1080p · audio on every current model",
  lede: "Generation works on Berryon with grok-imagine-video-1.5: 1–15 seconds, 480p, 720p, or 1080p, with audio. Write a prompt here or open the canvas. Lite and the original editing model are not available.",
  canvasCta: "Generate with Video 1.5",
  onPageCta: "Write a prompt on this page",
  plansCta: "See subscription plans",
  proofAlt: "Berryon-generated close-up of a ceramic mug, an interim Grok Imagine Video 1.5 clip",
  proofCaption:
    "Generated on Berryon with grok-imagine-video-1.5 on October 12, 2026. A ceramic mug, about 1 second, 480p, with audio. This is a Berryon render, not an xAI marketing clip.",
  proofGap:
    "Interim proof: the frame does not yet show a readable berryon.ai mark. The prompt below asks for that text on the mug.",
  generatorTitle: "Generate Grok Imagine Video 1.5",
  generatorNote:
    "This form submits a real grok-imagine-video-1.5 job on Berryon. The sample prompt asks for readable berryon.ai on the mug. Sign in to run it. Credits apply.",
  brandPrompt:
    "Close product shot of a matte ceramic mug on a pale oak table in morning window light. A small printed label on the mug shows the readable lowercase text berryon.ai. Slow push-in, a little steam, quiet room tone. No other logos and no watermark.",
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
  availabilityTitle: "Video 1.5 on the canvas",
  availabilityBody:
    "The primary button opens a Berryon project with grok-imagine-video-1.5 selected and the sample prompt filled in. The form on this page submits the same model. Duration is 1–15 seconds. Resolution is 480p, 720p, or 1080p. Berryon does not run grok-imagine-video-1.5-lite, and it does not edit video with grok-imagine-video. Subscription plans add credits for generation.",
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
      "Yes. Generation works on Berryon with grok-imagine-video-1.5. Use the prompt form on this page, or open the canvas with that model selected. Lite, preset voices, pinned frames, and editing an existing clip are not part of this model on Berryon.",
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
  relatedTitle: "Other video models in Berryon",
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
    "Grok Imagine Video 1.5 已在 Berryon 上生成：1–15 秒、带声音、最高 1080p。可在本页提交，或打开已选中 grok-imagine-video-1.5 的画布。",
  h1: "一段有声短片：Grok Imagine Video",
  eyebrow: "xAI · Imagine 视频",
  facts: "1–15 秒 · 最高 1080p · 当前三个模型都带声音",
  lede: "Berryon 已可用 grok-imagine-video-1.5 生成：1–15 秒，480p、720p 或 1080p，带声音。在本页写提示词，或打开画布。Lite 和原版剪辑模型不可用。",
  canvasCta: "用 Video 1.5 生成",
  onPageCta: "在本页写提示词",
  plansCta: "查看订阅方案",
  proofAlt: "Berryon 生成的陶瓷杯特写，一段临时的 Grok Imagine Video 1.5 样片",
  proofCaption:
    "2026 年 10 月 12 日在 Berryon 上用 grok-imagine-video-1.5 生成。一只陶瓷杯，约 1 秒，480p，带声音。这是 Berryon 的成片，不是 xAI 的营销素材。",
  proofGap: "临时样片：画面里还没有可读的 berryon.ai。下面的提示词要求把这段文字印在杯子上。",
  generatorTitle: "生成 Grok Imagine Video 1.5",
  generatorNote:
    "这个表单会在 Berryon 上提交真实的 grok-imagine-video-1.5 任务。示例提示词要求杯子上出现可读的 berryon.ai。登录后即可生成，会消耗积分。",
  brandPrompt:
    "清晨窗光下的特写：浅色橡木桌上的哑光陶瓷杯。杯身有一张印着可读小写文字 berryon.ai 的标签。镜头缓慢推进，一点热气，安静的室内环境声。不要其他标志，不要水印。",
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
  availabilityTitle: "画布上的 Video 1.5",
  availabilityBody:
    "主按钮会打开已选中 grok-imagine-video-1.5、并填入示例提示词的 Berryon 项目。本页表单提交的是同一个模型。时长 1–15 秒，分辨率 480p、720p 或 1080p。Berryon 不运行 grok-imagine-video-1.5-lite，也不用 grok-imagine-video 剪辑已有视频。生成积分通过订阅方案增加。",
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
      "可以。Berryon 已用 grok-imagine-video-1.5 生成。用本页的提示词表单，或打开已选中该模型的画布。Lite、预设音色、锁定帧，以及剪辑已有片段，都不在 Berryon 的这个模型里。",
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
  relatedTitle: "Berryon 上的其他视频模型",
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
    "Grok Imagine Video 1.5 は Berryon で生成できます。音声付き 1–15 秒、最大 1080p。このページで送るか、grok-imagine-video-1.5 を選んだキャンバスを開きます。",
  h1: "音声つきの短い映像：Grok Imagine Video",
  eyebrow: "xAI · Imagine 動画",
  facts: "1–15 秒 · 最大 1080p · 現行 3 モデルは音声あり",
  lede: "Berryon では grok-imagine-video-1.5 の生成が動きます。1–15 秒、480p / 720p / 1080p、音声付きです。このページでプロンプトを書くか、キャンバスを開きます。Lite と編集用の元モデルはありません。",
  canvasCta: "Video 1.5 で生成",
  onPageCta: "このページでプロンプトを書く",
  plansCta: "サブスクリプションを見る",
  proofAlt: "Berryon が生成したマグカップのクローズアップ。Grok Imagine Video 1.5 の暫定クリップ",
  proofCaption:
    "2026 年 10 月 12 日、Berryon で grok-imagine-video-1.5 により生成。マグカップ、約 1 秒、480p、音声付き。これは Berryon の出力であり、xAI の宣伝素材ではありません。",
  proofGap:
    "暫定サンプルです。画面にはまだ読める berryon.ai がありません。下のプロンプトは、その文字をカップに載せるよう求めています。",
  generatorTitle: "Grok Imagine Video 1.5 を生成",
  generatorNote:
    "このフォームは Berryon で実際の grok-imagine-video-1.5 ジョブを送信します。サンプルプロンプトは、読める berryon.ai をカップに求めます。実行にはサインインが必要で、クレジットを使います。",
  brandPrompt:
    "朝の窓光のクローズアップ。淡いオークの机に置いたマットな陶器のマグカップ。カップの小さな印刷ラベルには、読める小文字 berryon.ai がある。ゆっくり寄るカメラ、わずかな湯気、静かな室内音。他のロゴも透かしもなし。",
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
  availabilityTitle: "キャンバスの Video 1.5",
  availabilityBody:
    "主ボタンは grok-imagine-video-1.5 を選び、サンプルプロンプトを入れた Berryon のプロジェクトを開きます。このページのフォームも同じモデルを送信します。長さは 1–15 秒、解像度は 480p、720p、1080p です。Berryon は grok-imagine-video-1.5-lite を動かさず、grok-imagine-video で既存動画を編集もしません。生成クレジットはサブスクリプションで追加します。",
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
      "はい。Berryon では grok-imagine-video-1.5 の生成が動きます。このページのプロンプト欄を使うか、そのモデルを選んだキャンバスを開きます。Lite、プリセットの声、固定フレーム、既存クリップの編集は、Berryon のこのモデルには含まれません。",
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
  relatedTitle: "Berryon の他の動画モデル",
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
    "Grok Imagine Video 1.5는 Berryon에서 생성됩니다. 소리가 있는 1–15초, 최대 1080p. 이 페이지에서 보내거나 grok-imagine-video-1.5가 선택된 캔버스를 여세요.",
  h1: "소리가 있는 짧은 영상: Grok Imagine Video",
  eyebrow: "xAI · Imagine 비디오",
  facts: "1–15초 · 최대 1080p · 현재 세 모델 모두 오디오",
  lede: "Berryon에서 grok-imagine-video-1.5 생성이 동작합니다. 1–15초, 480p·720p·1080p, 소리 포함입니다. 이 페이지에 프롬프트를 쓰거나 캔버스를 여세요. Lite와 편집용 원본 모델은 없습니다.",
  canvasCta: "Video 1.5로 생성",
  onPageCta: "이 페이지에서 프롬프트 쓰기",
  plansCta: "구독 플랜 보기",
  proofAlt: "Berryon이 생성한 머그 클로즈업. Grok Imagine Video 1.5의 임시 클립",
  proofCaption:
    "2026년 10월 12일 Berryon에서 grok-imagine-video-1.5로 생성했습니다. 세라믹 머그, 약 1초, 480p, 오디오 포함. Berryon 결과이며 xAI 마케팅 클립이 아닙니다.",
  proofGap:
    "임시 샘플입니다. 프레임에 읽을 수 있는 berryon.ai가 아직 없습니다. 아래 프롬프트는 그 글자를 머그에 넣도록 요청합니다.",
  generatorTitle: "Grok Imagine Video 1.5 생성",
  generatorNote:
    "이 양식은 Berryon에서 실제 grok-imagine-video-1.5 작업을 제출합니다. 샘플 프롬프트는 읽을 수 있는 berryon.ai를 머그에 요청합니다. 실행하려면 로그인해야 하며 크레딧이 사용됩니다.",
  brandPrompt:
    "아침 창가 빛의 클로즈업. 옅은 오크 테이블 위의 무광 세라믹 머그. 컵의 작은 인쇄 라벨에 읽을 수 있는 소문자 berryon.ai가 있다. 천천히 다가가는 카메라, 약간의 김, 조용한 실내음. 다른 로고와 워터마크는 없음.",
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
  availabilityTitle: "캔버스의 Video 1.5",
  availabilityBody:
    "기본 버튼은 grok-imagine-video-1.5가 선택되고 샘플 프롬프트가 채워진 Berryon 프로젝트를 엽니다. 이 페이지의 양식도 같은 모델을 제출합니다. 길이는 1–15초, 해상도는 480p, 720p, 1080p입니다. Berryon은 grok-imagine-video-1.5-lite를 실행하지 않고, grok-imagine-video로 기존 영상을 편집하지도 않습니다. 생성 크레딧은 구독 플랜으로 추가합니다.",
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
      "예. Berryon에서 grok-imagine-video-1.5 생성이 동작합니다. 이 페이지의 프롬프트 양식을 쓰거나, 그 모델이 선택된 캔버스를 여세요. Lite, 프리셋 음성, 고정 프레임, 기존 클립 편집은 Berryon의 이 모델에 없습니다.",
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
  relatedTitle: "Berryon의 다른 비디오 모델",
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
