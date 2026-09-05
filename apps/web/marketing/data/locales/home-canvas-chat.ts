import type { MarketingLocale } from "../../lib/i18n";

export type HomeCanvasMode = "agent" | "image" | "video";

type HomeCanvasTaskPreview = {
  title: string;
  status: string;
  prompt: string;
  media: { kind: "image"; src: string; alt: string } | { kind: "video"; src: string; alt: string };
};

export type HomeCanvasChatMessage =
  | { id: string; role: "user"; text: string }
  | { id: string; role: "assistant"; text: string }
  | ({ id: string; role: "task" } & HomeCanvasTaskPreview);

type HomeCanvasChatExample = {
  mode: HomeCanvasMode;
  messages: readonly HomeCanvasChatMessage[];
};

type HomeCanvasChatCopy = {
  panelTitle: string;
  panelSubtitle: string;
  closeLabel: string;
  modeLabel: string;
  historyLabel: string;
  nextMessageLabel: string;
  modes: readonly { id: HomeCanvasMode; label: string; hint: string }[];
  examples: readonly HomeCanvasChatExample[];
  mentionLabel: string;
  sendLabel: string;
  placeholder: string;
  composerHint: string;
  scrollToBottom: string;
};

export const homeCanvasChatCopy: Record<MarketingLocale, HomeCanvasChatCopy> = {
  en: {
    panelTitle: "One conversation",
    panelSubtitle: "Three ways to generate. Every result stays in the same history.",
    closeLabel: "Close chat",
    modeLabel: "View generation example",
    historyLabel: "Shared message history",
    nextMessageLabel: "Next message",
    modes: [
      {
        id: "agent",
        label: "Agent",
        hint: "Understands the goal and collaborates before generating",
      },
      { id: "image", label: "Image", hint: "Sends your message directly to the image model" },
      { id: "video", label: "Video", hint: "Sends your message directly to the video model" },
    ],
    examples: [
      {
        mode: "agent",
        messages: [
          {
            id: "agent-user",
            role: "user",
            text: "Create a launch image for this fragrance. Premium, but not too dark.",
          },
          {
            id: "agent-assistant",
            role: "assistant",
            text: "I’ll keep the bottle and start with a cleaner daylight setup. Then we can refine the lighting from the first result.",
          },
          {
            id: "agent-task",
            role: "task",
            title: "Image generation",
            status: "Succeeded",
            prompt:
              "Glass perfume bottle on black stone, clean studio daylight, premium product image.",
            media: {
              kind: "image",
              src: "/home-proof/perfume.webp",
              alt: "Glass perfume bottle on black stone",
            },
          },
        ],
      },
      {
        mode: "image",
        messages: [
          {
            id: "image-user",
            role: "user",
            text: "Matte black wireless mouse on a warm off-white sweep, three-quarter angle, no logo.",
          },
          {
            id: "image-task",
            role: "task",
            title: "Image generation",
            status: "Succeeded",
            prompt:
              "Matte black wireless mouse on a warm off-white seamless sweep, three-quarter angle, studio packshot, no logo.",
            media: {
              kind: "image",
              src: "/home-proof/mouse.webp",
              alt: "Matte black wireless mouse, studio packshot",
            },
          },
        ],
      },
      {
        mode: "video",
        messages: [
          {
            id: "video-user",
            role: "user",
            text: "Five-second botanical serum film. Slow push-in, subtle leaf parallax, controlled reflections.",
          },
          {
            id: "video-task",
            role: "task",
            title: "Video generation",
            status: "Succeeded",
            prompt:
              "Five-second botanical serum product film, slow cinematic push-in, subtle leaf parallax and controlled water reflections.",
            media: {
              kind: "video",
              src: "/spreads/real/cinematic-motion-test.mp4",
              alt: "Seedance 2.0 botanical serum motion test",
            },
          },
        ],
      },
    ],
    mentionLabel: "Mention a canvas image",
    sendLabel: "Send message",
    placeholder: "Describe the subject, setting, and style…",
    composerHint: "Shift+Enter for a new line",
    scrollToBottom: "Scroll to latest message",
  },
  "zh-CN": {
    panelTitle: "同一条对话",
    panelSubtitle: "三种生成方式，结果都留在同一条历史里。",
    closeLabel: "关闭对话",
    modeLabel: "查看生成方式示例",
    historyLabel: "共享消息历史",
    nextMessageLabel: "下一条消息",
    modes: [
      { id: "agent", label: "Agent", hint: "先理解目标并与你协作，再调用生成工具" },
      { id: "image", label: "生图", hint: "把当前消息直接交给图像模型" },
      { id: "video", label: "视频", hint: "把当前消息直接交给视频模型" },
    ],
    examples: [
      {
        mode: "agent",
        messages: [
          {
            id: "agent-user",
            role: "user",
            text: "帮我做一张这款香水的上新主图。高级一点，但别太暗。",
          },
          {
            id: "agent-assistant",
            role: "assistant",
            text: "我会保留瓶身主体，先用更干净的日光棚拍构图生成一版，再根据结果继续调灯光。",
          },
          {
            id: "agent-task",
            role: "task",
            title: "图片生成",
            status: "已完成",
            prompt: "黑石上的玻璃香水瓶，干净的棚拍日光，高级商品主图。",
            media: {
              kind: "image",
              src: "/home-proof/perfume.webp",
              alt: "黑石上的玻璃香水瓶",
            },
          },
        ],
      },
      {
        mode: "image",
        messages: [
          {
            id: "image-user",
            role: "user",
            text: "暖白无缝背景上的哑光黑无线鼠标，四分之三角度，棚拍商品图，无 logo。",
          },
          {
            id: "image-task",
            role: "task",
            title: "图片生成",
            status: "已完成",
            prompt: "暖白无缝背景上的哑光黑无线鼠标，四分之三角度，棚拍商品图，无 logo。",
            media: {
              kind: "image",
              src: "/home-proof/mouse.webp",
              alt: "哑光黑无线鼠标商品主图",
            },
          },
        ],
      },
      {
        mode: "video",
        messages: [
          {
            id: "video-user",
            role: "user",
            text: "5 秒植物精华瓶商品短片，镜头缓慢推近，叶片轻微视差，水面反光克制。",
          },
          {
            id: "video-task",
            role: "task",
            title: "视频生成",
            status: "已完成",
            prompt: "5 秒植物精华瓶商品短片，镜头缓慢推近，叶片轻微视差，水面反光克制。",
            media: {
              kind: "video",
              src: "/spreads/real/cinematic-motion-test.mp4",
              alt: "Seedance 2.0 植物精华瓶运动测试",
            },
          },
        ],
      },
    ],
    mentionLabel: "引用画布上的图",
    sendLabel: "发送消息",
    placeholder: "描述主体、场景和风格…",
    composerHint: "Shift+Enter 换行",
    scrollToBottom: "滚到最新消息",
  },
  ja: {
    panelTitle: "ひとつの会話",
    panelSubtitle: "3つの生成方法。結果は同じ履歴に残ります。",
    closeLabel: "チャットを閉じる",
    modeLabel: "生成方法の例を見る",
    historyLabel: "共有メッセージ履歴",
    nextMessageLabel: "次のメッセージ",
    modes: [
      { id: "agent", label: "Agent", hint: "目的を理解し、相談してから生成する" },
      { id: "image", label: "画像", hint: "現在のメッセージを画像モデルへ直接送る" },
      { id: "video", label: "動画", hint: "現在のメッセージを動画モデルへ直接送る" },
    ],
    examples: [
      {
        mode: "agent",
        messages: [
          {
            id: "agent-user",
            role: "user",
            text: "この香水の発売用画像を作って。高級感は欲しいけど、暗すぎないように。",
          },
          {
            id: "agent-assistant",
            role: "assistant",
            text: "ボトルは保ち、まず明るく整理したスタジオ昼光で生成します。その結果から照明を調整できます。",
          },
          {
            id: "agent-task",
            role: "task",
            title: "画像生成",
            status: "完了",
            prompt: "黒い石の上のガラス香水瓶。明るく整理したスタジオ昼光、高級な商品写真。",
            media: {
              kind: "image",
              src: "/home-proof/perfume.webp",
              alt: "黒い石の上の香水瓶",
            },
          },
        ],
      },
      {
        mode: "image",
        messages: [
          {
            id: "image-user",
            role: "user",
            text: "暖かいオフホワイト背景のマットブラックマウス。斜め前の商品写真、ロゴなし。",
          },
          {
            id: "image-task",
            role: "task",
            title: "画像生成",
            status: "完了",
            prompt: "暖かいオフホワイト背景のマットブラックマウス。斜め前の商品写真、ロゴなし。",
            media: {
              kind: "image",
              src: "/home-proof/mouse.webp",
              alt: "マットブラックのワイヤレスマウス商品写真",
            },
          },
        ],
      },
      {
        mode: "video",
        messages: [
          {
            id: "video-user",
            role: "user",
            text: "5秒のセラム商品映像。ゆっくり寄り、葉の軽い視差、抑えた水面反射。",
          },
          {
            id: "video-task",
            role: "task",
            title: "動画生成",
            status: "完了",
            prompt: "5秒のセラム商品映像。ゆっくり寄るカメラ、葉の軽い視差、抑えた水面反射。",
            media: {
              kind: "video",
              src: "/spreads/real/cinematic-motion-test.mp4",
              alt: "Seedance 2.0 ボタニカルセラムのモーションテスト",
            },
          },
        ],
      },
    ],
    mentionLabel: "キャンバスの画像を言及",
    sendLabel: "メッセージを送信",
    placeholder: "被写体、場面、スタイルを書いて…",
    composerHint: "Shift+Enter で改行",
    scrollToBottom: "最新のメッセージへ",
  },
  ko: {
    panelTitle: "하나의 대화",
    panelSubtitle: "세 가지 생성 방식, 모든 결과는 같은 기록에 남습니다.",
    closeLabel: "채팅 닫기",
    modeLabel: "생성 방식 예시 보기",
    historyLabel: "공유 메시지 기록",
    nextMessageLabel: "다음 메시지",
    modes: [
      { id: "agent", label: "Agent", hint: "목표를 이해하고 대화한 뒤 생성합니다" },
      { id: "image", label: "이미지", hint: "현재 메시지를 이미지 모델에 바로 보냅니다" },
      { id: "video", label: "영상", hint: "현재 메시지를 영상 모델에 바로 보냅니다" },
    ],
    examples: [
      {
        mode: "agent",
        messages: [
          {
            id: "agent-user",
            role: "user",
            text: "이 향수의 출시 이미지를 만들어 줘. 고급스럽지만 너무 어둡지는 않게.",
          },
          {
            id: "agent-assistant",
            role: "assistant",
            text: "보틀은 유지하고 더 깨끗한 스튜디오 자연광으로 먼저 생성하겠습니다. 결과를 보고 조명을 조정할 수 있어요.",
          },
          {
            id: "agent-task",
            role: "task",
            title: "이미지 생성",
            status: "완료",
            prompt: "검은 돌 위 유리 향수병, 깨끗한 스튜디오 자연광, 고급 제품 이미지.",
            media: {
              kind: "image",
              src: "/home-proof/perfume.webp",
              alt: "검은 돌 위 향수병",
            },
          },
        ],
      },
      {
        mode: "image",
        messages: [
          {
            id: "image-user",
            role: "user",
            text: "따뜻한 오프화이트 배경의 매트 블랙 무선 마우스, 사선 상품 사진, 로고 없음.",
          },
          {
            id: "image-task",
            role: "task",
            title: "이미지 생성",
            status: "완료",
            prompt: "따뜻한 오프화이트 배경의 매트 블랙 무선 마우스, 사선 상품 사진, 로고 없음.",
            media: {
              kind: "image",
              src: "/home-proof/mouse.webp",
              alt: "매트 블랙 무선 마우스 제품 컷",
            },
          },
        ],
      },
      {
        mode: "video",
        messages: [
          {
            id: "video-user",
            role: "user",
            text: "5초 세럼 제품 영상. 느린 푸시인, 잎의 가벼운 시차, 절제된 물 반사.",
          },
          {
            id: "video-task",
            role: "task",
            title: "영상 생성",
            status: "완료",
            prompt: "5초 세럼 제품 영상, 느린 시네마틱 푸시인, 잎의 가벼운 시차와 절제된 물 반사.",
            media: {
              kind: "video",
              src: "/spreads/real/cinematic-motion-test.mp4",
              alt: "Seedance 2.0 보태니컬 세럼 모션 테스트",
            },
          },
        ],
      },
    ],
    mentionLabel: "캔버스 이미지 언급",
    sendLabel: "메시지 보내기",
    placeholder: "피사체, 장면, 스타일을 적어 주세요…",
    composerHint: "Shift+Enter로 줄바꿈",
    scrollToBottom: "최신 메시지로",
  },
};
