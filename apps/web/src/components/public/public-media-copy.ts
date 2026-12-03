import type { MarketingLocale } from "../../../marketing/lib/i18n";

export type PublicMediaUiCopy = {
  addAudio: string;
  addImage: string;
  addImages: string;
  addVideo: string;
  audioLabel: string;
  budgetExceeded: string;
  clipLengthInvalid: string;
  creditsUnit: string;
  dropOrClick: string;
  dropReferencesHint: string;
  imageLabel: string;
  insertMentionHint: string;
  needFirstFrame: string;
  needPrompt: string;
  needReference: string;
  needRequiredPhotos: string;
  optional: string;
  pasteSupported: string;
  pauseAudio: string;
  playAudio: string;
  remove: string;
  replace: string;
  slotsFull: string;
  swapFrames: string;
  unsupportedFileType: string;
  uploading: string;
  uploadingWait: string;
  videoLabel: string;
};

export const publicMediaUiCopy: Record<MarketingLocale, PublicMediaUiCopy> = {
  en: {
    addAudio: "Audio",
    addImage: "Image",
    addImages: "Add images",
    addVideo: "Video",
    audioLabel: "Audio",
    budgetExceeded: "Total duration exceeds 30s limit.",
    clipLengthInvalid: "Each clip must be 2–30s and each media type at most 30s total.",
    creditsUnit: "credits",
    dropOrClick: "Drop or click",
    dropReferencesHint: "Drop files, paste, or pick below",
    imageLabel: "Images",
    insertMentionHint: "Click any @tag to insert it into your prompt.",
    needFirstFrame: "Upload a first frame image to generate.",
    needPrompt: "Enter a prompt to generate.",
    needReference: "Add at least one reference image, video, or audio clip.",
    needRequiredPhotos: "Upload the required reference photo(s) to continue.",
    optional: "Optional",
    pasteSupported: "Drop, click, or paste",
    pauseAudio: "Pause audio preview",
    playAudio: "Play audio preview",
    remove: "Remove",
    replace: "Replace",
    slotsFull: "Maximum references added",
    swapFrames: "Swap first and last frames",
    unsupportedFileType: "Unsupported file type.",
    uploading: "Uploading…",
    uploadingWait: "Wait for media uploads to finish.",
    videoLabel: "Videos",
  },
  "zh-CN": {
    addAudio: "音频",
    addImage: "图片",
    addImages: "添加图片",
    addVideo: "视频",
    audioLabel: "音频",
    budgetExceeded: "同类素材累计时长超过 30 秒上限。",
    clipLengthInvalid: "单段素材需为 2–30 秒，同类累计不超过 30 秒。",
    creditsUnit: "积分",
    dropOrClick: "拖拽或点击",
    dropReferencesHint: "拖入素材、粘贴或从下方选择",
    imageLabel: "图片",
    insertMentionHint: "点击任意 @标签 可直接插入提示词光标处。",
    needFirstFrame: "请先上传首帧图片后再生成。",
    needPrompt: "请先填写提示词。",
    needReference: "请至少上传 1 个参考图片、视频或音频。",
    needRequiredPhotos: "请先上传所需参考图。",
    optional: "可选",
    pasteSupported: "支持拖拽、点击或粘贴",
    pauseAudio: "暂停试听",
    playAudio: "试听音频",
    remove: "移除",
    replace: "替换",
    slotsFull: "参考素材已达上限",
    swapFrames: "互换首尾帧",
    unsupportedFileType: "不支持的文件类型。",
    uploading: "上传中…",
    uploadingWait: "请等待素材上传完成。",
    videoLabel: "视频",
  },
  ja: {
    addAudio: "音声",
    addImage: "画像",
    addImages: "画像を追加",
    addVideo: "動画",
    audioLabel: "音声",
    budgetExceeded: "合計時間が30秒の上限を超えています。",
    clipLengthInvalid: "各クリップは2〜30秒、種類ごとの合計は30秒以内にしてください。",
    creditsUnit: "クレジット",
    dropOrClick: "ドロップ / 選択",
    dropReferencesHint: "ドロップ・貼り付け・下から選択",
    imageLabel: "画像",
    insertMentionHint: "@タグをクリックするとプロンプトに挿入されます。",
    needFirstFrame: "生成するには最初のフレーム画像をアップロードしてください。",
    needPrompt: "プロンプトを入力してください。",
    needReference: "参照画像・動画・音声のいずれかを1つ以上追加してください。",
    needRequiredPhotos: "必要な参照画像をアップロードしてください。",
    optional: "任意",
    pasteSupported: "ドロップ・選択・貼り付け対応",
    pauseAudio: "音声を一時停止",
    playAudio: "音声を再生",
    remove: "削除",
    replace: "差し替え",
    slotsFull: "上限に達しました",
    swapFrames: "最初と最後のフレームを入れ替える",
    unsupportedFileType: "非対応のファイル形式です。",
    uploading: "アップロード中…",
    uploadingWait: "アップロード完了をお待ちください。",
    videoLabel: "動画",
  },
  ko: {
    addAudio: "오디오",
    addImage: "이미지",
    addImages: "이미지 추가",
    addVideo: "동영상",
    audioLabel: "오디오",
    budgetExceeded: "총 길이가 30초 제한을 초과했습니다.",
    clipLengthInvalid: "각 클립은 2–30초, 유형별 합계는 최대 30초여야 합니다.",
    creditsUnit: "크레딧",
    dropOrClick: "드롭 또는 클릭",
    dropReferencesHint: "파일 드롭, 붙여넣기 또는 아래에서 선택",
    imageLabel: "이미지",
    insertMentionHint: "@태그를 클릭하면 프롬프트에 바로 삽입됩니다.",
    needFirstFrame: "생성하려면 첫 프레임 이미지를 업로드하세요.",
    needPrompt: "프롬프트를 입력하세요.",
    needReference: "참고 이미지, 동영상 또는 오디오를 하나 이상 추가하세요.",
    needRequiredPhotos: "필수 참고 이미지를 업로드하세요.",
    optional: "선택",
    pasteSupported: "드롭, 클릭 또는 붙여넣기",
    pauseAudio: "오디오 일시정지",
    playAudio: "오디오 미리듣기",
    remove: "제거",
    replace: "교체",
    slotsFull: "최대 개수에 도달했습니다",
    swapFrames: "첫 프레임과 마지막 프레임 바꾸기",
    unsupportedFileType: "지원하지 않는 파일 형식입니다.",
    uploading: "업로드 중…",
    uploadingWait: "미디어 업로드가 끝날 때까지 기다려 주세요.",
    videoLabel: "동영상",
  },
};
