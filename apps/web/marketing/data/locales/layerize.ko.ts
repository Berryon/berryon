import { MARKETING_PRICES as PRICES } from "../../lib/marketing-price";
export const koImageLayerSeparatorCopy = {
  seoTitle: "AI 레이어 분리: 평면 이미지를 편집 가능한 레이어로 | Berryon",
  seoDescription:
    "AI 레이어 분리로 평면 이미지를 투명 PNG 레이어와 재구성된 배경으로 나눕니다. 각 레이어를 미리 보고 ZIP으로 받거나 Berryon 캔버스에서 계속 편집하세요.",
  eyebrow: "AI 레이어 분리",
  h1Lead: "평면 이미지를 계속 고칠 수 있는 레이어로 나눕니다.",
  h1Accent: "평평한 이미지를 넣고, 편집 가능한 레이어를 받습니다.",
  lede: "완성된 이미지를 올려 배경, 피사체, 제품, 소품, 전경 디테일을 독립 레이어로 분리합니다. 실제 출력을 확인한 뒤 다운로드하거나 캔버스에서 이어서 편집하세요.",
  primaryCta: "모델을 선택하고 이미지 분리",
  secondaryCta: "실제 레이어 출력 보기 ↓",
  outputAriaLabel: "레이어 분리 출력",
  outputs: [
    ["01", "투명 레이어", "피사체와 오브젝트가 각각 독립 이미지 레이어로 나뉩니다."],
    ["02", "재구성된 배경", "가려진 영역이 채워져 전경을 옮길 수 있습니다."],
    ["03", "배치 메타데이터", "각 레이어는 작업 캔버스의 순서와 위치를 유지합니다."],
    ["04", "가져갈 수 있는 다운로드", "레이어 하나 또는 PNG 스택 전체를 ZIP으로 저장합니다."],
  ],
  stats: [
    ["2", "레이어 모델", "Seedream Layerize + Bria AD Delayer"],
    ["tested", "실제 테스트 레이어", "공개된 원본 이미지 기준"],
    ["PNG + ZIP", "가져갈 수 있는 출력", "레이어 하나 또는 전체 결과 다운로드"],
  ],
  outputEyebrow: "실제 테스트 출력",
  outputTitle: "원본 한 장에서 쓸 수 있는 레이어 일곱 개.",
  outputBody:
    "이 화장품 정물은 일곱 레이어로 나뉘었습니다. 바탕 장면, 커튼, 대리석, 안경, 병 두 개, 크림 단지입니다. 투명 오브젝트와 재구성 배경은 분리되어 있습니다.",
  whatEyebrow: "이 도구가 하는 일",
  whatTitle: "AI가 재구성하는 편집용 레이어.",
  whatItems: [
    {
      title: "레이어 분리 vs 누끼 / 배경 제거",
      body: "배경 제거는 보통 피사체 하나를 잘라냅니다. 레이어 분리는 여러 시각 단위와 쓸 수 있는 배경을 돌려줍니다. 컷아웃 하나만 필요하면 더 단순한 AI 배경 제거를 쓰세요.",
      linkHref: "/ai-background-remover",
      linkLabel: "AI 배경 제거 열기",
    },
    {
      title: "편집용 재구성 vs 원본 PSD",
      body: "이미지가 평평해지면 원래 숨겨진 레이어는 없습니다. 모델은 새 의미 레이어를 추정하고 가려져 있던 픽셀을 생성합니다. 편집용 재구성입니다.",
    },
    {
      title: "자동 개수 vs 억지 레이어 수",
      body: "모델은 이미지 구조에서 쓸모 있는 개수를 고르고, 숫자를 맞추려고 빈 레이어를 만들지 않습니다. 경계가 분명한 입력이 더 안정적입니다.",
    },
  ],
  jobsEyebrow: "레이어가 바꾸는 작업",
  jobsTitle: "고칠 부분부터 시작하세요.",
  jobs: [
    ["제품 캠페인 / 상세페이지", "제품을 옮기고, 배경을 바꾸고, 소품을 시즌 광고에 재사용합니다."],
    ["포스터와 썸네일", "피사체, 제목 영역, 장식, 배경을 나눈 뒤 레이아웃을 바꿉니다."],
    ["모션과 시차", "전경, 중경, 배경을 독립 애니메이션 자산으로 만듭니다."],
    ["AI 이미지 부분 수정", "생성된 한 요소만 고치고 프레임 전체를 다시 그리게 하지 않습니다."],
  ],
  workflowEyebrow: "캔버스 워크플로",
  workflowTitle: "생성하고, 비교하고, 분리한 뒤 넘깁니다.",
  workflowBody: `모델을 선택하고 이미지를 올려 반환된 레이어를 확인한 뒤 다운로드하거나 캔버스에서 편집하세요. Seedream은 생성된 레이어 한 장당 ${PRICES.layerizePerLayer}, Bria는 성공 1회당 ${PRICES.briaDelayer}입니다. 재구성된 레이어는 원본 Photoshop 파일이 아닙니다.`,
  workflowSteps: [
    [
      "스틸을 보드에 놓기",
      "가진 제품 사진을 쓰거나 GPT Image 2 또는 Nano Banana 2로 생성한 뒤 같은 아트보드에 둡니다.",
    ],
    [
      "Split Layers 실행",
      "이 페이지에서 먼저 시험하거나, 캔버스 Split Layers를 선택한 스틸에 실행합니다.",
    ],
    [
      "투명 PNG를 모두 검토",
      "쓸모없는 레이어는 버립니다. 머리카락, 유리, 로고, 작은 글자는 확대해서 봅니다.",
    ],
    [
      "그 자리에서 재구성",
      "배경을 바꾸고, 소품을 옮기고, 제목을 숨기거나 자릅니다. 레이어는 별도 캔버스 객체로 놓입니다.",
    ],
    [
      "선택: 중요한 크롭 고화질 복원",
      "모델이 캔버스를 정규화하고 오브젝트를 자를 수 있어 작은 대상은 원본보다 픽셀이 적습니다. 납품 해상도가 필요하면 고화질 복원을 적용하세요.",
    ],
    [
      "선택: 모션 테스트",
      "새 히어로를 Seedance 2.0에 넘깁니다. 공개 영상 페이지는 여전히 Seedance 2.0이며 2.5가 아닙니다.",
    ],
  ],
  workflowLinks: [
    { href: "/gpt-image-2", label: "GPT Image 2로 생성" },
    { href: "/nano-banana-2", label: "Nano Banana 2로 생성" },
    { href: "/seedream-5-pro-layerize", label: "공개된 네 건의 테스트" },
    { href: "/seedance-2-0", label: "Seedance 2.0 모션 테스트" },
    { href: "/prompts", label: "제품 스틸 프롬프트" },
    { href: "/pricing", label: "가격" },
  ],
  modelEyebrow: "용도에 맞는 분리 모델",
  modelTitle: "장면에는 Seedream, 광고에는 Bria.",
  modelBody:
    "Seedream 5.0 Pro Layerize는 피사체, 소품과 배경에 적합합니다. Bria AD Delayer는 광고의 텍스트와 간단한 도형에 집중합니다. 같은 도구에서 결과를 확인하고 각 모델의 예시와 제한을 살펴보세요.",
  modelCta: "Seedream Layerize 테스트 읽기 →",
  faqEyebrow: "레이어 분리 FAQ",
  faqTitle: "이미지 한 장을 여러 레이어로 나누기 전에",
  faqBody:
    "레이어 추출, 배경 재구성, 다운로드, 화질, AI가 복원할 수 있는 범위에 대한 실무 답변입니다.",
  faqChips: ["AI 레이어 추출", "투명 PNG 레이어", "재구성 배경"],
  faqs: [
    {
      question: "AI 레이어 분리란 무엇인가요?",
      answer:
        "평면 이미지 한 장을 분석해 피사체, 제품, 소품, 텍스트 영역, 전경 디테일, 재구성 배경처럼 쓸 수 있는 시각 부분을 여러 개 반환합니다. 각 요소는 따로 편집하거나 받을 수 있습니다.",
    },
    {
      question: "레이어 분리와 누끼 / 배경 제거는 어떻게 다른가요?",
      answer:
        "배경 제거는 보통 전경 피사체 하나를 분리합니다. 레이어 분리는 여러 독립 요소와 쓸 수 있는 배경을 만들어, 장면의 여러 부분을 옮기거나 숨기거나 바꾸거나 내보낼 수 있습니다.",
    },
    {
      question: "원래 Photoshop 레이어를 복원하나요?",
      answer:
        "아니요. 평평해진 이미지에는 원래 숨겨진 레이어 구조가 없습니다. 모델은 새 편집 가능 스택을 추정하고 전경 뒤에 가려져 있던 픽셀을 생성합니다. 편집용 재구성입니다.",
    },
    {
      question: "레이어는 몇 장이 나오나요?",
      answer:
        "레이어 수는 모델과 원본 구조에 따라 자동으로 결정됩니다. 공개한 Seedream 테스트는 4, 5, 7, 8, 10개 레이어를 반환했습니다. 재구성 배경을 포함합니다. Bria는 광고 요소를 분리하며 인식된 텍스트와 도형도 반환할 수 있습니다.",
    },
    {
      question: "분리된 레이어를 다운로드할 수 있나요?",
      answer:
        "네. 투명 PNG 개별 다운로드, 레이어 매니페스트가 있는 ZIP, 캔버스 객체 배치가 가능합니다.",
    },
    {
      question: "한 번 분리하는 데 얼마인가요?",
      answer: `Seedream은 생성된 레이어 한 장당 ${PRICES.layerizePerLayer}입니다. 한 번 실행할 때 최대 ${PRICES.layerizeReserve}를 예약하고 미사용분은 반환합니다. Bria는 성공 1회당 ${PRICES.briaDelayer}입니다.`,
    },
    {
      question: "이 페이지에서 온라인으로 분리할 수 있나요?",
      answer:
        "네. 20MB 이하의 PNG, JPG, WebP를 올리고 작업을 시작할 때 로그인하면, 분리된 레이어가 이 페이지에 반환됩니다. 분리가 시작되기 전까지 이미지는 로컬에 머뭅니다.",
    },
    {
      question: "이미지를 여러 레이어로 변환하려면 어떻게 하나요?",
      answer:
        "평평한 JPG, PNG, WebP를 업로드하고 AI 레이어 분리를 실행한 뒤 재구성 배경과 투명 오브젝트 레이어를 확인하세요. 개별 PNG 또는 전체 ZIP을 받을 수 있습니다.",
    },
    {
      question: "JPG를 레이어로 변환할 수 있나요?",
      answer:
        "네. 모델이 JPG에서 새 의미 레이어 스택을 재구성합니다. JPG에는 원래 레이어 데이터가 없으므로 결과는 AI 재구성입니다.",
    },
    {
      question: "분리 레이어 픽셀이 원본보다 적을 수 있는 이유는?",
      answer:
        "모델이 작업 캔버스를 정규화하고 투명 오브젝트를 유효 범위로 자를 수 있습니다. 작은 대상은 원본 전체보다 픽셀이 적어도 됩니다. 최종 납품에 해상도가 필요하면 중요한 출력에 고화질 복원을 적용하세요.",
    },
  ],
  closeEyebrow: "두 모델, 하나의 레이어 작업 흐름",
  closeTitle: "이미지를 편집 가능한 레이어로 나누세요.",
  closeBody:
    "이미지 한 장을 올리고, 돌아온 레이어를 검토하고, 다음 편집을 쉽게 만드는 자산만 남기세요.",
  closeCta: "지금 이미지 분리 ↑",
} as const;

export const koSeedreamLayerizeCopy = {
  seoTitle: "Seedream 5.0 Pro Layerize: 평면 이미지를 레이어로 | Berryon",
  seoDescription:
    "Seedream 5.0 Pro Layerize는 평면 이미지를 편집 가능한 투명 레이어와 재구성 배경으로 나눕니다. 공개 테스트를 보고 이미지 레이어 분리를 여세요.",
  eyebrow: "NEW · AI 레이어 분리",
  h1Lead: "Seedream 5.0 Pro Layerize.",
  h1Accent: "평면 이미지가 편집 가능한 레이어로.",
  ledeBefore:
    "Seedream 5.0 Pro Layerize는 평면 이미지 한 장을 재구성 배경과 편집 가능한 투명 레이어로 나눕니다. 도구 우선 흐름은",
  ledeLinkLabel: "AI 레이어 분리",
  ledeAfter:
    "를 여세요. 즉몽(Jimeng)은 ByteDance 소비자용 앱입니다. 여기서 실행하는 것은 Seedream Layerize입니다.",
  primaryCta: "이미지 레이어 분리 열기",
  secondaryCta: "모든 실제 테스트 보기 ↓",
  heroSourceLabel: "원본 평면 이미지",
  heroLayersLabel: "편집 가능한 레이어",
  heroBackgroundLabel: "재구성 배경",
  proofHandoffEyebrow: "도구 우선",
  proofHandoffTitle: "이미지 레이어 분리를 열고 Seedream Layerize를 사용해 보세요.",
  proofHandoffBody:
    "위 스틸은 공개된 테스트입니다. 이미지 레이어 분리에서 자신의 평면 이미지를 올리고 Seedream 5.0 Pro Layerize를 선택하세요.",
  proofHandoffCta: "이미지 레이어 분리 열기 →",
  factDetails: [
    ["≤17", "API 호출당 총 레이어 (바탕 포함)", "APIMart: 바탕 1장 + 투명 PNG 레이어 최대 16장"],
    ["tested", "라이브 테스트 레이어", "성공한 입력 기준"],
    [`${PRICES.layerizePerLayer}`, "Berryon에서 생성된 레이어당", "생성된 레이어로 과금"],
  ],
  exampleNotes: {
    "watch-still-life":
      "2026년 10월 22일. 손목시계 두 개가 각각 투명 레이어로 나뉘고, 가려져 있던 어두운 상판은 다시 만들어졌습니다. 오른쪽 위 가장자리 조각도 한 층입니다. 채운 면은 생성 내용입니다.",
    "creative-workspace":
      "카메라, 커피잔, 노트북, 노트 두 권, 격자 메모, 연필, 깨끗한 책상 배경이 여덟 레이어로 나뉘었습니다. 2026년 8월 14일.",
    "great-wave":
      "모델이 호쿠사이의 큰 파도, 아래 파도, 바다, 후지산, 제문, 배 세 척, 하늘을 열 개의 의미 레이어로 나눴습니다. 2026년 8월 14일.",
    "apollo-11":
      "우주비행사, 깃발, 월면 착륙선, 깊은 우주, 재구성 월면이 다섯 개의 기록 사진 레이어로 나뉘었습니다. 2026년 8월 14일.",
  },
  cardLabels: {
    background: "재구성 배경",
    finalHeading: "최종 레이어",
    finalLayers: "레이어",
    moreLayers: "레이어 더 보기",
    original: "원본 평면 이미지",
    separateLayers: "분리된 레이어",
    source: "출처:",
  },
  decomposeEyebrow: "누끼를 넘어서",
  decomposeTitle: "장면 전체를 레이어로 분해합니다.",
  decomposeItems: [
    {
      number: "01",
      title: "시각 단위를 구분합니다",
      body: "포스터 테스트에서 모델은 제목, 부제, 디자인 카드 세 장, 푸터, 장식 반짝임을 따로 반환했습니다. 기본 마스크라면 전경과 배경 두 장으로 끝납니다.",
    },
    {
      number: "02",
      title: "가려져 있던 부분을 재구성합니다",
      body: "제거된 오브젝트 뒤에서 배경이 채워집니다. 위치 이동은 가능하지만 채워진 영역은 생성된 내용이므로 사실로 취급하지 말고 검토하세요.",
    },
    {
      number: "03",
      title: "겹침 순서와 위치를 반환합니다",
      body: "각 투명 레이어에는 겹침 순서와 바운딩 박스가 있습니다. Berryon은 그 메타데이터로 캔버스에 편집 가능한 이미지를 놓습니다. PSD보내기는 후처리입니다.",
    },
  ],
  testsEyebrow: "공개 테스트",
  testsCountLabel: "건의 공개 테스트",
  testsLayersLabel: "층의 쓸모 있는 레이어",
  testsBodyBefore: "아래 공개 테스트는",
  testsBodyAfter:
    "에서 실행했고, 평면 이미지를 재구성 배경과 투명한 편집 레이어로 나눴습니다. 손목시계 정물은 2026년 10월 22일입니다. 카메라 작업대, 가나가와 파도, 아폴로 11호는 2026년 8월 14일 테스트입니다.",
  limitsEyebrow: "제한",
  limitsTitle: "편집용 레이어입니다. 원본 파일은 복원되지 않습니다.",
  limitsBody: `손목시계 정물: 2026년 10월 22일. 카메라 작업대, 가나가와 파도, 아폴로 11호: 2026년 8월 14일. 미리보기는 1K 모드와 투명 PNG의 WebP 사본입니다. 생성된 레이어 수로 과금되며 레이어당 ${PRICES.layerizePerLayer}입니다. 한 번 실행할 때 최대 ${PRICES.layerizeReserve}를 예약하고 쓰지 않은 분은 반환됩니다.`,
  limits: [
    {
      title: "출력 해상도는 달라질 수 있습니다",
      body: "모델은 캔버스를 정규화하고 개별 오브젝트를 자릅니다. 중요한 레이어는 더 높은 품질로 다시 돌리거나 고화질 복원이 필요할 수 있습니다.",
    },
    {
      title: "배경 채움은 생성됩니다",
      body: "제거된 피사체 뒤의 픽셀은 원본에 없었습니다. 깨끗한 배경은 그럴듯한 재구성입니다.",
    },
    {
      title: "일부 입력은 거절됩니다",
      body: "안전 검사를 켠 테스트에서도 평범해 보이는 이미지가 제공자 검증에 실패했습니다. 프로덕션 UI에는 분명한 재시도와 대체 경로가 필요합니다.",
    },
    {
      title: "세부는 여전히 검토가 필요합니다",
      body: "머리카락, 유리, 반사, 작은 타이포, 로고, 정확한 제품 가장자리는 최종 아트에 쓰기 전에 확인하세요.",
    },
  ],
  sourcesEyebrow: "1차 출처",
  sourcesTitle: "공식인 것과 우리가 관찰한 것.",
  seedSourceTitle: "Seedream 5.0 Pro 공식 모델 페이지 ↗",
  seedSourceBody: "인터랙티브 편집과 레이어 분리 지원을 설명하는 공식 능력 페이지입니다.",
  apimartSourceTitle: "Seedream Layerize 엔드포인트 ↗",
  apimartSourceBody:
    "APIMart schema, 바탕 이미지 1장과 최대 16장의 투명 PNG 레이어, API 가격입니다.",
  faqEyebrow: "SEEDREAM LAYERIZE FAQ",
  faqTitle: "이미지를 레이어로 나누기 전의 질문",
  faqBody:
    "공식 모델 페이지, APIMart API 문서, 공개한 프로덕션 경로 테스트를 바탕으로 한 짧은 답입니다.",
  faqChips: ["자동 레이어 수", "투명 이미지 레이어", "재구성 배경"],
  faqs: [
    {
      question: "Seedream 5.0 Pro Layerize란 무엇인가요?",
      answer:
        "ByteDance Seedream 5.0 Pro의 레이어 분리 능력입니다. APIMart API 모델 seedream-5-0-pro는 완성 이미지를 받아 재구성 배경과, 투명도와 배치 메타데이터가 있는 독립 전경 요소를 반환합니다.",
    },
    {
      question: "Seedream 5.0 Pro는 몇 층을 반환하나요?",
      answer:
        "APIMart API 문서는 바탕 이미지 1장과 최대 16장의 투명 PNG 레이어를 반환한다고 설명합니다. 쓸모 있는 레이어 수는 이미지에 따라 달라집니다. 이 페이지의 네 테스트는 재구성 배경을 포함해 총 4, 8, 10, 5층이었습니다. 이 예시는 다른 이미지의 레이어 수를 보장하지 않습니다.",
    },
    {
      question: "누끼 / 배경 제거와 같나요?",
      answer:
        "아닙니다. 배경 제거는 보통 피사체 마스크 하나를 반환합니다. Layerize는 여러 피사체, 장면 영역, 텍스트 블록, 카드, 반사, 재구성 배경을 여러 편집 가능 레이어로 나눌 수 있습니다.",
    },
    {
      question: "API가 PSD를 반환하나요?",
      answer:
        "중요한 출력은 투명 이미지 레이어와 그 위치입니다. PSD나 캔버스 객체로 만드는 일은 기계적인 보내기 단계입니다. Berryon은 돌아온 레이어를 캔버스에 바로 놓습니다.",
    },
    {
      question: "분리된 이미지 레이어를 받을 수 있나요?",
      answer:
        "네. 이미지 레이어 분리 도구에서 각 레이어를 PNG로 받거나, 매니페스트가 있는 ZIP으로 전체를 받을 수 있습니다.",
    },
    {
      question: "한 번 분리하는 데 얼마인가요?",
      answer: `Seedream은 생성된 레이어 한 장당 ${PRICES.layerizePerLayer}입니다. 한 번 실행할 때 최대 ${PRICES.layerizeReserve}를 예약하고 생성된 레이어 수만큼 과금합니다. 시작하기 전에 이미지 레이어 분리 도구에서 가격을 확인할 수 있습니다.`,
    },
    {
      question: "분리 레이어는 픽셀 퍼펙트 복제인가요?",
      answer:
        "항상은 아닙니다. 의미적 분해와 배경 재구성입니다. 숨겨진 영역은 생성되고, 가는 가장자리는 달라질 수 있으며, 출력 크기는 선택한 모델 해상도로 정규화될 수 있습니다. 중요한 라벨, 얼굴, 제품 형태는 검토하세요.",
    },
    {
      question: "모든 이미지를 레이어로 나눌 수 있나요?",
      answer:
        "아니요. 제공자 검증에 거절되거나 쓸모없는 분해가 나오는 이미지가 있습니다. 피사체가 분명하고, 오브젝트가 나뉘며, 그래픽 패널과 강한 경계가 있는 입력이 모호하거나 강하게 섞인 구도보다 낫습니다.",
    },
  ],
  closeEyebrow: "생성된 레이어 수로 과금",
  closeTitle: "평면 이미지를 올리고 레이어를 편집하세요.",
  closeBody:
    "이미지 레이어 분리에서 Seedream 5.0 Pro Layerize를 선택한 뒤 평면 이미지를 올리세요. 투명 레이어를 따로 받거나 전체 결과를 ZIP으로 저장하세요.",
  closeCta: "이미지 레이어 분리 열기 →",
} as const;
