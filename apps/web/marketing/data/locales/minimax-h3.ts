import type { MarketingLocale } from "../../lib/i18n";
import { type minimaxH3ModelIds, minimaxH3Prompt, minimaxH3Sources } from "../minimax-h3";

type ModelCopy = {
  id: (typeof minimaxH3ModelIds)[number];
  name: string;
  role: string;
  points: readonly string[];
};

type MinimaxH3Copy = {
  title: string;
  description: string;
  h1: string;
  eyebrow: string;
  facts: string;
  lede: string;
  canvasCta: string;
  plansCta: string;
  stillAlt: string;
  stillCaption: string;
  stillNote: string;
  researchLink: string;
  modelsTitle: string;
  modelsIntro: string;
  models: readonly ModelCopy[];
  clipTitle: string;
  clipBody: string;
  clipAlt: string;
  clipCaption: string;
  clipNote: string;
  limitsTitle: string;
  limits: readonly string[];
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

const publishedPrompt = `“${minimaxH3Prompt}”`;

const en: MinimaxH3Copy = {
  title: "A 15-second 2K clip with stereo — MiniMax H3 | Berryon",
  description:
    "MiniMax H3, often searched as Hailuo 3, generates 4–15 second clips at 768P or 2K. Open the Berryon canvas with MiniMax H3 selected.",
  h1: "A 15-second 2K clip with stereo: MiniMax H3",
  eyebrow: "MiniMax · video",
  facts: "API: 4–15s, 768P or 2K · research post: native stereo",
  lede: "People search Hailuo 3. MiniMax’s public name is MiniMax H3. The V2 API description calls that surface Hailuo-03. Berryon generates with MiniMax-H3: 4–15 seconds, 768P or 2K, with audio. MiniMax-H3-Max is not on the canvas.",
  canvasCta: "Generate with MiniMax H3",
  plansCta: "See subscription plans",
  stillAlt: "Reference still labeled Image 2 on MiniMax’s July 31, 2026 H3 research post",
  stillCaption: `Published reference still (Image 2) from MiniMax’s July 31, 2026 research post. The prompt on that page is: ${publishedPrompt}`,
  stillNote: "Published by MiniMax. This still is an input on that page, not a Berryon generation.",
  researchLink: "Read the MiniMax H3 research post",
  modelsTitle: "MiniMax H3, and the faster Max cut",
  modelsIntro:
    "Names and limits follow the video generation guide and the V2 create reference, read on October 10, 2026. Stereo and the hands-on claim come from the July 31 research post.",
  models: [
    {
      id: "MiniMax-H3",
      name: "MiniMax H3",
      role: "Text, frames, or references, up to 2K",
      points: [
        "Text-to-video, image-to-video with a first frame, a last frame, or both, and reference-to-video.",
        "Reference input can combine images, video, and audio. Those roles cannot be mixed with first or last frames.",
        "Resolution is 768P or 2K. Duration is an integer from 4 to 15 seconds.",
        "Text-to-video requires a ratio and rejects adaptive. Listed ratios are 21:9, 16:9, 4:3, 1:1, 3:4, and 9:16.",
        "Image-to-video keeps the still’s ratio and is treated as adaptive. Reference generation defaults to adaptive.",
        "Every request needs one text prompt, up to 7,000 characters.",
        "The guide says to select the pay-as-you-go API.",
        "The July 31 research post says output includes native stereo sound, up to 15 seconds at 2K.",
      ],
    },
    {
      id: "MiniMax-H3-Max",
      name: "MiniMax H3 Max",
      role: "Faster cut, no 2K",
      points: [
        "The guide calls this the fast variant, jointly released by MiniMax and fal.ai, and post-trained by fal.ai on MiniMax H3.",
        "It supports text-to-video, image-to-video, and reference generation.",
        "Resolution is 480P or 768P. 2K is not supported. The API default is 768P.",
        "Duration is an integer from 5 to 15 seconds. 4 seconds is not supported.",
        "prompt_expansion_mode accepts disabled, balanced, or quality. Omitted, it is balanced.",
        "The same pay-as-you-go note applies.",
      ],
    },
  ],
  clipTitle: "The clip MiniMax published with that prompt",
  clipBody:
    "The research post places this file under H3-Generated Video, after Video 1, Image 2, and Audio 3. It is MiniMax’s example, not a render from Berryon.",
  clipAlt: "H3-Generated Video from MiniMax’s July 31, 2026 research post",
  clipCaption: `Published prompt: ${publishedPrompt}`,
  clipNote: "Published by MiniMax. This is not a Berryon generation.",
  limitsTitle: "What the guide adds around the request",
  limits: [
    "First or last frame: up to one image each. Reference images: up to 9. Width and height run from 256 to 5760 px, with an aspect ratio from 0.4 to 2.5.",
    "Image formats are JPG, JPEG, PNG, WEBP, HEIC, and HEIF, up to 30 MB each.",
    "Reference video: up to 3 clips, MP4 or MOV, 2–15 seconds each and 15 seconds total, up to 50 MB each.",
    "Reference audio: up to 3 clips, WAV or MP3, 2–15 seconds each and 15 seconds total, up to 15 MB each.",
    "The guide caps a mixed reference request at 12 files. The API request body stays at or under 64 MB.",
    "The guide’s text-to-video section says camera cues such as [pan], [zoom], and [static] can follow a description. It does not reprint the longer Hailuo 02 command list.",
    "H3-Context-IR returns an enhanced prompt. It does not create a video.",
    "Regeneration takes a clip that already meets MiniMax-H3 768P output specs and produces 2K. The request repeats the original content and adds one base_video.",
    "The guide’s opening line also says MiniMax H3 supports video editing. The modes table documents text, frames, and references, plus that regeneration task. This page does not add another edit control.",
  ],
  availabilityTitle: "MiniMax H3 on the canvas",
  availabilityBody:
    "The primary button opens a Berryon project with MiniMax H3 selected. Use text, a first frame, first and last frames, or up to nine reference images. Frames and references cannot be mixed. Resolution is 768P or 2K. Duration is 4–15 seconds. MiniMax-H3-Max is not available. Subscription plans add credits.",
  todayTitle: "Other clips from the canvas",
  todayBody:
    "These two clips were generated on Berryon with other video models. MiniMax H3 opens from the button above. These examples are not MiniMax H3 output.",
  proofNote: "Generated on Berryon",
  faqTitle: "MiniMax H3 FAQ",
  faqs: [
    [
      "Can I generate MiniMax H3 in Berryon?",
      "Yes. The button opens the canvas with MiniMax H3 selected. MiniMax-H3-Max is not available there.",
    ],
    [
      "Is Hailuo 3 the same as MiniMax H3?",
      "MiniMax’s July 31, 2026 research post launches MiniMax H3 and describes Hailuo 01 and Hailuo 02 as earlier generations. The V2 create reference’s API description says “MiniMax video generation V2 (Hailuo-03) API” and lists MiniMax-H3 and MiniMax-H3-Max. This page uses MiniMax H3 as the product name. It does not treat Hailuo 3 or Hailuo 3.0 as a separate published model id.",
    ],
    [
      "Is this Hailuo 2.3?",
      "No. The V1 text-to-video reference still lists MiniMax-Hailuo-2.3 and MiniMax-Hailuo-02. Those ids are not on the V2 create reference. Berryon does not generate with the V1 Hailuo ids either.",
    ],
    [
      "How long can a clip be, and at what size?",
      "MiniMax-H3 is 4–15 seconds at 768P or 2K. MiniMax-H3-Max is 5–15 seconds at 480P or 768P, and the API says 2K is not supported.",
    ],
  ],
  relatedTitle: "Other video models in Berryon",
  related: [
    ["Kling 3.0", "/kling-3-0"],
    ["Veo 3.1", "/veo-3-1"],
    ["Seedance 1.5 Pro", "/seedance-1-5-pro"],
    ["Happy Horse", "/happy-horse"],
  ],
  sourcesTitle: "Sources",
  sources: [
    "MiniMax · Video generation guide",
    "MiniMax · Create video generation task (V2)",
    "MiniMax H3 research post · July 31, 2026",
    "MiniMax · Text-to-video (V1), for the older Hailuo ids",
  ],
};

const zh: MinimaxH3Copy = {
  title: "一段 15 秒的 2K 立体声短片 — MiniMax H3 | Berryon",
  description:
    "MiniMax H3 常被搜成 Hailuo 3。它可生成 4–15 秒、768P 或 2K 的视频。在 Berryon 画布里选中 MiniMax H3 即可生成。",
  h1: "一段 15 秒的 2K 立体声短片：MiniMax H3",
  eyebrow: "MiniMax · 视频",
  facts: "API：4–15 秒，768P 或 2K · 研究文：原生立体声",
  lede: "搜索里常见的名字是 Hailuo 3。MiniMax 的公开名称是 MiniMax H3。V2 API 说明把这个接口写成 Hailuo-03。Berryon 用 MiniMax-H3 生成：4–15 秒，768P 或 2K，带声音。MiniMax-H3-Max 不在画布里。",
  canvasCta: "用 MiniMax H3 生成",
  plansCta: "查看订阅方案",
  stillAlt: "MiniMax 2026 年 7 月 31 日 H3 研究文中标为 Image 2 的参考静帧",
  stillCaption: `这是 MiniMax 2026 年 7 月 31 日研究文里的参考静帧（Image 2）。页面上的提示词是：${publishedPrompt}`,
  stillNote: "由 MiniMax 发布。这张静帧是该页的输入，不是 Berryon 的生成结果。",
  researchLink: "阅读 MiniMax H3 研究文",
  modelsTitle: "MiniMax H3，以及更快的 Max",
  modelsIntro:
    "名称和限制来自 2026 年 10 月 10 日读到的视频生成指南和 V2 创建接口。立体声和上手体验的说法来自 7 月 31 日的研究文。",
  models: [
    {
      id: "MiniMax-H3",
      name: "MiniMax H3",
      role: "文字、首尾帧或参考，最高 2K",
      points: [
        "支持文生视频，带首帧、尾帧或两者的图生视频，以及参考生视频。",
        "参考输入可以组合图片、视频和音频。这些角色不能和首帧或尾帧混在同一次请求里。",
        "分辨率是 768P 或 2K。时长是 4 到 15 秒的整数。",
        "文生视频必须指定画幅，不能用 adaptive。列出的画幅是 21:9、16:9、4:3、1:1、3:4 和 9:16。",
        "图生视频沿用静帧画幅，并按 adaptive 处理。参考生视频默认 adaptive。",
        "每次请求都要有一段文字提示，最长 7,000 个字符。",
        "指南要求选用按量付费 API。",
        "7 月 31 日的研究文写的是：输出包含原生立体声，最长 15 秒、2K。",
      ],
    },
    {
      id: "MiniMax-H3-Max",
      name: "MiniMax H3 Max",
      role: "更快的版本，没有 2K",
      points: [
        "指南把它写成更快的版本，由 MiniMax 与 fal.ai 联合发布，并由 fal.ai 在 MiniMax H3 上后训练。",
        "支持文生视频、图生视频和参考生成。",
        "分辨率是 480P 或 768P。不支持 2K。API 默认是 768P。",
        "时长是 5 到 15 秒的整数。不支持 4 秒。",
        "prompt_expansion_mode 接受 disabled、balanced 或 quality。省略时是 balanced。",
        "同样需要按量付费 API。",
      ],
    },
  ],
  clipTitle: "MiniMax 用这段提示词发布的成片",
  clipBody:
    "研究文把这个文件放在 H3-Generated Video 下面，位于 Video 1、Image 2 和 Audio 3 之后。这是 MiniMax 的示例，不是 Berryon 的渲染。",
  clipAlt: "MiniMax 2026 年 7 月 31 日研究文中的 H3-Generated Video",
  clipCaption: `页面上的提示词：${publishedPrompt}`,
  clipNote: "由 MiniMax 发布。这不是 Berryon 的生成结果。",
  limitsTitle: "指南在请求之外还写了什么",
  limits: [
    "首帧或尾帧各最多 1 张。参考图最多 9 张。宽高在 256 到 5760 像素，宽高比在 0.4 到 2.5。",
    "图片格式是 JPG、JPEG、PNG、WEBP、HEIC 和 HEIF，单张不超过 30 MB。",
    "参考视频最多 3 段，MP4 或 MOV，每段 2–15 秒，合计不超过 15 秒，单段不超过 50 MB。",
    "参考音频最多 3 段，WAV 或 MP3，每段 2–15 秒，合计不超过 15 秒，单段不超过 15 MB。",
    "指南把混合参考请求的文件数上限写为 12。API 请求体不超过 64 MB。",
    "指南的文生视频一节写了可以在描述后加 [pan]、[zoom]、[static] 这类运镜提示。它没有重印 Hailuo 02 那份更长的指令表。",
    "H3-Context-IR 返回的是增强后的提示词，不生成视频。",
    "再生任务接收已经符合 MiniMax-H3 768P 输出规格的片段，并产出 2K。请求要重复原始 content，并加上一段 base_video。",
    "指南开头还写了 MiniMax H3 支持视频编辑。模式表记录的是文字、帧和参考，再加上这个再生任务。本页不另加编辑控件。",
  ],
  availabilityTitle: "画布上的 MiniMax H3",
  availabilityBody:
    "主按钮会打开已选中 MiniMax H3 的 Berryon 项目。可以用文字、首帧、首尾帧，或最多九张参考图。帧和参考图不能混在同一次请求里。分辨率是 768P 或 2K，时长 4–15 秒。MiniMax-H3-Max 不可用。生成积分通过订阅方案增加。",
  todayTitle: "画布上的其他成片",
  todayBody:
    "下面两段是在 Berryon 上用其他视频模型生成的。MiniMax H3 从上方按钮打开。这些例子不是 MiniMax H3 的成片。",
  proofNote: "由 Berryon 生成",
  faqTitle: "MiniMax H3 常见问题",
  faqs: [
    [
      "可以在 Berryon 里生成 MiniMax H3 吗？",
      "可以。按钮会打开已选中 MiniMax H3 的画布。MiniMax-H3-Max 不在那里。",
    ],
    [
      "Hailuo 3 就是 MiniMax H3 吗？",
      "MiniMax 2026 年 7 月 31 日的研究文发布的是 MiniMax H3，并把 Hailuo 01 和 Hailuo 02 写成更早的两代。V2 创建接口的 API 说明写的是 “MiniMax video generation V2 (Hailuo-03) API”，列出的模型是 MiniMax-H3 和 MiniMax-H3-Max。本页用 MiniMax H3 作为产品名，不把 Hailuo 3 或 Hailuo 3.0 写成另一个已公布的模型 id。",
    ],
    [
      "这是 Hailuo 2.3 吗？",
      "不是。V1 文生视频接口仍列出 MiniMax-Hailuo-2.3 和 MiniMax-Hailuo-02。这些 id 不在 V2 创建接口上。Berryon 也不能用这些 V1 Hailuo id 生成。",
    ],
    [
      "能做多长，分辨率是多少？",
      "MiniMax-H3 是 4–15 秒，768P 或 2K。MiniMax-H3-Max 是 5–15 秒，480P 或 768P，API 写明不支持 2K。",
    ],
  ],
  relatedTitle: "Berryon 上的其他视频模型",
  related: [
    ["Kling 3.0", "/kling-3-0"],
    ["Veo 3.1", "/veo-3-1"],
    ["Seedance 1.5 Pro", "/seedance-1-5-pro"],
    ["Happy Horse", "/happy-horse"],
  ],
  sourcesTitle: "来源",
  sources: [
    "MiniMax · 视频生成指南",
    "MiniMax · 创建视频生成任务（V2）",
    "MiniMax H3 研究文 · 2026 年 7 月 31 日",
    "MiniMax · 文生视频（V1），用于更早的 Hailuo id",
  ],
};

const ja: MinimaxH3Copy = {
  title: "15秒の2Kステレオ映像 — MiniMax H3 | Berryon",
  description:
    "MiniMax H3 は Hailuo 3 としても検索されます。4–15 秒、768P または 2K です。Berryon のキャンバスで MiniMax H3 を選んで生成できます。",
  h1: "15秒の2Kステレオ映像：MiniMax H3",
  eyebrow: "MiniMax · 動画",
  facts: "API は 4–15 秒、768P または 2K · 研究記事はネイティブステレオ",
  lede: "検索では Hailuo 3 と書かれることがあります。MiniMax の公開名は MiniMax H3 です。V2 API の説明はこの面を Hailuo-03 と呼びます。Berryon は MiniMax-H3 で生成します。4–15 秒、768P または 2K、音声付きです。MiniMax-H3-Max はキャンバスにありません。",
  canvasCta: "MiniMax H3 で生成",
  plansCta: "サブスクリプションを見る",
  stillAlt: "MiniMax の 2026 年 7 月 31 日 H3 研究記事で Image 2 とラベルされた参照スチル",
  stillCaption: `MiniMax の 2026 年 7 月 31 日研究記事にある参照スチル（Image 2）です。掲載プロンプトは次のとおりです。${publishedPrompt}`,
  stillNote:
    "MiniMax が公開しています。このスチルはそのページの入力であり、Berryon の生成結果ではありません。",
  researchLink: "MiniMax H3 の研究記事を読む",
  modelsTitle: "MiniMax H3 と、速い Max",
  modelsIntro:
    "名称と制限は、2026 年 10 月 10 日に読んだ動画生成ガイドと V2 の作成リファレンスに従います。ステレオと体験用の記述は 7 月 31 日の研究記事からです。",
  models: [
    {
      id: "MiniMax-H3",
      name: "MiniMax H3",
      role: "テキスト、フレーム、参照。最大 2K",
      points: [
        "テキストから、最初のフレーム、最後のフレーム、またはその両方からの画像から、そして参照からの動画に対応します。",
        "参照入力は画像、動画、音声を組み合わせられます。これらの役割は最初または最後のフレームと混ぜられません。",
        "解像度は 768P または 2K。長さは 4 から 15 秒の整数です。",
        "テキストからの動画は比率が必須で、adaptive は使えません。記載は 21:9、16:9、4:3、1:1、3:4、9:16 です。",
        "画像からの動画はスチルの比率を保ち、adaptive として扱われます。参照生成の初期値は adaptive です。",
        "すべてのリクエストにテキストが 1 つ必要です。最大 7,000 文字です。",
        "ガイドは従量課金 API を選ぶよう書いています。",
        "7 月 31 日の研究記事は、出力にネイティブステレオが含まれ、最大 15 秒、2K だと書いています。",
      ],
    },
    {
      id: "MiniMax-H3-Max",
      name: "MiniMax H3 Max",
      role: "速い版。2K はない",
      points: [
        "ガイドはこれを速い版とし、MiniMax と fal.ai の共同公開、fal.ai が MiniMax H3 上で後訓練したと書いています。",
        "テキスト、画像、参照生成に対応します。",
        "解像度は 480P または 768P。2K は非対応です。API の初期値は 768P です。",
        "長さは 5 から 15 秒の整数です。4 秒は非対応です。",
        "prompt_expansion_mode は disabled、balanced、quality を受けます。省略すると balanced です。",
        "同じ従量課金の注記が適用されます。",
      ],
    },
  ],
  clipTitle: "そのプロンプトで MiniMax が公開した映像",
  clipBody:
    "研究記事はこのファイルを H3-Generated Video の下、Video 1、Image 2、Audio 3 の後に置いています。MiniMax の例であり、Berryon のレンダリングではありません。",
  clipAlt: "MiniMax の 2026 年 7 月 31 日研究記事にある H3-Generated Video",
  clipCaption: `掲載プロンプト：${publishedPrompt}`,
  clipNote: "MiniMax が公開しています。Berryon の生成結果ではありません。",
  limitsTitle: "ガイドがリクエストの周りに書くこと",
  limits: [
    "最初または最後のフレームは画像が各 1 枚まで。参照画像は 9 枚まで。幅と高さは 256 から 5760 px、縦横比は 0.4 から 2.5 です。",
    "画像形式は JPG、JPEG、PNG、WEBP、HEIC、HEIF。1 枚 30 MB までです。",
    "参照動画は 3 本まで。MP4 または MOV。各 2–15 秒、合計 15 秒まで。1 本 50 MB までです。",
    "参照音声は 3 本まで。WAV または MP3。各 2–15 秒、合計 15 秒まで。1 本 15 MB までです。",
    "ガイドは混在する参照リクエストを 12 ファイルまでにしています。API のリクエスト本文は 64 MB 以下です。",
    "ガイドのテキスト動画の節は、説明の後に [pan]、[zoom]、[static] のようなカメラ指示を置けると書いています。Hailuo 02 の長いコマンド一覧は再掲していません。",
    "H3-Context-IR が返すのは強化されたプロンプトです。動画は作りません。",
    "再生成は、すでに MiniMax-H3 の 768P 出力仕様を満たす映像を受け、2K を作ります。リクエストは元の content を繰り返し、base_video を 1 つ足します。",
    "ガイドの冒頭は、MiniMax H3 が動画編集にも対応すると書いています。モード表にあるのはテキスト、フレーム、参照と、その再生成タスクです。このページは別の編集操作を足しません。",
  ],
  availabilityTitle: "キャンバスの MiniMax H3",
  availabilityBody:
    "主ボタンは MiniMax H3 を選んだ Berryon のプロジェクトを開きます。テキスト、最初のフレーム、最初と最後のフレーム、または参照画像最大 9 枚を使えます。フレームと参照は混ぜられません。解像度は 768P または 2K、長さは 4–15 秒です。MiniMax-H3-Max は使えません。生成クレジットはサブスクリプションで追加します。",
  todayTitle: "キャンバスの他の映像",
  todayBody:
    "この 2 本は、他の動画モデルで Berryon が生成しました。MiniMax H3 は上のボタンから開きます。これらは MiniMax H3 の出力ではありません。",
  proofNote: "Berryon で生成",
  faqTitle: "MiniMax H3 の質問",
  faqs: [
    [
      "Berryon で MiniMax H3 を生成できますか？",
      "はい。ボタンは MiniMax H3 を選んだキャンバスを開きます。MiniMax-H3-Max はそこにはありません。",
    ],
    [
      "Hailuo 3 は MiniMax H3 と同じですか？",
      "MiniMax の 2026 年 7 月 31 日研究記事が公開するのは MiniMax H3 で、Hailuo 01 と Hailuo 02 をより前の世代として書いています。V2 作成リファレンスの API 説明は “MiniMax video generation V2 (Hailuo-03) API” で、モデルは MiniMax-H3 と MiniMax-H3-Max です。このページの製品名は MiniMax H3 です。Hailuo 3 や Hailuo 3.0 を別の公開モデル id としては扱いません。",
    ],
    [
      "これは Hailuo 2.3 ですか？",
      "違います。V1 のテキスト動画リファレンスは、いまも MiniMax-Hailuo-2.3 と MiniMax-Hailuo-02 を載せています。これらの id は V2 の作成リファレンスにはありません。Berryon は V1 の Hailuo id でも生成しません。",
    ],
    [
      "長さとサイズはどれくらいですか？",
      "MiniMax-H3 は 4–15 秒、768P または 2K です。MiniMax-H3-Max は 5–15 秒、480P または 768P で、API は 2K 非対応と書いています。",
    ],
  ],
  relatedTitle: "Berryon の他の動画モデル",
  related: [
    ["Kling 3.0", "/kling-3-0"],
    ["Veo 3.1", "/veo-3-1"],
    ["Seedance 1.5 Pro", "/seedance-1-5-pro"],
    ["Happy Horse", "/happy-horse"],
  ],
  sourcesTitle: "出典",
  sources: [
    "MiniMax · 動画生成ガイド",
    "MiniMax · 動画生成タスクの作成（V2）",
    "MiniMax H3 研究記事 · 2026 年 7 月 31 日",
    "MiniMax · テキスト動画（V1）。以前の Hailuo id 用",
  ],
};

const ko: MinimaxH3Copy = {
  title: "15초 2K 스테레오 클립 — MiniMax H3 | Berryon",
  description:
    "MiniMax H3는 Hailuo 3로도 검색됩니다. 4–15초, 768P 또는 2K입니다. Berryon 캔버스에서 MiniMax H3를 선택한 뒤 생성할 수 있습니다.",
  h1: "15초 2K 스테레오 클립: MiniMax H3",
  eyebrow: "MiniMax · 비디오",
  facts: "API: 4–15초, 768P 또는 2K · 연구 글: 네이티브 스테레오",
  lede: "검색에서는 Hailuo 3로 불리기도 합니다. MiniMax의 공개 이름은 MiniMax H3입니다. V2 API 설명은 이 면을 Hailuo-03이라고 합니다. Berryon은 MiniMax-H3로 생성합니다. 4–15초, 768P 또는 2K, 소리 포함입니다. MiniMax-H3-Max는 캔버스에 없습니다.",
  canvasCta: "MiniMax H3로 생성",
  plansCta: "구독 플랜 보기",
  stillAlt: "MiniMax의 2026년 7월 31일 H3 연구 글에서 Image 2로 적힌 참고 스틸",
  stillCaption: `MiniMax의 2026년 7월 31일 연구 글에 있는 참고 스틸(Image 2)입니다. 적힌 프롬프트는 다음과 같습니다. ${publishedPrompt}`,
  stillNote:
    "MiniMax가 공개한 이미지입니다. 이 스틸은 그 페이지의 입력이며 Berryon 생성 결과가 아닙니다.",
  researchLink: "MiniMax H3 연구 글 읽기",
  modelsTitle: "MiniMax H3와 더 빠른 Max",
  modelsIntro:
    "이름과 한계는 2026년 10월 10일에 읽은 비디오 생성 가이드와 V2 생성 레퍼런스를 따릅니다. 스테레오와 체험 설명은 7월 31일 연구 글에서 옵니다.",
  models: [
    {
      id: "MiniMax-H3",
      name: "MiniMax H3",
      role: "텍스트, 프레임, 참고. 최대 2K",
      points: [
        "텍스트, 첫 프레임·마지막 프레임 또는 둘 다인 이미지, 그리고 참고 영상 생성을 지원합니다.",
        "참고 입력은 이미지, 비디오, 오디오를 함께 쓸 수 있습니다. 이 역할은 첫 프레임이나 마지막 프레임과 섞을 수 없습니다.",
        "해상도는 768P 또는 2K입니다. 길이는 4초에서 15초까지의 정수입니다.",
        "텍스트 영상은 화면 비율이 필수이고 adaptive는 거절됩니다. 적힌 비율은 21:9, 16:9, 4:3, 1:1, 3:4, 9:16입니다.",
        "이미지 영상은 스틸의 비율을 유지하고 adaptive로 처리됩니다. 참고 생성의 기본값은 adaptive입니다.",
        "모든 요청에는 텍스트 프롬프트가 하나 필요합니다. 최대 7,000자입니다.",
        "가이드는 종량제 API를 선택하라고 적습니다.",
        "7월 31일 연구 글은 출력에 네이티브 스테레오가 있고, 최대 15초, 2K라고 적습니다.",
      ],
    },
    {
      id: "MiniMax-H3-Max",
      name: "MiniMax H3 Max",
      role: "더 빠른 버전, 2K 없음",
      points: [
        "가이드는 이것을 빠른 버전으로 부르며, MiniMax와 fal.ai가 함께 공개하고 fal.ai가 MiniMax H3 위에서 후훈련했다고 적습니다.",
        "텍스트, 이미지, 참고 생성을 지원합니다.",
        "해상도는 480P 또는 768P입니다. 2K는 지원하지 않습니다. API 기본값은 768P입니다.",
        "길이는 5초에서 15초까지의 정수입니다. 4초는 지원하지 않습니다.",
        "prompt_expansion_mode는 disabled, balanced, quality를 받습니다. 생략하면 balanced입니다.",
        "같은 종량제 안내가 적용됩니다.",
      ],
    },
  ],
  clipTitle: "그 프롬프트로 MiniMax가 공개한 클립",
  clipBody:
    "연구 글은 이 파일을 H3-Generated Video 아래, Video 1, Image 2, Audio 3 다음에 둡니다. MiniMax의 예시이며 Berryon 렌더가 아닙니다.",
  clipAlt: "MiniMax의 2026년 7월 31일 연구 글에 있는 H3-Generated Video",
  clipCaption: `적힌 프롬프트: ${publishedPrompt}`,
  clipNote: "MiniMax가 공개한 영상입니다. Berryon 생성 결과가 아닙니다.",
  limitsTitle: "가이드가 요청 주변에 적는 것",
  limits: [
    "첫 프레임 또는 마지막 프레임은 이미지가 각 1장까지입니다. 참고 이미지는 9장까지입니다. 너비와 높이는 256에서 5760 px, 가로세로 비는 0.4에서 2.5입니다.",
    "이미지 형식은 JPG, JPEG, PNG, WEBP, HEIC, HEIF이며 한 장당 30 MB까지입니다.",
    "참고 비디오는 3개까지, MP4 또는 MOV, 각 2–15초, 합계 15초, 한 파일 50 MB까지입니다.",
    "참고 오디오는 3개까지, WAV 또는 MP3, 각 2–15초, 합계 15초, 한 파일 15 MB까지입니다.",
    "가이드는 섞인 참고 요청을 파일 12개로 제한합니다. API 요청 본문은 64 MB 이하입니다.",
    "가이드의 텍스트 영상 절은 설명 뒤에 [pan], [zoom], [static] 같은 카메라 단서를 둘 수 있다고 적습니다. Hailuo 02의 더 긴 명령 목록은 다시 싣지 않습니다.",
    "H3-Context-IR이 돌려주는 것은 보강된 프롬프트입니다. 비디오를 만들지 않습니다.",
    "재생성은 이미 MiniMax-H3 768P 출력 규격을 만족하는 클립을 받아 2K를 만듭니다. 요청은 원래 content를 반복하고 base_video를 하나 더합니다.",
    "가이드 첫머리에는 MiniMax H3가 비디오 편집도 지원한다고 적혀 있습니다. 모드 표가 적는 것은 텍스트, 프레임, 참고, 그리고 그 재생성 작업입니다. 이 페이지는 다른 편집 조작을 더하지 않습니다.",
  ],
  availabilityTitle: "캔버스의 MiniMax H3",
  availabilityBody:
    "기본 버튼은 MiniMax H3가 선택된 Berryon 프로젝트를 엽니다. 텍스트, 첫 프레임, 첫·끝 프레임, 또는 참고 이미지 최대 9장을 쓸 수 있습니다. 프레임과 참고 이미지는 섞을 수 없습니다. 해상도는 768P 또는 2K, 길이는 4–15초입니다. MiniMax-H3-Max는 사용할 수 없습니다. 생성 크레딧은 구독 플랜으로 추가합니다.",
  todayTitle: "캔버스의 다른 클립",
  todayBody:
    "이 두 클립은 다른 비디오 모델로 Berryon에서 생성했습니다. MiniMax H3는 위 버튼에서 엽니다. 이 예시는 MiniMax H3 출력이 아닙니다.",
  proofNote: "Berryon에서 생성",
  faqTitle: "MiniMax H3 질문",
  faqs: [
    [
      "Berryon에서 MiniMax H3를 생성할 수 있나요?",
      "예. 버튼은 MiniMax H3가 선택된 캔버스를 엽니다. MiniMax-H3-Max는 거기에 없습니다.",
    ],
    [
      "Hailuo 3는 MiniMax H3와 같나요?",
      "MiniMax의 2026년 7월 31일 연구 글이 공개하는 이름은 MiniMax H3이고, Hailuo 01과 Hailuo 02를 이전 세대로 적습니다. V2 생성 레퍼런스의 API 설명은 “MiniMax video generation V2 (Hailuo-03) API”이며 모델은 MiniMax-H3와 MiniMax-H3-Max입니다. 이 페이지의 제품 이름은 MiniMax H3입니다. Hailuo 3나 Hailuo 3.0을 따로 공개된 모델 id로 다루지 않습니다.",
    ],
    [
      "이것은 Hailuo 2.3인가요?",
      "아니요. V1 텍스트 영상 레퍼런스는 여전히 MiniMax-Hailuo-2.3과 MiniMax-Hailuo-02를 올립니다. 그 id는 V2 생성 레퍼런스에 없습니다. Berryon은 V1 Hailuo id로도 생성하지 않습니다.",
    ],
    [
      "길이와 크기는 어느 정도인가요?",
      "MiniMax-H3는 4–15초, 768P 또는 2K입니다. MiniMax-H3-Max는 5–15초, 480P 또는 768P이며 API는 2K를 지원하지 않는다고 적습니다.",
    ],
  ],
  relatedTitle: "Berryon의 다른 비디오 모델",
  related: [
    ["Kling 3.0", "/kling-3-0"],
    ["Veo 3.1", "/veo-3-1"],
    ["Seedance 1.5 Pro", "/seedance-1-5-pro"],
    ["Happy Horse", "/happy-horse"],
  ],
  sourcesTitle: "출처",
  sources: [
    "MiniMax · 비디오 생성 가이드",
    "MiniMax · 비디오 생성 작업 만들기 (V2)",
    "MiniMax H3 연구 글 · 2026년 7월 31일",
    "MiniMax · 텍스트 영상 (V1), 이전 Hailuo id용",
  ],
};

const copy = { en, "zh-CN": zh, ja, ko } as const satisfies Record<MarketingLocale, MinimaxH3Copy>;

export function getMinimaxH3Copy(locale: MarketingLocale) {
  const page = copy[locale];
  if (page.sources.length !== minimaxH3Sources.length) {
    throw new Error(`MiniMax H3 source labels out of sync for ${locale}`);
  }
  return page;
}
