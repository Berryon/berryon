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
    title: "제품 스틸, 포스터, 분해도",
    description:
      "워치 팩샷, 데스크 스틸, 스니커 분해도, 항구 포스터. 이 페이지의 GPT Image 2 실제 생성입니다. 한 장 시험하고 글자는 교정하세요.",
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
      title: "GPT Image 2: 실제 스틸·포스터, 이 페이지에서 시도 | Berryon",
      description:
        "제품 스틸, 포스터, 분해도. 이 페이지에서 GPT Image 2 실제 예시 네 장을 보고 한 장 시험하세요. 글자는 반드시 교정하세요.",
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
  "seedream-5-lite": {
    title: "레이아웃, 다국어 텍스트, 스케치 편집",
    description:
      "주방 도우미 마인드맵, 한 해 돌아보기 슬라이드, 성당 사진, 색 표시로 고친 휴대폰 사진. 네 장 모두 Seedream 5.0 Lite의 ByteDance 공식 예시입니다.",
    bestFor: ["밀도 높은 레이아웃", "슬라이드", "사실적인 스틸", "스케치 안내 편집"],
    practicalNotes: [
      {
        title: "글자는 프롬프트에 적기",
        body: "Berryon의 Seedream 5.0 Lite는 최신 자료를 찾지 않습니다. 라벨을 넣고 결과를 교정하세요.",
      },
      {
        title: "줄마다 문자를 지정하기",
        body: "이 페이지의 공식 예시는 영어입니다. 중국어, 일본어, 한국어는 문자를 적으세요. 한국어 줄은 한글만.",
      },
    ],
    limits: [
      {
        title: "최대 네 장, 2K 또는 3K",
        body: "Berryon은 요청당 최대 네 장, 2K 또는 3K입니다. 이 페이지 체험은 한 장입니다.",
      },
      {
        title: "레이어는 Pro 도구",
        body: "Lite는 레이어를 돌려주지 않습니다. 분리가 필요하면 Seedream 5.0 Pro 레이어 도구를 쓰세요.",
      },
    ],
    referenceLinks: [
      {
        source: "ByteDance Seed",
        title: "Seedream 5.0 Lite",
        href: "https://seed.bytedance.com/en/seedream5_0_lite",
        note: "공식 모델 페이지. 이 페이지의 스틸은 여기에서 가져왔습니다.",
      },
      {
        source: "ByteDance Seed",
        title: "Seedream 5.0 Lite 소개",
        href: "https://seed.bytedance.com/en/blog/deeper-thinking-more-accurate-generation-introducing-seedream-5-0-lite",
        note: "출시 노트.",
      },
    ],
    faqs: [
      {
        question: "Berryon의 Seedream 5.0 Lite에서 무엇을 지정할 수 있나요?",
        answer:
          "2K와 3K, 요청당 최대 네 장. 화면 비율은 1:1, 3:2, 2:3, 3:4, 4:3, 9:16, 16:9, 21:9입니다. 로그인이 필요하고 실행마다 크레딧을 씁니다. 실시간 웹 검색은 없습니다.",
      },
      {
        question: "이 페이지의 그림은 Berryon 결과인가요?",
        answer: "아닙니다. Seedream 5.0 Lite 제품 페이지의 ByteDance 공식 예시입니다.",
      },
      {
        question: "Lite 생성이 레이어를 주나요?",
        answer: "아닙니다. 레이어 분리는 Seedream 5.0 Pro 도구입니다.",
      },
      {
        question: "도표나 다국어 줄을 찾아 주나요?",
        answer:
          "아닙니다. 글자를 프롬프트에 넣고 줄마다 문자를 적은 뒤 결과를 교정하세요. 한국어 줄은 한글만.",
      },
    ],
    seo: {
      title: "Seedream 5.0 Lite: 레이아웃, 다국어 텍스트, 스케치 편집 | Berryon",
      description:
        "Berryon 캔버스의 Seedream 5.0 Lite: 레이아웃, 다국어 텍스트, 스케치 편집. 2K 또는 3K, 최대 네 장. 스틸은 공식 예시입니다. 로그인이 필요하고 크레딧을 씁니다.",
    },
  },
  "seedream-5-pro": {
    title: "인포그래픽, 다국어 포스터, 스케치 편집",
    description:
      "커피 인포그래픽, 네 언어 영화제 포스터, 새벽 거리 초상, 빨간 표시로 고친 거실. 네 장 모두 Seedream 5.0 Pro 결과입니다.",
    bestFor: ["밀도 높은 인포그래픽", "스케치 안내 편집", "사실적인 초상", "다국어 포스터"],
    practicalNotes: [
      {
        title: "사실은 프롬프트에 적기",
        body: "Seedream 5.0 Pro는 최신 자료를 찾지 않습니다. 라벨과 숫자를 넣고 결과를 교정하세요.",
      },
      {
        title: "줄마다 문자를 지정하기",
        body: "한국어 줄은 한글만. 그렇게 적기 전에는 한자가 섞였습니다.",
      },
    ],
    limits: [
      {
        title: "요청당 한 장, 1K 또는 2K",
        body: "Berryon은 요청당 한 장, 1K 또는 2K, 참조 이미지는 최대 10장입니다.",
      },
      {
        title: "레이어는 별도 도구",
        body: "이미지 생성은 레이어를 돌려주지 않습니다. 분리가 필요하면 Seedream 5.0 Pro 레이어 도구를 쓰세요.",
      },
    ],
    referenceLinks: [
      {
        source: "ByteDance Seed",
        title: "Seedream 5.0 Pro",
        href: "https://seed.bytedance.com/en/seedream5_0_pro",
        note: "공식 모델 페이지. 인포그래픽, 위치 편집, 사진 표현, 다국어 텍스트.",
      },
      {
        source: "ByteDance Seed",
        title: "Seedream 5.0 Pro 소개",
        href: "https://seed.bytedance.com/en/blog/beyond-generation-it-understands-design-introducing-seedream-5-0-pro",
        note: "출시 노트.",
      },
    ],
    faqs: [
      {
        question: "Berryon의 Seedream 5.0 Pro에서 무엇을 지정할 수 있나요?",
        answer:
          "1K와 2K, 요청당 한 장, 참조 이미지 최대 10장. 화면 비율은 1:1, 3:2, 2:3, 3:4, 4:3, 9:16, 16:9, 21:9입니다. 로그인이 필요하고 실행마다 크레딧을 씁니다.",
      },
      {
        question: "생성 결과가 레이어인가요?",
        answer:
          "아닙니다. 거실 편집은 이미지 한 장입니다. 레이어 분리는 Berryon의 별도 도구입니다.",
      },
      {
        question: "다국어 포스터 글자를 지키려면?",
        answer:
          "줄마다 문자를 적으세요. 영화제 포스터 첫 시도는 한글만 쓰라고 적기 전까지 한국어 줄에 한자가 섞였습니다. 모든 줄을 확인하세요.",
      },
      {
        question: "인포그래픽 사실을 찾아 주나요?",
        answer: "아닙니다. 라벨과 숫자를 프롬프트에 넣고 결과를 교정하세요.",
      },
    ],
    seo: {
      title: "Seedream 5.0 Pro: 인포그래픽, 다국어 포스터, 스케치 편집 | Berryon",
      description:
        "Berryon 캔버스에서 Seedream 5.0 Pro 이미지 생성과 편집: 인포그래픽, 다국어 포스터, 초상, 스케치 편집. 로그인해야 하며 크레딧을 씁니다.",
    },
  },
  "seedance-2-0": {
    title: "Seedance 2.0 실제 클립: 배구와 도예",
    description:
      "15초 Seedance 2.0 실제 클립 두 편: 실내 배구 랠리와 도예 공방 원테이크, 720p 16:9. 이 페이지 캔버스에서 2.0 또는 2.0 Fast를 실행하세요.",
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
      title: "Seedance 2.0: 15초 실제 클립 | Berryon",
      description:
        "배구 랠리와 도예 공방. Seedance 2.0 실제 클립, 15초 720p 16:9. 캔버스에서 2.0 또는 2.0 Fast를 실행하세요.",
    },
  },
};
