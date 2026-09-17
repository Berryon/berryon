import type { MarketingModelPage } from "../schemas";

type ModelPageCopy = Pick<MarketingModelPage, "bestFor" | "description" | "title"> & {
  seo: Pick<MarketingModelPage["seo"], "description" | "title">;
};

export const koModelPageCopy: Record<string, ModelPageCopy> = {
  "gpt-image-2": {
    title: "포스터, 제품 샷, 검수할 수 있는 편집",
    description:
      "OpenAI GPT Image 2는 텍스트와 이미지로 이미지를 생성·편집합니다. 커머스 스틸, 포스터, 분해도에 쓰고, 글자는 반드시 교정하세요.",
    bestFor: ["커머스 제품 스틸", "포스터와 소셜 프레임", "분해도와 주석 보드", "참조 이미지 편집"],
    seo: {
      title: "GPT Image 2 생성기: 포스터, 제품 샷, 편집 | Berryon",
      description:
        "OpenAI GPT Image 2로 이미지를 생성하고 편집하세요. 실제 제품 샷, 포스터, 분해도를 본 뒤 이 페이지에서 medium 품질 이미지 1장을 시험하세요. 글자는 교정하세요.",
    },
  },
  "nano-banana-2": {
    title: "빠른 이미지 반복을 위한 Nano Banana 2",
    description:
      "Nano Banana 2는 빠른 단일 이미지 탐색, 넓은 화면비 테스트, 빠르게 판단해야 하는 비주얼 방향에 적합합니다.",
    bestFor: [
      "빠른 단일 이미지 프롬프트 테스트",
      "패션, 제품, 소셜 비주얼 변형",
      "가로형 및 세로형 화면비 실험",
    ],
    seo: {
      title: "Nano Banana 2 이미지 생성기 | Berryon",
      description:
        "Nano Banana 2의 강점, 한계, 화면비 지원, 외부 참고 자료, 제품·패션·소셜 비주얼 프롬프트를 확인하세요.",
    },
  },
  "seedance-2-0": {
    title: "카메라 무브 영상 테스트용 Seedance 2.0",
    description:
      "15초 Seedance 2.0 실제 클립 두 편: 실내 배구 랠리와 도예 공방 원테이크. 카메라 움직임, 피사체 안정, 리듬을 본 뒤 2.0 또는 2.0 Fast를 실행하세요.",
    bestFor: ["짧은 카메라 무브 테스트", "제품·에디토리얼 영상", "15초 720p 모션 스터디"],
    seo: {
      title: "Seedance 2.0: 15초 카메라 무브 모션 테스트 | Berryon",
      description:
        "실제 Seedance 2.0 영상: 배구 랠리와 도예 공방, 15초 720p. 캔버스에서 2.0을 실행하거나 같은 프롬프트를 2.5와 비교하세요.",
    },
  },
};
