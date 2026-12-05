import type { MarketingLocale } from "../../lib/i18n";

export const thumbnailAssets = {
  en: "/ai-thumbnail-generator/photo-04-conversation-cover.webp",
  "zh-CN": "/ai-thumbnail-generator/photo-04-conversation-cover-zh-CN.webp",
  ja: "/ai-thumbnail-generator/photo-04-conversation-cover-ja.webp",
  ko: "/ai-thumbnail-generator/photo-04-conversation-cover-ko.webp",
} satisfies Record<MarketingLocale, string>;

export const thumbnailCopy = {
  en: {
    title: "AI Thumbnail Generator",
    description:
      "Turn your photo and video idea into a cover. Choose a visual direction, then recompose the cover you like for another format.",
    preview: "WORKING PREVIEW",
    start: "Design my cover",
    topic: "What is your video about?",
    placeholder: "A week with a pocket gaming console. Honest review, playful but not clickbait.",
    headline: "Headline on the cover (optional)",
    headlineHint:
      "Use a short phrase. Leave blank for no added text. Check spelling in the generated image.",
    style: "Visual direction",
    styles: {
      playful: "Playful brush lettering",
      calligraphy: "Atmospheric calligraphy",
      bold: "Oversized photo poster",
      editorial: "Lifestyle editorial",
      outlined: "Outlined creator",
      photographic: "Quiet photo magazine",
    },
    format: "Cover format",
    formats: {
      "16:9": "YouTube / Bilibili · landscape 16:9",
      "3:4": "Xiaohongshu · portrait 3:4",
      "9:16": "Instagram Reels / Shorts · vertical 9:16",
    },
    formatNote:
      "Composition presets, not platform-certified exports. Check the current crop, pixel dimensions and file limit before publishing. No automatic posting.",
    cost: "Estimated credits for one image:",
    costUnavailable: "Quote unavailable. Please try again later.",
    paymentNote:
      "Selecting a style or format is free. Each Generate click submits one paid image task, including adaptations.",
    plans: "View subscription plans",
    adapt: "Use this cover for another format",
    adapting: "Adapting your selected cover",
    adaptNote:
      "Choose the next format below, then generate. The selected cover is the reference; its subject, headline and style should remain consistent. Each adaptation is a separate paid image.",
    reset: "Start with a new photo",
  },
  "zh-CN": {
    title: "AI 视频封面生成器",
    description:
      "把你的原图和视频想法变成封面。选一种视觉风格，生成满意的主封面，再为其他版式重新构图。",
    preview: "功能预览",
    start: "设计我的封面",
    topic: "这期视频讲什么？",
    placeholder: "体验掌机一周：真实评测，有趣但不夸张，不要标题党。",
    headline: "封面上的标题（可选）",
    headlineHint: "建议用简短的一句话；留空则不加文字。生成后请检查文字拼写。",
    style: "视觉风格",
    styles: {
      playful: "彩色手绘大字",
      calligraphy: "中文手写氛围",
      bold: "巨字摄影海报",
      editorial: "横版生活杂志",
      outlined: "描边人物教程",
      photographic: "留白摄影杂志",
    },
    format: "封面版式",
    formats: {
      "16:9": "YouTube / B 站 · 横版 16:9",
      "3:4": "小红书 · 竖版 3:4",
      "9:16": "Instagram Reels / Shorts · 竖版 9:16",
    },
    formatNote:
      "这里提供构图预设，并非平台认证导出。发布前请核对平台当前的裁切、像素尺寸与文件大小限制；不会自动发布。",
    cost: "生成一张预计消耗积分：",
    costUnavailable: "暂时无法获取报价，请稍后重试。",
    paymentNote: "选择风格和版式免费。每次点击生成会提交一张付费图片任务，尺寸适配也单独计费。",
    plans: "查看订阅方案",
    adapt: "用这张封面适配其他版式",
    adapting: "正在适配你选中的主封面",
    adaptNote:
      "在下方选择新比例，再点击生成。以选中的封面为参考，尽量保持人物、标题和风格一致；每次适配独立计费。",
    reset: "换一张原图重新开始",
  },
  ja: {
    title: "AIサムネイル生成ツール",
    description:
      "写真と動画のアイデアからカバーを作成。スタイルを選び、気に入ったカバーを別の縦横比に再構成できます。",
    preview: "機能プレビュー",
    start: "カバーを作る",
    topic: "動画のテーマは？",
    placeholder: "携帯ゲーム機を1週間使った率直なレビュー。楽しく、過剰な煽りは避けたい。",
    headline: "カバーの見出し（任意）",
    headlineHint:
      "短いフレーズがおすすめです。空欄なら文字を追加しません。生成後に表記を確認してください。",
    style: "ビジュアルスタイル",
    styles: {
      playful: "カラフルな筆文字",
      calligraphy: "情緒ある手書き文字",
      bold: "大きな文字の写真ポスター",
      editorial: "横長のライフスタイル誌面",
      outlined: "人物の白い縁取り",
      photographic: "余白のある写真誌面",
    },
    format: "カバーの形式",
    formats: {
      "16:9": "YouTube / Bilibili · 横長16:9",
      "3:4": "小紅書 · 縦長3:4",
      "9:16": "Instagram Reels / Shorts · 縦長9:16",
    },
    formatNote:
      "構図のプリセットであり、各サービス認証済みの書き出しではありません。投稿前に現在のトリミング・寸法・容量制限を確認してください。自動投稿はしません。",
    cost: "画像1枚の推定クレジット：",
    costUnavailable: "見積もりを取得できません。後でもう一度お試しください。",
    paymentNote:
      "スタイルと形式の選択は無料です。生成ボタンを押すたび、再構成も含めて画像1枚分の有料タスクを送信します。",
    plans: "サブスクリプションを見る",
    adapt: "このカバーを別の形式にする",
    adapting: "選択したカバーを再構成",
    adaptNote:
      "次の縦横比を選んで生成してください。選択したカバーを参照し、被写体・見出し・スタイルの一貫性を目指します。再構成ごとに課金されます。",
    reset: "新しい写真から始める",
  },
  ko: {
    title: "AI 썸네일 생성기",
    description:
      "사진과 영상 아이디어로 커버를 만드세요. 스타일을 선택하고 마음에 드는 커버를 다른 비율로 다시 구성할 수 있어요.",
    preview: "기능 미리보기",
    start: "커버 만들기",
    topic: "영상은 어떤 내용인가요?",
    placeholder:
      "휴대용 게임기를 일주일 사용한 솔직한 리뷰. 재미있지만 과장이나 낚시성 표현은 피해주세요.",
    headline: "커버 제목 (선택)",
    headlineHint:
      "짧은 문구를 권장해요. 비워두면 글자를 추가하지 않아요. 생성 후 맞춤법을 확인하세요.",
    style: "비주얼 스타일",
    styles: {
      playful: "컬러 브러시 레터링",
      calligraphy: "감성 손글씨",
      bold: "대형 글자 사진 포스터",
      editorial: "가로 라이프스타일 매거진",
      outlined: "인물 테두리 튜토리얼",
      photographic: "여백 사진 매거진",
    },
    format: "커버 형식",
    formats: {
      "16:9": "YouTube / Bilibili · 가로 16:9",
      "3:4": "샤오홍슈 · 세로 3:4",
      "9:16": "Instagram Reels / Shorts · 세로 9:16",
    },
    formatNote:
      "구도 프리셋이며 플랫폼 인증 내보내기가 아니에요. 게시 전 현재 자르기 영역, 픽셀 크기와 파일 용량 제한을 확인하세요. 자동 게시하지 않아요.",
    cost: "이미지 한 장의 예상 크레딧:",
    costUnavailable: "견적을 불러올 수 없어요. 잠시 후 다시 시도하세요.",
    paymentNote:
      "스타일과 형식 선택은 무료예요. 생성 버튼을 누를 때마다 비율 변경을 포함한 이미지 한 장의 유료 작업이 제출돼요.",
    plans: "구독 요금제 보기",
    adapt: "이 커버를 다른 형식으로 만들기",
    adapting: "선택한 커버 재구성 중",
    adaptNote:
      "새 비율을 선택하고 생성하세요. 선택한 커버를 참고하여 인물, 제목, 스타일의 일관성을 유지하도록 구성해요. 재구성마다 별도로 청구돼요.",
    reset: "새 사진으로 다시 시작",
  },
} satisfies Record<MarketingLocale, object>;
