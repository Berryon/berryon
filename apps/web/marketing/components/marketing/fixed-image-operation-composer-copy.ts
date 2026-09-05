import type { MarketingLocale } from "../../lib/i18n";
import type { FixedImageOperationSlug } from "../../lib/marketing-tools-api";

type FixedOperationComposerCopy = {
  heroChips: readonly string[];
  operationChips: readonly string[];
};

export const fixedImageOperationComposerCopy = {
  en: {
    "ai-background-remover": {
      heroChips: ["Transparent cutout", "Product photos", "Portraits and objects"],
      operationChips: ["Source image", "AI background removal", "Canvas-ready result"],
    },
    "ai-image-upscaler": {
      heroChips: ["Higher resolution", "Selected source images", "Canvas-ready result"],
      operationChips: ["Source image", "AI upscaling", "Canvas-ready result"],
    },
  },
  "zh-CN": {
    "ai-background-remover": {
      heroChips: ["透明抠图", "商品图", "人像和物体"],
      operationChips: ["源图片", "AI 背景移除", "可进入画布继续"],
    },
    "ai-image-upscaler": {
      heroChips: ["更高分辨率", "精选源图", "可进入画布继续"],
      operationChips: ["源图片", "AI 图片放大", "可进入画布继续"],
    },
  },
  ja: {
    "ai-background-remover": {
      heroChips: ["透明切り抜き", "商品写真", "人物とオブジェクト"],
      operationChips: ["元画像", "AI 背景削除", "キャンバス対応の結果"],
    },
    "ai-image-upscaler": {
      heroChips: ["高解像度化", "選択した元画像", "キャンバス対応の結果"],
      operationChips: ["元画像", "AI アップスケール", "キャンバス対応の結果"],
    },
  },
  ko: {
    "ai-background-remover": {
      heroChips: ["투명 컷아웃", "제품 사진", "인물과 오브젝트"],
      operationChips: ["원본 이미지", "AI 배경 삭제", "캔버스용 결과"],
    },
    "ai-image-upscaler": {
      heroChips: ["고해상도", "선택한 원본 이미지", "캔버스용 결과"],
      operationChips: ["원본 이미지", "AI 업스케일", "캔버스용 결과"],
    },
  },
} as const satisfies Record<
  MarketingLocale,
  Record<FixedImageOperationSlug, FixedOperationComposerCopy>
>;
