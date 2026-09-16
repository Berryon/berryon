import type { MarketingModelPage } from "../schemas";

type ModelPageCopy = Pick<MarketingModelPage, "bestFor" | "description" | "title"> & {
  seo: Pick<MarketingModelPage["seo"], "description" | "title">;
};

export const koModelPageCopy: Record<string, ModelPageCopy> = {
  "gpt-image-2": {
    title: "포스터, 제품 샷, 검수할 수 있는 편집",
    description:
      "OpenAI GPT Image 2는 텍스트와 이미지로 이미지를 생성·편집합니다. 커머스 스틸, 포스터, 도표에 쓰고, 글자는 반드시 교정하세요.",
    bestFor: [
      "커머스 제품 스틸",
      "포스터와 소셜 프레임",
      "인포그래픽과 도표 초안",
      "참조 이미지 편집",
    ],
    seo: {
      title: "GPT Image 2 생성기: 포스터, 제품 샷, 편집 | Berryon",
      description:
        "OpenAI GPT Image 2로 이미지를 생성하고 편집하세요. 실제 제품 샷, 포스터, 도표를 본 뒤 이 페이지에서 medium 품질 이미지 1장을 시험하세요. 글자는 교정하세요.",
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
    title: "AI 동영상 생성을 위한 Seedance 2.0",
    description:
      "Seedance 2.0은 카메라 움직임, 참조 프레임 안정성, 속도감, 여러 샷의 방향성이 중요한 짧은 모션 테스트에 적합합니다.",
    bestFor: [
      "영화적인 이미지-투-비디오 테스트",
      "제품 모션 클립",
      "에디토리얼 및 캠페인 영상 스터디",
    ],
    seo: {
      title: "Seedance 2.0 AI 동영상 생성기 | Berryon",
      description:
        "Seedance 2.0의 강점, 한계, 공식 참고 자료, 이미지-투-비디오 프롬프트 예시를 확인하세요.",
    },
  },
};
