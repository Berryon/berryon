import { MARKETING_BILLING } from "../../lib/format-usd";
import { MARKETING_PRICES as PRICES } from "../../lib/marketing-price";
import type { MarketingModelPage } from "../schemas";

type ModelPageCopy = Pick<MarketingModelPage, "bestFor" | "description" | "title"> & {
  faqs?: MarketingModelPage["faqs"];
  proofs?: Array<{ id: string; title: string; caption: string }>;
  limits?: MarketingModelPage["limits"];
  practicalNotes?: MarketingModelPage["practicalNotes"];
  referenceLinks?: MarketingModelPage["referenceLinks"];
  seo: Pick<MarketingModelPage["seo"], "description" | "title">;
};

export const koModelPageCopy: Record<string, ModelPageCopy> = {
  "gpt-image-2": {
    title: "캠페인 스틸 생성",
    description:
      "제작 brief로 사실적인 룩북 스틸을 만듭니다. Berryon에서 한 장 생성한 뒤 결과를 확인하세요.",
    bestFor: [
      "사실적인 캠페인 스틸",
      "제작 brief 프롬프트",
      "캔버스의 참조 이미지 편집",
      "교정이 필요한 화면 글자",
    ],
    practicalNotes: [
      {
        title: "프롬프트를 제작 brief로 쓴다",
        body: "결과물, 주제, 빛, 크롭, 프레임 밖에 둘 것을 적습니다. 이 페이지 카드가 그 스틸을 만든 brief입니다.",
      },
      {
        title: "생성된 글자는 초안",
        body: "글자 위치와 선명도는 아직 실패합니다. 한 글자씩 확인하고 최종 조판은 다시 만듭니다.",
      },
      {
        title: "이 페이지와 캔버스는 다릅니다",
        body: "이 페이지는 한 번에 한 장, 여섯 가지 흔한 비율, 기본 품질은 medium입니다. 참조 편집, 최대 네 장, 규칙에 맞는 사용자 크기는 캔버스에 있습니다.",
      },
    ],
    limits: [
      {
        title: "한 글자씩 교정",
        body: "화면 글자는 오타나 흔들림이 납니다. 법적 문구, 가격, 최종 조판은 다시 만듭니다.",
      },
      {
        title: "다음 생성은 달라질 수 있다",
        body: "인물, 옷, 작은 표식은 생성마다 바뀝니다. 매번 비교합니다.",
      },
      {
        title: "품질에 따라 가격이 달라진다",
        body: `이 페이지의 low는 ${PRICES.gptImage2Low}, medium은 ${PRICES.gptImage2Medium}, high는 ${PRICES.gptImage2High}이며 화면 비율에 따라 다릅니다. 가격은 공급사의 공개 가격이며 실행 전에 표시됩니다.`,
      },
      {
        title: "정확한 치수는 다른 도구",
        body: "마스크와 도면은 여기서 안내입니다. 픽셀이 사양과 맞아야 하면 결정적 도구를 씁니다.",
      },
    ],
    faqs: [
      {
        question: "GPT Image 2 한 장은 얼마인가요?",
        answer: `low는 ${PRICES.gptImage2Low}, medium은 ${PRICES.gptImage2Medium}, high는 ${PRICES.gptImage2High}이며 화면 비율에 따라 다릅니다. 새 계정은 가입 시 ${MARKETING_BILLING.signupBalance} 잔액을 받습니다.`,
      },
      {
        question: "GPT Image 2 프롬프트에는 무엇을 쓰나요?",
        answer:
          "결과물, 주제, 빛, 크롭, 프레임 밖에 둘 것을 적습니다. 이 페이지 카드가 스틸을 만든 프롬프트입니다. 복사한 뒤 주제를 바꾸세요. 화면 글자는 확인합니다.",
      },
      {
        question: "Berryon이 GPT Image 2 API를 판매하나요?",
        answer:
          "판매하지 않습니다. OpenAI가 GPT Image 2 API를 문서화합니다. Berryon은 API 접근을 판매하지 않습니다. 이 페이지나 캔버스에서 생성하세요.",
      },
      {
        question: "GPT Image 2가 최종 타이포그래피를 만들 수 있나요?",
        answer: "쓸 수 있는 글자를 만들 수 있지만, 출시 전 교정하고 중요한 조판은 다시 만드세요.",
      },
    ],
    seo: {
      title: "GPT Image 2: 캠페인 스틸 생성 | Berryon",
      description: `Berryon에서 GPT Image 2로 사실적인 캠페인 스틸을 생성합니다. medium 한 장은 ${PRICES.gptImage2Medium}입니다.`,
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
      "스튜디오 오픈 마인드맵, 네 언어 항구 디자인 위크 포스터, 작업실 초상, 빨간 표시로 고친 책상. 네 장 모두 Seedream 5.0 Lite 결과입니다.",
    bestFor: ["밀도 높은 레이아웃", "다국어 포스터", "사실적인 초상", "스케치 안내 편집"],
    practicalNotes: [
      {
        title: "글자는 프롬프트에 적기",
        body: "Berryon의 Seedream 5.0 Lite는 최신 자료를 찾지 않습니다. 라벨을 넣고 결과를 교정하세요.",
      },
      {
        title: "줄마다 문자를 지정하기",
        body: "한국어 줄은 한글만. 그렇게 적기 전에는 한자가 섞였습니다.",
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
        note: "공식 모델 페이지. 레이아웃, 다국어 텍스트, 사진, 표시 편집.",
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
        answer: `2K와 3K, 요청당 최대 네 장. 화면 비율은 1:1, 3:2, 2:3, 3:4, 4:3, 9:16, 16:9, 21:9입니다. 로그인이 필요하며 한 장에 ${PRICES.seedream5Lite}입니다. 실시간 웹 검색은 없습니다.`,
      },
      {
        question: "이 페이지의 그림은 Berryon 결과인가요?",
        answer: "맞습니다. 제품과 같은 Seedream 5.0 Lite APIMart 경로로 Berryon에서 만들었습니다.",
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
      description: `Berryon 캔버스의 Seedream 5.0 Lite: 레이아웃, 다국어 텍스트, 스케치 편집. 2K 또는 3K, 최대 네 장. 스틸은 Berryon 결과입니다. 한 장에 ${PRICES.seedream5Lite}입니다.`,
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
        answer: `1K와 2K, 요청당 한 장, 참조 이미지 최대 10장. 화면 비율은 1:1, 3:2, 2:3, 3:4, 4:3, 9:16, 16:9, 21:9입니다. 로그인이 필요하며 1K는 한 장에 ${PRICES.seedream5Pro1K}, 2K는 ${PRICES.seedream5Pro2K}입니다.`,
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
      description: `Berryon 캔버스에서 Seedream 5.0 Pro 이미지 생성과 편집: 인포그래픽, 다국어 포스터, 초상, 스케치 편집. 1K는 한 장에 ${PRICES.seedream5Pro1K}, 2K는 ${PRICES.seedream5Pro2K}입니다.`,
    },
  },
  "seedream-5-5": {
    title: "여러 번 고쳐도 건드리지 않은 곳은 그대로",
    description:
      "Seedream 5.5 는 편집을 반복해도 손대지 않은 영역을 유지하고, 빽빽한 작은 글자와 사실감을 끌어올렸습니다. Berryon 은 1K 또는 2K, 참조 이미지 최대 10장, 요청당 1장을 제공합니다.",
    bestFor: [
      "한 이미지에 여러 차례 편집",
      "포스터와 인포그래픽의 빽빽한 작은 글자",
      "사실적인 제품·인물 질감",
      "참조 이미지 기반 리터칭",
    ],
    practicalNotes: [
      {
        title: "작업 원본 한 장을 정해 두기",
        body: "각 단계는 이전 결과를 입력으로 씁니다. 몇 라운드마다 저장하세요. 손대지 않은 영역은 이전 세대보다 오래 버티지만, 어떤 모델도 영원히 무손실은 아닙니다.",
      },
      {
        title: "사실은 프롬프트에 쓰고 글자는 교정하기",
        body: "Seedream 5.5 는 검색하지 않습니다. 라벨, 가격, 숫자를 프롬프트에 넣고 100% 확대해서 하나씩 확인하세요.",
      },
      {
        title: "줄마다 문자 종류를 지정하기",
        body: "빽빽한 중국어와 영어는 이 모델의 강점이지만 자동 통과는 아닙니다. 다른 문자는 여전히 줄마다 확인해야 합니다.",
      },
    ],
    limits: [
      {
        title: "요청당 1장, 1K 또는 2K",
        body: "Berryon 은 요청당 1장, 1K 또는 2K, 참조 이미지 최대 10장입니다. APIMart 는 이 모델에 4K 등급을 두지 않았습니다.",
      },
      {
        title: "투명 출력은 아직 없음",
        body: "Seedream 5.5 는 RGBA 를 기본 지원하지만 Berryon 의 이 경로는 일반 이미지를 반환합니다. 누끼가 필요하면 배경 제거 도구를 쓰세요.",
      },
      {
        title: "레이어는 별도 도구",
        body: "생성 결과는 평면 이미지 한 장입니다. 분리가 필요하면 Seedream 5.0 Pro 레이어 도구를 쓰세요.",
      },
      {
        title: "실시간 조사 없음",
        body: "모델은 웹을 탐색하지 않습니다. 차트나 가격표의 데이터는 직접 넣어야 합니다.",
      },
    ],
    referenceLinks: [
      {
        source: "ByteDance Seed",
        title: "Seedream 5.5",
        href: "https://seed.bytedance.com/en/seedream5_5",
        note: "공식 모델 페이지. 다중 편집, RGBA 자산, 텍스트 렌더링.",
      },
      {
        source: "ByteDance Seed",
        title: "Seedream 5.5 소개",
        href: "https://seed.bytedance.com/en/blog/more-realistic-images-more-stable-editing-across-100-rounds-introducing-seedream-5-5",
        note: "2026-11-09 공개된 출시 노트.",
      },
    ],
    faqs: [
      {
        question: "Berryon 의 Seedream 5.5 에서 무엇을 설정할 수 있나요?",
        answer: `1K 와 2K, 요청당 1장, 참조 이미지 최대 10장. 비율은 1:1, 3:2, 2:3, 3:4, 4:3, 9:16, 16:9, 21:9 입니다. 로그인해야 하며 1K는 한 장에 ${PRICES.seedream55Price1K}, 2K는 ${PRICES.seedream55Price2K}입니다.`,
      },
      {
        question: "정말 100 라운드 편집이 되나요?",
        answer:
          "그 수치는 ByteDance 가 같은 이미지를 반복 편집해 평가한 결과입니다. Berryon 에서는 각 단계가 별도 실행이므로 이전 결과를 직접 다시 붙여야 합니다. 의존하기 전에 매 라운드 확인하세요.",
      },
      {
        question: "투명 이미지를 받을 수 있나요?",
        answer:
          "아니요. 모델은 RGBA 를 출력할 수 있지만 Berryon 의 이 경로는 일반 이미지를 반환합니다. 누끼가 필요하면 별도 단계로 배경을 지우세요.",
      },
      {
        question: "Seedream 5.5 는 Pro 인가요?",
        answer:
          "아니요. ByteDance 는 5.5 를 먼저 공개하고 이 시리즈의 Pro 버전은 추후라고 밝혔습니다. 레이어 도구는 여전히 Seedream 5.0 Pro 입니다.",
      },
    ],
    proofs: [
      {
        id: "hero-desk",
        title: "빛으로 붙잡은 책상",
        caption:
          "나뭇결, 공기 중의 먼지, 놋쇠 스탠드의 하이라이트까지. 2K 한 장 생성, 참조 이미지 없음.",
      },
      {
        id: "edit-source",
        title: "원본 정지 이미지",
        caption:
          "책 일곱 권의 순서, 도자기 화병, 놋쇠 시계, 액자 하나. 이후 모든 단계는 이들을 건드리지 않아야 합니다.",
      },
      {
        id: "edit-round-1",
        title: "1회 · 스툴 추가",
        caption: "짠 좌면의 월넛 스툴이 러그 위에 놓였습니다. 책 순서와 가지 모양은 그대로입니다.",
      },
      {
        id: "edit-round-2",
        title: "2회 · 천 교체",
        caption:
          "안락의자는 올리브 벨벳으로 바뀌고 주름은 유지됩니다. 새 스툴과 책은 제자리입니다.",
      },
      {
        id: "edit-round-3",
        title: "3회 · 액자만 교체",
        caption:
          "세 번의 편집 후, 벽의 프린트만 목탄 드로잉으로 바뀌었습니다. 위치와 크기, 카메라 각도, 의자, 스툴, 그림자 모두 그대로입니다.",
      },
      {
        id: "text-poster",
        title: "작은 글자도 읽힙니다",
        caption:
          "8pt 본문 세 단, 중국어 제목 블록, 날짜 네 개, 하단 한 줄. 모두 프롬프트대로 표기되었습니다.",
      },
      {
        id: "portrait-baker",
        title: "두 광원 아래의 사실적인 피부",
        caption:
          "한쪽은 화덕의 따뜻한 빛, 다른 쪽은 푸른 주방. 모공, 손가락의 밀가루, 작은 화상 자국까지 2K에 남습니다.",
      },
    ],
    seo: {
      title: "Seedream 5.5: 안정적인 다중 편집과 선명한 작은 글자 | Berryon",
      description: `Berryon 캔버스에서 Seedream 5.5 사용: 편집을 반복해도 손대지 않은 영역을 유지하고 빽빽한 작은 글자와 사실감을 높였습니다. 1K 또는 2K, 참조 이미지 최대 10장. 1K는 한 장에 ${PRICES.seedream55Price1K}, 2K는 ${PRICES.seedream55Price2K}입니다.`,
    },
  },
  "kling-image-4-0": {
    title: "제품 디테일을 흔들림 없이",
    description:
      "Kling Image 4.0 은 Kling 의 정지 이미지 모델이며 비디오 라인과 다릅니다. Berryon 은 2K 또는 4K, 참조 이미지 최대 10장, 요청당 1~4장, 21:9 를 포함한 주요 비율을 제공합니다.",
    bestFor: [
      "제품과 패키지 디테일",
      "포스터의 빽빽한 작은 글자",
      "참조 이미지 기반 구도",
      "21:9 와이드",
    ],
    practicalNotes: [
      {
        title: "형용사보다 참조 이미지",
        body: "최대 10장의 참조 이미지를 넣을 수 있습니다. 각 이미지의 역할(주체, 패키지, 질감)을 프롬프트에 적는 편이 안정적입니다.",
      },
      {
        title: "비율을 먼저 정하기",
        body: "비율 또는 auto 만 받고 픽셀 크기는 받지 않습니다. 21:9 도 지원합니다.",
      },
      {
        title: "글자는 좋아졌지만 교정은 필요",
        body: "빽빽한 작은 글자는 이전 세대보다 좋아졌지만, 모든 라벨을 100% 확대해서 확인하세요.",
      },
    ],
    limits: [
      {
        title: "여기서는 2K 와 4K",
        body: `APIMart 는 8K 도 제공하지만 Berryon 은 2K 와 4K 만 엽니다. 둘 다 장당 ${PRICES.klingImage}입니다.`,
      },
      {
        title: "정지 이미지 전용",
        body: "Kling 의 이미지 모델입니다. Kling 비디오는 별도 경로이고 가격도 따로입니다.",
      },
      {
        title: "시리즈 모드 미지원",
        body: "APIMart 는 2~4장 세트를 지원하지만, Berryon 은 일반 요청으로 최대 4장을 보냅니다.",
      },
      {
        title: "롱 이미지는 다른 모델",
        body: "Berryon의 Kling Image 4.0 Long Image 페이지에서 이커머스 상세 페이지와 웹페이지 롱 이미지를 생성하세요.",
        href: "/kling-image-4-0-long-image",
      },
    ],
    faqs: [
      {
        question: "Berryon 의 Kling Image 4.0 에서 무엇을 설정할 수 있나요?",
        answer: `2K 와 4K, 요청당 1~4장, 참조 이미지 최대 10장, 비율은 auto, 16:9, 9:16, 1:1, 4:3, 3:4, 3:2, 2:3, 21:9 입니다. 로그인해야 하며 한 장에 ${PRICES.klingImage}입니다.`,
      },
      {
        question: "Kling 비디오와 같은 모델인가요?",
        answer:
          "아니요. Kling Image 4.0 은 정지 이미지만 만듭니다. 비디오는 별도 경로와 별도 가격입니다.",
      },
      {
        question: "8K 는 왜 없나요?",
        answer: `APIMart 는 2K/4K/8K 를 제공하지만 Berryon 은 2K 와 4K 를 엽니다. 둘 다 장당 ${PRICES.klingImage}입니다.`,
      },
      {
        question: "관련 이미지 세트가 나오나요?",
        answer:
          "APIMart 에는 2~4장 세트 모드가 있지만, Berryon 은 일반 요청으로 최대 4장을 보내며 각각 독립된 결과입니다.",
      },
    ],
    proofs: [
      {
        id: "hero-wide",
        title: "카메라를 제품처럼",
        caption: "헤어라인 알루미늄, 매트 바디, 짙은 월넛. 2K 한 장, 참조 이미지 없음.",
      },
      {
        id: "beauty-set",
        title: "1:1 뷰티 정물",
        caption: "반투명 유리병, 크림 접시, 난초 한 송이. 부드러운 측광과 자연스러운 접지 그림자.",
      },
      {
        id: "dense-poster",
        title: "포스터 글자, 지정한 대로",
        caption: "제목, 본문 세 줄, 네 개의 시간, 하단 한 줄. 2K에서 모두 프롬프트대로 나왔습니다.",
      },
    ],
    seo: {
      title: "Kling Image 4.0: 제품 디테일, 빽빽한 글자, 21:9 | Berryon",
      description: `Berryon 캔버스에서 Kling Image 4.0 사용: 2K 또는 4K 정지 이미지, 참조 이미지 최대 10장, 빽빽한 작은 글자와 21:9. 한 장에 ${PRICES.klingImage}입니다.`,
    },
  },
  "seedance-2-0": {
    title: "배구 랠리와 도예 공방, 15초 Seedance 2.0 클립",
    description:
      "이 페이지에서 시험하세요. 실내 배구 랠리와 도예 공방, 15초 720p 16:9. 2.0 또는 2.0 Fast를 실행하세요.",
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
      title: "Seedance 2.0: 배구·도예 15초 클립 시험 | Berryon",
      description:
        "Berryon에서 Seedance 2.0을 시험하세요. 배구 랠리와 도예 공방, 15초 720p 16:9. 2.0 또는 2.0 Fast를 실행하세요.",
    },
  },
};
