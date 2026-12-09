import type { MarketingLocale } from "../../lib/i18n";
import type { FixedImageOperationSlug } from "../../lib/marketing-tools-api";

type FixedOperationComposerCopy = {
  generateLabel: string;
  signInToGenerateLabel: string;
  resultLabel: string;
  heroChips: readonly string[];
  operationChips: readonly string[];
};

export const fixedImageOperationComposerCopy = {
  en: {
    "ai-background-remover": {
      generateLabel: "Remove background",
      signInToGenerateLabel: "Sign in to remove background",
      resultLabel: "Background removal result",
      heroChips: ["Transparent PNG", "Hair, fur, glass", "Continue in canvas"],
      operationChips: ["Source image", "AI background removal", "Canvas-ready result"],
    },
    "ai-image-upscaler": {
      generateLabel: "Start restoration",
      signInToGenerateLabel: "Sign in to restore",
      resultLabel: "Restoration result",
      heroChips: ["Higher resolution", "Selected source images", "Canvas-ready result"],
      operationChips: ["Source image", "HD Restore", "Canvas-ready result"],
    },
  },
  "zh-CN": {
    "ai-background-remover": {
      generateLabel: "移除背景",
      signInToGenerateLabel: "登录后移除背景",
      resultLabel: "去背景结果",
      heroChips: ["透明 PNG", "头发、毛发、玻璃", "画布里接着修"],
      operationChips: ["源图片", "AI 背景移除", "可进入画布继续"],
    },
    "ai-image-upscaler": {
      generateLabel: "开始修复",
      signInToGenerateLabel: "登录后开始修复",
      resultLabel: "修复结果",
      heroChips: ["更高分辨率", "精选源图", "可进入画布继续"],
      operationChips: ["源图片", "图片高清修复", "可进入画布继续"],
    },
  },
  ja: {
    "ai-background-remover": {
      generateLabel: "背景を削除",
      signInToGenerateLabel: "ログインして背景を削除",
      resultLabel: "背景削除の結果",
      heroChips: ["透過 PNG", "髪・毛・ガラス", "キャンバスで続ける"],
      operationChips: ["元画像", "AI 背景削除", "キャンバス対応の結果"],
    },
    "ai-image-upscaler": {
      generateLabel: "高画質化を開始",
      signInToGenerateLabel: "ログインして高画質化",
      resultLabel: "高画質化の結果",
      heroChips: ["高解像度化", "選択した元画像", "キャンバス対応の結果"],
      operationChips: ["元画像", "画像高画質化", "キャンバス対応の結果"],
    },
  },
  ko: {
    "ai-background-remover": {
      generateLabel: "배경 제거",
      signInToGenerateLabel: "로그인하고 배경 제거",
      resultLabel: "배경 제거 결과",
      heroChips: ["투명 PNG", "머리카락·털·유리", "캔버스에서 이어 편집"],
      operationChips: ["원본 이미지", "AI 배경 삭제", "캔버스용 결과"],
    },
    "ai-image-upscaler": {
      generateLabel: "복원 시작",
      signInToGenerateLabel: "로그인하고 복원 시작",
      resultLabel: "복원 결과",
      heroChips: ["고해상도", "선택한 원본 이미지", "캔버스용 결과"],
      operationChips: ["원본 이미지", "이미지 고화질 복원", "캔버스용 결과"],
    },
  },
} as const satisfies Record<
  MarketingLocale,
  Record<FixedImageOperationSlug, FixedOperationComposerCopy>
>;
