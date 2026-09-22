import type { MarketingModelPage } from "../schemas";

type ModelPageCopy = Pick<MarketingModelPage, "bestFor" | "description" | "title"> & {
  faqs?: MarketingModelPage["faqs"];
  limits?: MarketingModelPage["limits"];
  practicalNotes?: MarketingModelPage["practicalNotes"];
  referenceLinks?: MarketingModelPage["referenceLinks"];
  seo: Pick<MarketingModelPage["seo"], "description" | "title">;
};

export const koModelPageCopy: Record<string, ModelPageCopy> = {
  "gpt-image-2": {
    title: "포스터, 제품 샷, 검수할 수 있는 편집",
    description:
      "OpenAI GPT Image 2는 텍스트와 이미지로 이미지를 생성·편집합니다. 커머스 스틸, 포스터, 분해도에 쓰고, 글자는 반드시 교정하세요.",
    bestFor: ["커머스 제품 스틸", "포스터와 소셜 프레임", "분해도와 주석 보드", "참조 이미지 편집"],
    faqs: [
      {
        question: "GPT Image 2가 최종 타이포그래피를 만들 수 있나요?",
        answer:
          "쓸 수 있는 텍스트를 만들 수 있지만, 출시 전 모든 글자를 교정하고 중요한 조판은 다시 만드세요.",
      },
      {
        question: "실무 워크플로는 무엇인가요?",
        answer:
          "제작 브리프를 쓰고 소량 생성한 뒤 구도와 글자를 검토하고 선택한 결과를 캔버스로 옮깁니다.",
      },
    ],
    seo: {
      title: "GPT Image 2 생성기: 포스터, 제품 샷, 편집 | Berryon",
      description:
        "OpenAI GPT Image 2로 이미지를 생성하고 편집하세요. 실제 제품 샷, 포스터, 분해도를 본 뒤 이 페이지에서 medium 품질 이미지 1장을 시험하세요. 글자는 교정하세요.",
    },
  },
  "nano-banana-2": {
    title: "제품 스틸, 네이티브 배너와 스트립",
    description:
      "요청당 이미지 한 장. 네이티브 4:1 배너와 1:4 스트립을 포함합니다. Nano Banana 2의 네 가지 작업을 본 뒤 자신의 방향을 시험하세요.",
    bestFor: ["제품과 음료 스틸", "네이티브 4:1 배너와 1:4 스트립", "빠른 단일 이미지 방향 확인"],
    practicalNotes: [
      {
        title: "한 장을 보고 결정",
        body: "등록된 경로는 요청당 이미지 한 장입니다. 긴 수정 전에 방향을 확인할 때 씁니다.",
      },
      {
        title: "가로와 세로의 특수 비율",
        body: "1:4, 4:1, 1:8, 8:1과 일반적인 소셜 비율을 요청할 수 있습니다.",
      },
    ],
    limits: [
      {
        title: "배치 생성기가 아님",
        body: "다른 이미지가 필요하면 다시 요청하세요. 이 경로는 한 번에 여러 장을 반환하지 않습니다.",
      },
      {
        title: "배경 제거가 아님",
        body: "배경 제거는 별도 도구입니다. Nano Banana 2의 기능이 아닙니다.",
      },
    ],
    referenceLinks: [
      {
        source: "Google",
        title: "Nano Banana 2 발표 글",
        href: "https://blog.google/innovation-and-ai/technology/ai/nano-banana-2/",
        note: "Google 글입니다. Nano Banana 2는 Gemini 3.1 Flash Image의 커뮤니티 이름입니다.",
      },
      {
        source: "Google DeepMind",
        title: "Gemini 3.1 Flash Image 모델 페이지",
        href: "https://deepmind.google/models/gemini-image/flash/",
        note: "이 Flash 이미지 모델의 DeepMind 페이지입니다.",
      },
      {
        source: "Google DeepMind",
        title: "Gemini 3.1 Flash Image 모델 카드",
        href: "https://storage.googleapis.com/deepmind-media/Model-Cards/Gemini-3-1-Flash-Image-Model-Card.pdf",
        note: "평가와 안전 맥락을 담은 모델 카드입니다.",
      },
      {
        source: "Reddit",
        title: "커뮤니티 논의",
        href: "https://www.reddit.com/r/Bard/comments/1rea45x/nano_banana_2_is_real_gemini_31_flash_image_just/",
        note: "출시에 대한 커뮤니티 스레드입니다. Berryon 결과가 아닙니다.",
      },
    ],
    faqs: [
      {
        question: "Nano Banana 2는 언제 쓰나요?",
        answer:
          "이미지 한 장의 방향을 빨리 확인할 때, 특히 배너, 스트립, 그 밖의 특이한 크롭에 맞습니다.",
      },
      {
        question: "배치 생성이 되나요?",
        answer: "아닙니다. 등록된 경로는 요청당 한 장입니다. 다른 스틸은 다시 실행하세요.",
      },
      {
        question: "배경을 지우나요?",
        answer: "아닙니다. 배경 제거는 별도 도구입니다.",
      },
    ],
    seo: {
      title: "Nano Banana 2 생성기: 제품, 배너, 스트립 | Berryon",
      description:
        "Nano Banana 2(Gemini 3.1 Flash Image)로 한 장씩 생성하세요. 제품 스틸, 유자 스파클링 티, 네이티브 4:1 배너와 1:4 스트립을 볼 수 있습니다.",
    },
  },
  "seedance-2-0": {
    title: "카메라 무브 영상 테스트용 Seedance 2.0",
    description:
      "15초 Seedance 2.0 실제 클립 두 편: 실내 배구 랠리와 도예 공방 원테이크. 카메라 움직임, 피사체 안정, 리듬을 본 뒤 2.0 또는 2.0 Fast를 실행하세요.",
    bestFor: ["짧은 카메라 무브 테스트", "제품·에디토리얼 영상", "15초 720p 모션 스터디"],
    faqs: [
      {
        question: "Seedance 2.0 예시는 무엇을 보여주나요?",
        answer:
          "실제 15초·720p·16:9 결과로 카메라 움직임, 피사체 안정성, 리듬과 오디오를 확인할 수 있습니다.",
      },
      {
        question: "정지 이미지 생성에도 쓰나요?",
        answer: "아닙니다. 먼저 이미지 모델로 방향을 정한 뒤 Seedance로 움직임을 테스트하세요.",
      },
    ],
    seo: {
      title: "Seedance 2.0: 15초 카메라 무브 모션 테스트 | Berryon",
      description:
        "실제 Seedance 2.0 영상: 배구 랠리와 도예 공방, 15초 720p. 캔버스에서 2.0을 실행하거나 같은 프롬프트를 2.5와 비교하세요.",
    },
  },
};
