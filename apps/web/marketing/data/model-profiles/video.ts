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
        h1: "Real clips: platform violin, coast drone, ramen pour, alley bike.",
        headline: "Real clips: platform violin, coast drone, ramen pour, alley bike.",
        summary:
          "Berryon runs veo-3.1-generate-preview and veo-3.1-fast-generate-preview as text-to-video, 4, 6, or 8 seconds, in 16:9 or 9:16. Image references stay on the canvas. These clips are real Berryon outputs: individual studies, not a benchmark.",
        seoDescription:
          "Generate 4s, 6s, or 8s text-to-video in 16:9 or 9:16 with Veo 3.1 Quality and Fast on Berryon. Inspect real Berryon clips; use canvas for image inputs.",
        capabilities: [
          {
            title: "4, 6, or 8 seconds",
            body: "Both Veo models expose 4, 6, and 8 seconds. The four lead studies are 6s, 8s, 4s, and 6s.",
          },
          {
            title: "Quality and Fast",
            body: "veo-3.1-generate-preview is the quality model. veo-3.1-fast-generate-preview is the fast model. The ramen pour is fast; the violin, coast, and alley leads are quality.",
          },
          {
            title: "16:9 or 9:16",
            body: "Those are the aspect ratios on these models. Every clip on this page is 16:9. This page accepts a text prompt only.",
          },
        ],
        limits:
          "This page is text-to-video on registry ids veo-3.1-generate-preview and veo-3.1-fast-generate-preview. Berryon exposes 4, 6, or 8 seconds and 16:9 or 9:16. It does not accept image uploads here, and it does not expose a resolution control. Use the Berryon canvas for image references.",
      },
      "zh-CN": {
        ...videoSectionCopy["veo-3-1"]["zh-CN"],
        h1: "真实成片：地铁小提琴、海岸航拍、拉面浇汤、雨巷骑行。",
        headline: "真实成片：地铁小提琴、海岸航拍、拉面浇汤、雨巷骑行。",
        summary:
          "Berryon 用 veo-3.1-generate-preview 和 veo-3.1-fast-generate-preview 做文生视频，时长为 4、6 或 8 秒，比例为 16:9 或 9:16。参考图在画布中使用。这些片段是 Berryon 的真实输出，属于单次研究，不是基准测试。",
        seoDescription:
          "在 Berryon 使用 Veo 3.1 质量档与快速档做文生视频，支持 4、6、8 秒及 16:9 / 9:16 比例，查看真实成片并在画布中使用参考图。",
        capabilities: [
          {
            title: "时长 4、6 或 8 秒",
            body: "两个 Veo 模型都开放 4、6、8 秒。页面前四段分别是 6 秒、8 秒、4 秒和 6 秒。",
          },
          {
            title: "质量档与快速档",
            body: "veo-3.1-generate-preview 是质量档。veo-3.1-fast-generate-preview 是快速档。拉面浇汤是快速档，小提琴、海岸和雨巷三段是质量档。",
          },
          {
            title: "16:9 或 9:16",
            body: "这是这两个模型在 Berryon 上的画面比例。本页片段都是 16:9。此页只接受文字提示词。",
          },
        ],
        limits:
          "此页用注册 ID veo-3.1-generate-preview 和 veo-3.1-fast-generate-preview 做文生视频。Berryon 开放 4、6 或 8 秒，以及 16:9 或 9:16。这里不接受图片上传，也不提供分辨率控件。参考图请到 Berryon 画布。",
      },
      ja: {
        ...videoSectionCopy["veo-3-1"].ja,
        h1: "実写クリップ：駅のバイオリン、海岸ドローン、ラーメン注ぎ、雨の路地バイク。",
        headline: "実写クリップ：駅のバイオリン、海岸ドローン、ラーメン注ぎ、雨の路地バイク。",
        summary:
          "Berryon は veo-3.1-generate-preview と veo-3.1-fast-generate-preview でテキストから動画を生成します。長さは 4・6・8 秒、比率は 16:9 または 9:16 です。参照画像はキャンバスで使います。掲載クリップは Berryon の実出力で、個別の作例でありベンチマークではありません。",
        seoDescription:
          "Berryon で Veo 3.1（品質・Fast）のテキスト動画生成。4・6・8 秒、16:9／9:16 に対応。実出力クリップを確認でき、参照画像はキャンバスで使えます。",
        capabilities: [
          {
            title: "4・6・8 秒",
            body: "両方の Veo モデルは 4・6・8 秒を選べます。先頭の 4 本は 6 秒、8 秒、4 秒、6 秒です。",
          },
          {
            title: "品質と Fast",
            body: "veo-3.1-generate-preview は品質モデルです。veo-3.1-fast-generate-preview は Fast です。ラーメン注ぎが Fast で、バイオリン、海岸、路地の 3 本は品質です。",
          },
          {
            title: "16:9 または 9:16",
            body: "Berryon で選べる比率です。このページのクリップはすべて 16:9 です。このページはテキストのプロンプトだけを受け付けます。",
          },
        ],
        limits:
          "このページは登録 ID veo-3.1-generate-preview と veo-3.1-fast-generate-preview のテキストから動画です。Berryon は 4・6・8 秒と 16:9 または 9:16 を出しています。ここでは画像アップロードも解像度の選択もありません。参照画像は Berryon キャンバスで使います。",
      },
      ko: {
        ...videoSectionCopy["veo-3-1"].ko,
        h1: "실제 클립: 지하철 바이올린, 해변 드론, 라멘 붓기, 빗골목 자전거.",
        headline: "실제 클립: 지하철 바이올린, 해변 드론, 라멘 붓기, 빗골목 자전거.",
        summary:
          "Berryon은 veo-3.1-generate-preview와 veo-3.1-fast-generate-preview로 텍스트 투 비디오를 만듭니다. 길이는 4·6·8초, 화면 비율은 16:9 또는 9:16입니다. 참고 이미지는 캔버스에서 사용합니다. 이 클립은 Berryon의 실제 출력이며 개별 연구이지 벤치마크가 아닙니다.",
        seoDescription:
          "Berryon에서 Veo 3.1 품질·Fast 모델로 4·6·8초 16:9/9:16 텍스트 영상을 생성하세요. 실제 출력 클립을 확인하고 참고 이미지는 캔버스에서 사용합니다.",
        capabilities: [
          {
            title: "4·6·8초",
            body: "두 Veo 모델 모두 4·6·8초를 제공합니다. 앞의 네 편은 6초, 8초, 4초, 6초입니다.",
          },
          {
            title: "품질과 Fast",
            body: "veo-3.1-generate-preview는 품질 모델입니다. veo-3.1-fast-generate-preview는 Fast입니다. 라멘 붓기가 Fast이고, 바이올린·해변·골목 세 편은 품질입니다.",
          },
          {
            title: "16:9 또는 9:16",
            body: "Berryon에서 고를 수 있는 화면 비율입니다. 이 페이지의 클립은 모두 16:9입니다. 이 페이지는 텍스트 프롬프트만 받습니다.",
          },
        ],
        limits:
          "이 페이지는 레지스트리 ID veo-3.1-generate-preview와 veo-3.1-fast-generate-preview의 텍스트 투 비디오입니다. Berryon은 4·6·8초와 16:9 또는 9:16을 제공합니다. 여기서는 이미지 업로드와 해상도 선택을 제공하지 않습니다. 참고 이미지는 Berryon 캔버스에서 사용하세요.",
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
        seoDescription:
          "Generate 3–15s text-to-video in 16:9, 9:16, or 1:1 with Kling 3.0 Pro (kling-v3-pro) on Berryon. Watch real Berryon clips; use canvas for image inputs.",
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
        seoDescription:
          "Seedance 1.5 Pro 音画同步 AI 视频生成模型：支持 4–12 秒横屏、竖屏与方形输出，兼顾多语种对白表现、运镜节奏与情绪延续。",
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
        seoDescription:
          "Seedance 1.5 Pro は音声と映像を同時に生成する AI 動画モデル。4〜12 秒・横長／縦長／正方形に対応し、会話やカメラワーク、感情表現を自然に描きます。",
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
        h1: "Happy Horse AI video generator (HappyHorse)",
        headline: "Happy Horse AI video generator (HappyHorse)",
        summary:
          "Happy Horse AI (HappyHorse) is Alibaba's Happy Horse 1.0 AI video model. AI video generation on this page is text-to-video, 3–15 seconds, at 720p or 1080p.",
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
        h1: "Happy Horse AI 视频生成器（HappyHorse）",
        headline: "Happy Horse AI 视频生成器（HappyHorse）",
        summary:
          "Happy Horse AI（HappyHorse）是阿里巴巴的 Happy Horse 1.0 AI 视频模型。本页的 AI 视频生成是文生视频，3–15 秒，720p 或 1080p。",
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
        h1: "Happy Horse AI 動画生成（HappyHorse）",
        headline: "Happy Horse AI 動画生成（HappyHorse）",
        summary:
          "Happy Horse AI（HappyHorse）は Alibaba の Happy Horse 1.0 AI 動画モデルです。このページの AI 動画生成はテキストからで、3〜15 秒、720p または 1080p です。",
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
        h1: "Happy Horse AI 영상 생성기 (HappyHorse)",
        headline: "Happy Horse AI 영상 생성기 (HappyHorse)",
        summary:
          "Happy Horse AI(HappyHorse)는 Alibaba의 Happy Horse 1.0 AI 영상 모델입니다. 이 페이지의 AI 영상 생성은 텍스트 투 비디오이며, 3–15초, 720p 또는 1080p입니다.",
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
