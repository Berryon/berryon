import type { MarketingLocale } from "../../lib/i18n";

type LayerizeUploadCopy = {
  original: string;
  remove: string;
  selectedAlt: string;
  replace: string;
  drop: string;
  formats: string;
  local: string;
  automatic: string;
};

export const layerizeUploadCopy: Record<MarketingLocale, LayerizeUploadCopy> = {
  en: {
    original: "Original image",
    remove: "Remove selected image",
    selectedAlt: "Selected source for layer separation",
    replace: "Drop or click to replace",
    drop: "Drop an image here",
    formats: "Or click to browse. PNG, JPG, and WebP up to 20 MB.",
    local: "Your image stays local until you start the split.",
    automatic: "Automatic layer count",
  },
  "zh-CN": {
    original: "原始图片",
    remove: "移除已选图片",
    selectedAlt: "已选择的待分层原图",
    replace: "拖入或点击更换图片",
    drop: "把图片拖到这里",
    formats: "也可以点击选择。支持 PNG、JPG 和 WebP，最大 20 MB。",
    local: "开始拆层前，图片只保存在本地。",
    automatic: "自动确定图层数量",
  },
  ja: {
    original: "元の画像",
    remove: "選択した画像を削除",
    selectedAlt: "レイヤー分離用に選択した元画像",
    replace: "ドロップまたはクリックで変更",
    drop: "ここに画像をドロップ",
    formats: "またはクリックして選択。PNG、JPG、WebP、最大 20 MB。",
    local: "分離を開始するまで画像は端末内に保存されます。",
    automatic: "レイヤー数は自動で決定",
  },
  ko: {
    original: "원본 이미지",
    remove: "선택한 이미지 제거",
    selectedAlt: "레이어 분리를 위해 선택한 원본 이미지",
    replace: "드롭하거나 클릭하여 변경",
    drop: "여기에 이미지를 놓으세요",
    formats: "또는 클릭하여 선택하세요. PNG, JPG, WebP, 최대 20MB.",
    local: "분리를 시작하기 전까지 이미지는 기기에만 저장됩니다.",
    automatic: "레이어 수 자동 결정",
  },
};
