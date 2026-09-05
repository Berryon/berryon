import type { MarketingToolPage } from "../schemas";

type ToolPageCopy = Pick<MarketingToolPage, "description" | "faqs" | "primaryKeyword" | "title"> & {
  seo: Pick<MarketingToolPage["seo"], "description" | "title">;
};

export const koToolPageCopy: Record<string, ToolPageCopy> = {
  "ai-background-remover": {
    title: "AI 배경 제거기",
    description:
      "20MB 이하의 JPG, PNG, WebP 한 장을 추가하고 AI로 배경을 제거한 뒤 어려운 가장자리를 확인하고 Berryon에서 계속 편집하세요.",
    primaryKeyword: "AI 배경 제거기",
    faqs: [
      {
        question: "AI 배경 제거기는 어떤 파일을 지원하나요?",
        answer:
          "20MB 이하의 JPG, PNG, WebP 한 장을 사용할 수 있습니다. 소유했거나 편집 권한이 있는 이미지를 선택하세요.",
      },
      {
        question: "배경 제거에 로그인이나 크레딧이 필요한가요?",
        answer:
          "필요합니다. 파일을 고르면 로컬 미리보기만 만들고, AI 배경 제거 실행에는 로그인과 Berryon 크레딧이 필요합니다.",
      },
      {
        question: "결과에 투명 배경이 포함되나요?",
        answer:
          "투명 배경 워크플로에 사용할 수 있도록 분리된 피사체를 반환합니다. 게시 전에 밝고 어두운 배경 위에서 모두 확인하세요.",
      },
      {
        question: "어떤 가장자리가 가장 어렵나요?",
        answer:
          "머리카락, 털, 유리, 연기, 얇은 스트랩, 바퀴살, 부드러운 그림자, 낮은 대비 경계는 확대 검수가 필요합니다.",
      },
      {
        question: "배경 제거 후 무엇을 해야 하나요?",
        answer:
          "같은 결과를 Berryon에서 계속 편집하세요. 납품 크기에는 로컬 이미지 리사이저를, 세부가 실제로 부족할 때만 AI 업스케일을 사용하세요.",
      },
    ],
    seo: {
      title: "AI 배경 제거기 – 온라인 이미지 배경 제거 | Berryon",
      description:
        "JPG, PNG, WebP 배경을 AI로 제거하고 어려운 가장자리를 확인한 뒤 Berryon에서 계속 편집하세요. 로그인과 크레딧이 필요합니다.",
    },
  },
  "ai-image-upscaler": {
    title: "AI 이미지 업스케일러",
    description: "이미지를 업로드하고 AI로 업스케일한 뒤 Berryon 캔버스에서 계속 편집하세요.",
    primaryKeyword: "AI 이미지 업스케일러",
    faqs: [
      {
        question: "이 페이지에서 이미지를 업스케일할 수 있나요?",
        answer:
          "네. 이미지를 업로드하고 로그인한 뒤 이 페이지에서 AI 업스케일 작업을 실행할 수 있습니다.",
      },
      {
        question: "브라우저 로컬 resize와 같은가요?",
        answer: "아닙니다. 이 페이지는 AI 업스케일 모델을 사용하므로 로그인과 크레딧이 필요합니다.",
      },
    ],
    seo: {
      title: "AI 이미지 업스케일러 | Berryon",
      description:
        "Berryon 크리에이티브 캔버스에서 방향을 탐색한 뒤 선택한 AI 이미지 결과를 업스케일하세요.",
    },
  },
  "ai-watermark-remover": {
    title: "AI 워터마크 제거기",
    description:
      "소유했거나 편집 권한이 있는 이미지에서 초안 표시, 날짜 스탬프, 임시 텍스트 오버레이를 정리하세요.",
    primaryKeyword: "AI 워터마크 제거기",
    faqs: [
      {
        question: "이 페이지에서 워터마크를 제거할 수 있나요?",
        answer:
          "소유했거나 편집 권한이 있는 이미지에만 사용하세요. 초안 라벨, 날짜 스탬프, 내부 검토 표시, 직접 추가한 텍스트가 대상입니다.",
      },
      {
        question: "스톡 이미지나 창작자 워터마크도 제거할 수 있나요?",
        answer:
          "아닙니다. 제3자 이미지의 권리 표시, 스톡 워터마크, 창작자 서명, 저작권 고지를 제거하는 데 사용하면 안 됩니다.",
      },
    ],
    seo: {
      title: "AI 워터마크 제거기 | Berryon",
      description:
        "소유 이미지의 임시 텍스트, 날짜 스탬프, 초안 표시를 제거하고 Berryon 캔버스에서 계속 편집하세요.",
    },
  },
  "ai-logo-generator": {
    title: "AI 로고 생성기",
    description:
      "명확한 브랜드 브리프로 첫 로고 방향을 만들고 Berryon 캔버스에서 변형과 내보내기 준비를 이어가세요.",
    primaryKeyword: "AI 로고 생성기",
    faqs: [
      {
        question: "이 페이지에서 로고를 바로 생성할 수 있나요?",
        answer:
          "네. 로고 스타일을 선택하고 브랜드 브리프를 입력한 뒤 로그인하면 이 페이지에서 로고 콘셉트를 생성할 수 있습니다.",
      },
      {
        question: "생성한 로고를 바로 상표로 써도 되나요?",
        answer:
          "아닙니다. 첫 결과는 콘셉트입니다. 공개 전에 독창성 확인, 벡터 정리, 상표 검토를 거쳐야 합니다.",
      },
    ],
    seo: {
      title: "AI 로고 생성기 | Berryon",
      description:
        "브랜드 브리프로 로고 콘셉트를 생성하고 선택한 방향을 Berryon 캔버스에서 계속 다듬으세요.",
    },
  },
  "ai-character-sheet-generator": {
    title: "AI 캐릭터 시트 생성기",
    description:
      "기존 캐릭터 이미지를 업로드하고 정면, 측면, 후면, 표정, 의상 디테일, 팔레트가 일관된 캐릭터 시트를 만드세요.",
    primaryKeyword: "AI 캐릭터 시트",
    faqs: [
      {
        question: "AI 캐릭터 시트 생성기는 무엇을 만드나요?",
        answer:
          "같은 캐릭터의 정면, 사선, 측면, 후면, 표정, 색상과 소재 팔레트를 한 장에 만듭니다.",
      },
      {
        question: "AI로 캐릭터 턴어라운드를 만들 수 있나요?",
        answer:
          "네. 캐릭터 이미지를 업로드하고 준비된 설명을 수정해 이 페이지에서 생성할 수 있습니다. 각 패널의 얼굴, 의상, 액세서리, 비율을 확인하세요.",
      },
      {
        question: "각 뷰에서 캐릭터를 일관되게 유지하려면 어떻게 하나요?",
        answer: "얼굴, 헤어스타일, 신체 비율, 의상 구조, 액세서리, 팔레트를 고정해서 설명하세요.",
      },
      {
        question: "기존 이미지로 캐릭터 시트를 만들 수 있나요?",
        answer:
          "네. 소유했거나 사용 권한이 있는 이미지를 업로드하고 준비된 다중 뷰 프롬프트로 첫 캐릭터 시트를 이 페이지에서 생성할 수 있습니다.",
      },
      {
        question: "생성된 시트를 애니메이션이나 3D 모델링에 바로 쓸 수 있나요?",
        answer:
          "시각 참고 자료로 사용하고 제작에 넘기기 전 실루엣, 비율, 의상 구조, 뷰 정렬을 확인하세요.",
      },
    ],
    seo: {
      title: "AI 캐릭터 시트 및 턴어라운드 생성기 | Berryon",
      description:
        "정면, 측면, 후면, 표정, 팔레트를 포함한 일관된 AI 캐릭터 시트를 생성하고 Berryon에서 계속 편집하세요.",
    },
  },
  "photo-to-cartoon": {
    title: "사진을 카툰으로",
    description:
      "인물 사진을 업로드하고 치비 아바타, 레트로 코믹 또는 클레이 애니메이션으로 변환하세요.",
    primaryKeyword: "사진을 카툰으로",
    faqs: [
      {
        question: "이 페이지에서 사진을 카툰화할 수 있나요?",
        answer:
          "네. 이미지를 업로드하고 방향을 선택한 뒤 로그인하면 이 페이지에서 한 번 생성할 수 있습니다.",
      },
      {
        question: "카툰 결과가 신원을 정확히 보존하나요?",
        answer:
          "스타일화 과정에서 얼굴 비율과 세부가 달라질 수 있습니다. 얼굴, 머리, 자세, 손을 사용 전에 확인하세요.",
      },
    ],
    seo: {
      title: "사진을 카툰으로 바꾸는 AI 도구 | Berryon",
      description:
        "인물 사진을 치비 아바타, 레트로 코믹 또는 클레이 애니메이션으로 바꾸고 Berryon에서 계속 편집하세요.",
    },
  },
  "ai-vintage-poster-maker": {
    title: "AI 빈티지 포스터 메이커",
    description:
      "사진을 업로드하고 제한된 잉크 색상, 하프톤 질감, 편집 가능한 아트 디렉션으로 레트로 인쇄 포스터를 만드세요.",
    primaryKeyword: "빈티지 포스터 메이커",
    faqs: [
      {
        question: "AI 빈티지 포스터 메이커는 어떻게 사용하나요?",
        answer:
          "사진을 업로드하면 포스터 방향이 자동으로 적용되고 첫 레트로 인쇄 결과를 생성할 수 있습니다.",
      },
      {
        question: "어떤 사진이 빈티지 포스터에 잘 맞나요?",
        answer:
          "주제가 분명하고 형태가 잘 보이는 사진이 좋습니다. 정물, 음식, 인물, 여행 장면, 제품 사진이 잘 어울립니다.",
      },
      {
        question: "원본 구도를 유지하나요?",
        answer:
          "주요 피사체와 알아볼 수 있는 배치를 유지하도록 요청하지만 일러스트, 타이포그래피, 인쇄 질감 때문에 일부 디테일은 달라질 수 있습니다.",
      },
      {
        question: "빈티지 포스터 프롬프트를 직접 작성해야 하나요?",
        answer:
          "아니요. Berryon이 포스터 방향을 자동으로 적용합니다. 소유했거나 편집 권한이 있는 사진만 사용하세요.",
      },
    ],
    seo: {
      title: "AI 빈티지 포스터 메이커 | Berryon",
      description:
        "사진을 제한된 잉크 색상과 하프톤 질감의 레트로 인쇄 포스터로 바꾸고 Berryon에서 계속 편집하세요.",
    },
  },
  "cut-paper-collage-maker": {
    title: "AI 컷 페이퍼 콜라주 메이커",
    description:
      "사진에서 몇 가지 특징적인 요소만 추출하고 차분한 종이 색, 드라이 브러시, 넓은 여백으로 미니멀한 컷 페이퍼 콜라주를 만드세요.",
    primaryKeyword: "컷 페이퍼 콜라주",
    faqs: [
      {
        question: "AI 컷 페이퍼 콜라주 메이커는 어떻게 사용하나요?",
        answer:
          "이미지 한 장을 업로드하면 몇 가지 특징적인 요소를 추출하고 배경을 덜어낸 뒤 종이와 브러시 형태로 재구성합니다.",
      },
      {
        question: "어떤 사진이 가장 잘 맞나요?",
        answer: "윤곽이 선명한 인물, 풍경, 반려동물, 정물 사진이 가장 잘 맞습니다.",
      },
      {
        question: "일반 사진 콜라주와 같은가요?",
        answer:
          "아닙니다. 여러 사진을 배열하지 않고 사진 한 장을 여백이 넓은 미니멀 컷 페이퍼 작품으로 변환합니다.",
      },
      {
        question: "모든 디테일이 그대로 유지되나요?",
        answer:
          "아닙니다. 대부분의 세부를 덜어내고 알아보는 데 필요한 형태, 색상, 배치만 남깁니다.",
      },
      {
        question: "내 사진을 사용할 수 있나요?",
        answer:
          "네. 소유했거나 편집 권한이 있는 이미지만 사용하세요. 생성에는 로그인과 Berryon 크레딧이 필요합니다.",
      },
    ],
    seo: {
      title: "AI 컷 페이퍼 콜라주 메이커 | Berryon",
      description:
        "사진을 몇 가지 종이 형태, 드라이 브러시, 차분한 색상, 넓은 여백으로 구성된 미니멀 컷 페이퍼 콜라주로 변환하세요.",
    },
  },
};
