import type { MarketingLocale } from "../../lib/i18n";

export const futureArtRunnerCopy = {
  en: {
    resumeSubmission: "Check previous submission",
    newDraftAfterSubmission: "Start a new draft",
    uncertainSubmission:
      "Your previous submission may still finish. Check it again to recover the result.",
    storageUnavailable:
      "Your browser could not save the submission. Allow site storage and try again.",
    unreadableSubmission:
      "The saved submission could not be read. Check your generation history before starting a new draft.",
    formats: { "1:1": "Square · 1:1", "3:4": "Portrait · 3:4", "16:9": "Landscape · 16:9" },
    removePhotoLabel: "Remove photo",
    briefLabel: "Creative brief",
    briefPlaceholder: "Describe the subject, composition and any words to include…",
    optionalPhotoLabel: "Reference photo (optional)",
  },
  "zh-CN": {
    resumeSubmission: "确认上次提交",
    newDraftAfterSubmission: "开始新草稿",
    uncertainSubmission: "上次提交可能仍在处理中。再次确认可找回结果。",
    storageUnavailable: "浏览器无法保存本次提交。请允许网站存储后重试。",
    unreadableSubmission: "无法读取上次提交。开始新草稿前请先查看生成记录。",
    formats: { "1:1": "方形 · 1:1", "3:4": "竖版 · 3:4", "16:9": "横版 · 16:9" },
    removePhotoLabel: "移除照片",
    briefLabel: "创作描述",
    briefPlaceholder: "描述主体、构图和需要出现的文字…",
    optionalPhotoLabel: "参考照片（选填）",
  },
  ja: {
    resumeSubmission: "前回の送信を確認",
    newDraftAfterSubmission: "新しい下書きを作成",
    uncertainSubmission:
      "前回の処理が完了する場合があります。もう一度確認すると結果を取得できます。",
    storageUnavailable:
      "送信内容を保存できませんでした。サイトのストレージを許可して、もう一度お試しください。",
    unreadableSubmission:
      "前回の送信内容を読み込めません。新しい下書きを作成する前に生成履歴を確認してください。",
    formats: { "1:1": "正方形 · 1:1", "3:4": "縦長 · 3:4", "16:9": "横長 · 16:9" },
    removePhotoLabel: "写真を外す",
    briefLabel: "制作内容",
    briefPlaceholder: "被写体、構図、入れたい文字を入力…",
    optionalPhotoLabel: "参考写真（任意）",
  },
  ko: {
    resumeSubmission: "이전 요청 확인",
    newDraftAfterSubmission: "새 초안 시작",
    uncertainSubmission:
      "이전 요청이 아직 처리 중일 수 있습니다. 다시 확인하면 결과를 가져올 수 있습니다.",
    storageUnavailable: "요청을 저장할 수 없습니다. 사이트 저장소를 허용한 후 다시 시도하세요.",
    unreadableSubmission:
      "저장한 요청을 읽을 수 없습니다. 새 초안을 시작하기 전에 생성 기록을 확인하세요.",
    formats: { "1:1": "정사각형 · 1:1", "3:4": "세로형 · 3:4", "16:9": "가로형 · 16:9" },
    removePhotoLabel: "사진 제거",
    briefLabel: "작품 설명",
    briefPlaceholder: "피사체, 구도, 넣고 싶은 문구를 설명하세요…",
    optionalPhotoLabel: "참고 사진 (선택)",
  },
} satisfies Record<
  MarketingLocale,
  {
    formats: Record<"1:1" | "3:4" | "16:9", string>;
    resumeSubmission: string;
    newDraftAfterSubmission: string;
    uncertainSubmission: string;
    storageUnavailable: string;
    unreadableSubmission: string;
    briefLabel: string;
    briefPlaceholder: string;
    removePhotoLabel: string;
    optionalPhotoLabel: string;
  }
>;
