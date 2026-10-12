import type { ModelProfile } from "./types";
import { videoSectionCopy } from "./video-sections";

export const videoProfiles: ModelProfile[] = [
  {
    slug: "veo-3-1",
    relatedSlugs: ["kling-3-0", "seedance-1-5-pro", "happy-horse"],
    name: "Veo 3.1",
    modelIds: ["veo-3.1-generate-preview", "veo-3.1-fast-generate-preview"],
    sources: [
      { title: "Google DeepMind · Veo 3.1", href: "https://deepmind.google/models/veo/" },
      { title: "Google · Veo generation guide", href: "https://ai.google.dev/gemini-api/docs/veo" },
      {
        title: "Veo 3 family · Model card",
        href: "https://storage.googleapis.com/deepmind-media/Model-Cards/Veo-3-Model-Card.pdf",
      },
      {
        title: "Veo 3 · Technical report",
        href: "https://storage.googleapis.com/deepmind-media/veo/Veo-3-Tech-Report.pdf",
      },
    ],
    copy: {
      en: {
        ...videoSectionCopy["veo-3-1"].en,
        headline: "Give a scene its movement—and its sound.",
        summary:
          "Veo 3.1 brings camera direction, ambient sound and dialogue into short text-to-video scenes. Berryon offers both Veo and Veo Fast; use the canvas for reference images.",
        capabilities: [
          {
            title: "Sound belongs to the scene",
            body: "Describe spoken lines, footsteps or an engine alongside the action. Veo generates audio with the video.",
          },
          {
            title: "Start from a visual idea",
            body: "Describe the subject, action and camera movement in text. Use the Berryon canvas for image references.",
          },
          {
            title: "Direct the shot",
            body: "Specify a close-up, tracking shot or changing focus to explore different ways of filming the same idea.",
          },
        ],
        limits:
          "Choose 4, 6 or 8 seconds in landscape or portrait. Keep complex actions clear and review the motion for consistency. Extending an existing scene is not available in this workflow.",
      },
      "zh-CN": {
        ...videoSectionCopy["veo-3-1"]["zh-CN"],
        headline: "让画面动起来，也让声音进入场景。",
        summary: "Veo 3.1 将运镜、环境声和对白融入短视频。Berryon 提供 Veo 与 Veo Fast 两个版本。",
        capabilities: [
          {
            title: "声音与动作一起生成",
            body: "描述对白、脚步声或发动机声，并写清相应动作，让声音成为场景的一部分。",
          },
          {
            title: "从文字开始",
            body: "用文字描述主体、动作和运镜；需要参考图时请进入 Berryon 画布。",
          },
          {
            title: "用镜头语言表达想法",
            body: "尝试特写、跟拍或焦点变化，探索同一个创意的不同拍摄方式。",
          },
        ],
        limits:
          "可选择 4、6、8 秒，以及横屏、竖屏。复杂动作请描述清楚，并检查运动是否连贯。此流程暂不支持延长已有场景。",
      },
      ja: {
        ...videoSectionCopy["veo-3-1"].ja,
        headline: "シーンに動きと音を。",
        summary:
          "Veo 3.1 はカメラワーク、環境音、会話を短い動画にまとめます。Berryon では Veo と Veo Fast を選べます。",
        capabilities: [
          {
            title: "動きと音を一緒に生成",
            body: "セリフや足音、エンジン音を動作とともに指定し、シーンに合う音声を生成します。",
          },
          {
            title: "画像から場面を作る",
            body: "被写体、動作、カメラの動きをテキストで指定します。参考画像は Berryon キャンバスで使います。",
          },
          {
            title: "撮り方を指定する",
            body: "クローズアップ、追従撮影、ピントの移動など、同じアイデアの異なる演出を試せます。",
          },
        ],
        limits:
          "4・6・8 秒と、横長・縦長を選べます。複雑な動きは明確に指示し、動作のつながりを確認してください。この制作フローでは既存シーンの延長はできません。",
      },
      ko: {
        ...videoSectionCopy["veo-3-1"].ko,
        headline: "장면에 움직임과 소리를 더하세요.",
        summary:
          "Veo 3.1은 카메라 움직임, 환경음, 대사를 짧은 영상으로 만듭니다. Berryon에서 Veo와 Veo Fast를 선택할 수 있습니다.",
        capabilities: [
          {
            title: "동작과 소리를 함께 생성",
            body: "대사, 발소리, 엔진 소리를 동작과 함께 설명해 장면에 맞는 오디오를 만드세요.",
          },
          {
            title: "이미지에서 시작",
            body: "텍스트로 피사체, 동작과 카메라 움직임을 설명하세요. 참고 이미지는 Berryon 캔버스에서 사용하세요.",
          },
          {
            title: "촬영 방식 지정",
            body: "클로즈업, 추적 촬영, 초점 이동으로 같은 아이디어를 다르게 연출해 보세요.",
          },
        ],
        limits:
          "4·6·8초와 가로·세로 화면을 선택할 수 있습니다. 복잡한 동작은 명확히 설명하고 움직임이 자연스럽게 이어지는지 확인하세요. 이 작업에서는 기존 장면을 연장할 수 없습니다.",
      },
    },
  },
  {
    slug: "kling-3-0",
    relatedSlugs: ["veo-3-1", "seedance-1-5-pro", "happy-horse"],
    name: "Kling 3.0 Pro",
    modelIds: ["kling-v3-pro"],
    sources: [
      {
        title: "Kling AI · VIDEO 3.0 model guide",
        href: "https://kling.ai/quickstart/klingai-video-3-model-user-guide",
      },
      {
        title: "Kling AI · 3.0 launch announcement",
        href: "https://www.prnewswire.com/news-releases/kling-ai-launches-3-0-model-ushering-in-an-era-where-everyone-can-be-a-director-302679944.html",
      },
    ],
    copy: {
      en: {
        ...videoSectionCopy["kling-3-0"].en,
        h1: "Real clips: court crossover, scooter orbit, citrus spray, ridge hike.",
        headline: "Real clips: court crossover, scooter orbit, citrus spray, ridge hike.",
        summary:
          "Berryon runs kling-v3-pro (Kling 3.0 Pro) as text-to-video, 3–15 seconds, in 16:9, 9:16, or 1:1. Image references stay on the canvas. These clips are real Berryon outputs: individual studies, not a benchmark.",
        capabilities: [
          {
            title: "3–15 second runs",
            body: "Berryon exposes every second from 3 through 15 for kling-v3-pro text-to-video. The four lead studies are 6s, 7s, 5s, and 6s.",
          },
          {
            title: "16:9, 9:16, or 1:1",
            body: "Those are the aspect ratios on this model. Every clip on this page is 16:9.",
          },
          {
            title: "Image references on the canvas",
            body: "This page accepts a text prompt only. Open the Berryon canvas when the shot needs an image reference.",
          },
        ],
        limits:
          "This page is text-to-video on registry id kling-v3-pro. Berryon exposes 3–15 seconds and 16:9, 9:16, or 1:1. It does not accept image uploads here, and it does not expose custom storyboards, element libraries, voice binding, or a resolution control. Use the Berryon canvas for image references.",
      },
      "zh-CN": {
        ...videoSectionCopy["kling-3-0"]["zh-CN"],
        h1: "真实成片：球场交叉步、滑板车环绕、柑橘喷溅、山脊徒步。",
        headline: "真实成片：球场交叉步、滑板车环绕、柑橘喷溅、山脊徒步。",
        summary:
          "Berryon 用 kling-v3-pro（Kling 3.0 Pro）做文生视频，时长 3–15 秒，比例为 16:9、9:16 或 1:1。参考图在画布中使用。这些片段是 Berryon 的真实输出，属于单次研究，不是基准测试。",
        capabilities: [
          {
            title: "时长 3–15 秒",
            body: "Berryon 为 kling-v3-pro 文生视频开放 3 到 15 秒的每一档。页面前四段分别是 6 秒、7 秒、5 秒和 6 秒。",
          },
          {
            title: "16:9、9:16 或 1:1",
            body: "这是该模型在 Berryon 上的画面比例。本页片段都是 16:9。",
          },
          {
            title: "参考图在画布",
            body: "此页只接受文字提示词。镜头需要参考图时，请到 Berryon 画布。",
          },
        ],
        limits:
          "此页用注册 ID kling-v3-pro 做文生视频。Berryon 开放 3–15 秒，以及 16:9、9:16 或 1:1。这里不接受图片上传，也不提供自定义分镜、主体库、音色绑定或分辨率控件。参考图请到 Berryon 画布。",
      },
      ja: {
        ...videoSectionCopy["kling-3-0"].ja,
        h1: "実写クリップ：コートのクロスオーバー、スクーター周回、柑橘の飛沫、尾根のハイク。",
        headline:
          "実写クリップ：コートのクロスオーバー、スクーター周回、柑橘の飛沫、尾根のハイク。",
        summary:
          "Berryon は kling-v3-pro（Kling 3.0 Pro）でテキストから動画を生成します。長さは 3〜15 秒、比率は 16:9・9:16・1:1 です。参照画像はキャンバスで使います。掲載クリップは Berryon の実出力で、個別の作例でありベンチマークではありません。",
        capabilities: [
          {
            title: "3〜15 秒",
            body: "Berryon の kling-v3-pro はテキストから 3〜15 秒を選べます。先頭の 4 本は 6 秒、7 秒、5 秒、6 秒です。",
          },
          {
            title: "16:9・9:16・1:1",
            body: "Berryon で選べる比率です。このページのクリップはすべて 16:9 です。",
          },
          {
            title: "参照画像はキャンバス",
            body: "このページはテキストのプロンプトだけを受け付けます。参照画像が必要なら Berryon キャンバスを開きます。",
          },
        ],
        limits:
          "このページは登録 ID kling-v3-pro のテキストから動画です。Berryon は 3〜15 秒と 16:9・9:16・1:1 を出しています。ここでは画像アップロード、カスタム絵コンテ、被写体ライブラリ、声の紐付け、解像度の選択はありません。参照画像は Berryon キャンバスで使います。",
      },
      ko: {
        ...videoSectionCopy["kling-3-0"].ko,
        h1: "실제 클립: 코트 크로스오버, 스쿠터 오빗, 시트러스 스프레이, 능선 하이킹.",
        headline: "실제 클립: 코트 크로스오버, 스쿠터 오빗, 시트러스 스프레이, 능선 하이킹.",
        summary:
          "Berryon은 kling-v3-pro(Kling 3.0 Pro)로 텍스트 투 비디오를 만듭니다. 길이는 3–15초, 화면 비율은 16:9·9:16·1:1입니다. 참고 이미지는 캔버스에서 사용합니다. 이 클립은 Berryon의 실제 출력이며 개별 연구이지 벤치마크가 아닙니다.",
        capabilities: [
          {
            title: "3–15초",
            body: "Berryon의 kling-v3-pro 텍스트 투 비디오는 3초부터 15초까지 선택할 수 있습니다. 앞의 네 편은 6초, 7초, 5초, 6초입니다.",
          },
          {
            title: "16:9·9:16·1:1",
            body: "Berryon에서 고를 수 있는 화면 비율입니다. 이 페이지의 클립은 모두 16:9입니다.",
          },
          {
            title: "참고 이미지는 캔버스",
            body: "이 페이지는 텍스트 프롬프트만 받습니다. 참고 이미지가 필요하면 Berryon 캔버스를 여세요.",
          },
        ],
        limits:
          "이 페이지는 레지스트리 ID kling-v3-pro의 텍스트 투 비디오입니다. Berryon은 3–15초와 16:9·9:16·1:1을 제공합니다. 여기서는 이미지 업로드, 사용자 지정 스토리보드, 피사체 라이브러리, 음색 연결, 해상도 선택을 제공하지 않습니다. 참고 이미지는 Berryon 캔버스에서 사용하세요.",
      },
    },
  },
  {
    slug: "seedance-1-5-pro",
    relatedSlugs: ["veo-3-1", "kling-3-0", "happy-horse"],
    name: "Seedance 1.5 Pro",
    modelIds: ["seedance-v1.5-pro"],
    sources: [
      {
        title: "ByteDance Seed · Seedance 1.5 Pro",
        href: "https://seed.bytedance.com/en/seedance1_5_pro",
      },
      { title: "Seedance 1.5 Pro · Technical report", href: "https://arxiv.org/abs/2512.13507" },
      {
        title: "ByteDance Seed · Launch announcement",
        href: "https://seed.bytedance.com/zh/blog/sound-and-vision-all-in-one-take-the-official-release-of-seedance-1-5-pro",
      },
    ],
    copy: {
      en: {
        ...videoSectionCopy["seedance-1-5-pro"].en,
        headline: "Let the voice carry the scene.",
        summary:
          "Seedance 1.5 Pro creates sound and video together, with an emphasis on spoken performance, camera direction and emotional continuity.",
        capabilities: [
          {
            title: "Dialogue with expression",
            body: "Write the speaker's lines and mood together. The model supports speech in multiple languages and some dialects.",
          },
          {
            title: "Camera movement with intent",
            body: "Describe a push-in, close-up or wider reveal to shape the scene's rhythm.",
          },
          {
            title: "A coherent atmosphere",
            body: "Combine action, background sound and music direction for a short ad, character moment or animated scene.",
          },
        ],
        limits:
          "Choose 4–12 seconds in landscape, portrait or square. Describe dialogue and sound in the prompt. Audio and video clips cannot be used as references for this model in Berryon.",
      },
      "zh-CN": {
        ...videoSectionCopy["seedance-1-5-pro"]["zh-CN"],
        headline: "让声音带着故事往前走。",
        summary: "Seedance 1.5 Pro 同时生成声音与画面，重点表现对白、运镜与情绪的延续。",
        capabilities: [
          {
            title: "让对白带上表情",
            body: "把人物台词和说话情绪一起写进提示词，支持多种语言及部分方言。",
          },
          { title: "用运镜安排节奏", body: "描述推进、特写或拉远揭晓，调整场景的观看节奏。" },
          {
            title: "让声画保持同一氛围",
            body: "组合动作、环境声和配乐方向，制作短广告、人物片段或动画场景。",
          },
        ],
        limits:
          "可选择 4–12 秒，以及横屏、竖屏、方形。请在提示词中描述对白与声音；Berryon 中的此模型暂不支持上传音频或视频作为参考。",
      },
      ja: {
        ...videoSectionCopy["seedance-1-5-pro"].ja,
        headline: "声で物語を前へ。",
        summary:
          "Seedance 1.5 Pro は音と映像を同時に生成し、会話、カメラワーク、感情のつながりを表現します。",
        capabilities: [
          {
            title: "感情を込めた会話",
            body: "セリフと話し方を一緒に指定。複数言語と一部の方言に対応します。",
          },
          {
            title: "カメラでリズムを作る",
            body: "寄り、クローズアップ、引きの演出を指定し、シーンのテンポを整えます。",
          },
          {
            title: "音と映像の雰囲気を統一",
            body: "動作、環境音、音楽の方向性を組み合わせ、短い広告や人物シーン、アニメーションを作れます。",
          },
        ],
        limits:
          "4〜12 秒と、横長・縦長・正方形を選べます。会話や音はプロンプトで指定してください。Berryon のこのモデルでは、音声や動画を参考素材として使えません。",
      },
      ko: {
        ...videoSectionCopy["seedance-1-5-pro"].ko,
        headline: "목소리로 이야기를 이어 가세요.",
        summary:
          "Seedance 1.5 Pro는 소리와 영상을 함께 생성하며 대사, 카메라 움직임, 감정의 흐름을 표현합니다.",
        capabilities: [
          {
            title: "감정이 담긴 대사",
            body: "인물의 대사와 말하는 감정을 함께 지정하세요. 여러 언어와 일부 방언을 지원합니다.",
          },
          {
            title: "카메라로 만드는 리듬",
            body: "다가가는 촬영, 클로즈업, 멀어지는 구도를 설명해 장면의 속도감을 조절하세요.",
          },
          {
            title: "소리와 화면의 분위기 통일",
            body: "동작, 환경음, 음악 방향을 조합해 짧은 광고, 인물 장면, 애니메이션을 만드세요.",
          },
        ],
        limits:
          "4~12초와 가로·세로·정사각형을 선택할 수 있습니다. 대사와 소리는 프롬프트로 설명하세요. Berryon의 이 모델에서는 오디오나 영상 파일을 참고 자료로 사용할 수 없습니다.",
      },
    },
  },
  {
    slug: "happy-horse",
    relatedSlugs: ["veo-3-1", "kling-3-0", "seedance-1-5-pro"],
    name: "HappyHorse 1.0",
    modelIds: ["happy-horse"],
    sources: [
      {
        title: "Alibaba Cloud · HappyHorse text-to-video",
        href: "https://www.alibabacloud.com/help/en/model-studio/happyhorse-text-to-video-api-reference",
      },
      {
        title: "Alibaba Cloud · HappyHorse video editing",
        href: "https://help.aliyun.com/en/model-studio/happyhorse-video-edit-api-reference",
      },
      {
        title: "Alibaba Cloud · Video model capabilities",
        href: "https://help.aliyun.com/en/model-studio/video-generate-edit-model/",
      },
      { title: "HappyHorse · Official site", href: "https://www.happyhorse.com/" },
    ],
    copy: {
      en: {
        ...videoSectionCopy["happy-horse"].en,
        headline: "Create a scene. Then reshape it.",
        summary:
          "Alibaba's HappyHorse 1.0 supports video generation and prompt-led editing, but this page is text-to-video. Use the Berryon canvas for reference images or existing-clip edits.",
        capabilities: [
          {
            title: "From prompt to movement",
            body: "Describe the subject and action to generate a short video in landscape, portrait or square formats.",
          },
          {
            title: "Keep references in view",
            body: "HappyHorse can use up to nine images, but reference inputs belong in the Berryon canvas for this page.",
          },
          {
            title: "Edit an existing clip",
            body: "HappyHorse can edit clips, but existing-clip edits and image references belong in the Berryon canvas.",
          },
        ],
        limits:
          "This page is text-to-video. Berryon offers HappyHorse 1.0 with 3–15 second generation in 720p or 1080p; use the Berryon canvas for video editing or reference inputs.",
      },
      "zh-CN": {
        ...videoSectionCopy["happy-horse"]["zh-CN"],
        headline: "生成一个场景，再重新塑造它。",
        summary:
          "阿里巴巴的 HappyHorse 1.0 支持视频生成和文字指令编辑，但此页是文生视频；参考图或已有视频编辑请在 Berryon 画布中完成。",
        capabilities: [
          { title: "从文字到动态画面", body: "描述主体与动作，生成横屏、竖屏或方形短视频。" },
          {
            title: "用文字确定方向",
            body: "此页用文字描述主体与场景；最多九张参考图请在 Berryon 画布中使用。",
          },
          {
            title: "编辑已有片段",
            body: "HappyHorse 可支持视频编辑，但已有片段编辑请进入 Berryon 画布。",
          },
        ],
        limits:
          "此页是文生视频。Berryon 提供 HappyHorse 1.0，支持 3–15 秒生成和 720p／1080p；已有视频编辑或参考图输入请在 Berryon 画布中完成。",
      },
      ja: {
        ...videoSectionCopy["happy-horse"].ja,
        headline: "シーンを作り、さらに作り変える。",
        summary:
          "Alibaba の HappyHorse 1.0 は動画生成とテキスト編集に対応しますが、このページはテキストから動画を生成します。参考画像や既存動画の編集は Berryon キャンバスで行います。",
        capabilities: [
          {
            title: "文章を動きに変える",
            body: "被写体と動作を説明し、横長・縦長・正方形の短い動画を生成します。",
          },
          {
            title: "参考画像で方向を決める",
            body: "このページはテキストで被写体やシーンを指定します。最大 9 枚の参考画像は Berryon キャンバスで使います。",
          },
          {
            title: "既存の動画を編集",
            body: "HappyHorse は動画編集に対応できますが、既存動画の編集や参考画像は Berryon キャンバスで使います。",
          },
        ],
        limits:
          "このページはテキストからの動画生成です。Berryon では HappyHorse 1.0 で 3〜15 秒、720p・1080p の動画を生成できます。既存動画の編集や参考画像は Berryon キャンバスで使います。",
      },
      ko: {
        ...videoSectionCopy["happy-horse"].ko,
        headline: "장면을 만들고, 다시 바꿔 보세요.",
        summary:
          "Alibaba의 HappyHorse 1.0은 영상 생성과 텍스트 지시 편집을 지원하지만 이 페이지는 텍스트 투 비디오입니다. 참고 이미지와 기존 영상 편집은 Berryon 캔버스에서 진행하세요.",
        capabilities: [
          {
            title: "텍스트를 움직임으로",
            body: "피사체와 동작을 설명해 가로·세로·정사각형의 짧은 영상을 생성하세요.",
          },
          {
            title: "참고 이미지로 방향 설정",
            body: "이 페이지는 텍스트로 피사체와 장면을 지정합니다. 최대 9장의 참고 이미지는 Berryon 캔버스에서 사용하세요.",
          },
          {
            title: "기존 영상 편집",
            body: "HappyHorse는 영상 편집을 지원할 수 있지만 기존 영상 편집과 참고 이미지는 Berryon 캔버스에서 진행하세요.",
          },
        ],
        limits:
          "이 페이지는 텍스트 투 비디오입니다. Berryon은 HappyHorse 1.0으로 3~15초, 720p·1080p 영상을 생성하며 기존 영상 편집과 참고 이미지는 Berryon 캔버스에서 진행하세요.",
      },
    },
  },
];
