import type { MarketingLocale } from "../lib/i18n";
import type { ToolPageExampleSection } from "./tool-page-examples";

const productPhotographyExamples: Record<MarketingLocale, ToolPageExampleSection> = {
  en: {
    eyebrow: "PRODUCT PHOTOGRAPHY PROOFS",
    title: "One phone snapshot, studio white and editorial lifestyle.",
    body: "Real before-and-after runs generated with this page's workflow. Inspect label spelling, cap geometry, and grounded shadows before publishing to a storefront.",
    beforeLabel: "PHONE PHOTO",
    afterLabel: "STUDIO RESULT",
    examples: [
      {
        title: "Kitchen snapshot to clean e-commerce studio shot",
        note: "Removes the countertop clutter and uneven indoor light while preserving the amber bottle proportions and 'SOLIS / BOTANICAL SERUM / 30ml' typography.",
        beforeSrc: "/ai-product-photography/source-01.webp",
        afterSrc: "/ai-product-photography/result-01.webp",
        beforeAlt:
          "Casual phone snapshot of a SOLIS amber skincare dropper bottle on a kitchen counter",
        afterAlt:
          "Clean studio e-commerce photograph of the same SOLIS amber skincare dropper bottle",
        aspectRatio: "4 / 5",
      },
      {
        title: "Same bottle placed on sunlit travertine stone",
        note: "Shows how one source photo supports both marketplace white-background shots and warm editorial lifestyle sets without reshoots.",
        beforeSrc: "/ai-product-photography/source-01.webp",
        afterSrc: "/ai-product-photography/result-01-lifestyle.webp",
        beforeAlt: "Casual phone snapshot of the SOLIS dropper bottle before lifestyle restaging",
        afterAlt: "Editorial sunlit travertine studio photograph of the same SOLIS dropper bottle",
        aspectRatio: "4 / 5",
      },
      {
        title: "Desk snapshot to architectural studio drinkware shot",
        note: "Clears cables and desk background while keeping the sage matte ceramic finish, lid geometry, and 'KOVA' vertical lettering intact.",
        beforeSrc: "/ai-product-photography/source-02.webp",
        afterSrc: "/ai-product-photography/result-02.webp",
        beforeAlt: "Casual desk phone photo of a sage KOVA travel coffee tumbler beside a laptop",
        afterAlt: "Studio commercial product photograph of the same KOVA travel coffee tumbler",
        aspectRatio: "4 / 5",
      },
    ],
  },
  "zh-CN": {
    eyebrow: "AI 商品摄影实测样例",
    title: "同一张手机实拍图，出白底棚拍与场景大片。",
    body: "以下为使用本页工作流生成的真实前后对比。上架店铺前，请重点核对包装标签文字、瓶身比例与接地阴影。",
    beforeLabel: "手机原图",
    afterLabel: "棚拍成图",
    examples: [
      {
        title: "厨房杂乱实拍 → 干净电商棚拍图",
        note: "去掉台面杂物与杂乱室内光，尽量保留琥珀色滴管瓶外形以及 SOLIS / BOTANICAL SERUM / 30ml 包装字样。",
        beforeSrc: "/ai-product-photography/source-01.webp",
        afterSrc: "/ai-product-photography/result-01.webp",
        beforeAlt: "放在厨房台面上的 SOLIS 琥珀色精华瓶手机实拍原图",
        afterAlt: "同一瓶 SOLIS 精华液的干净棚拍电商商品图",
        aspectRatio: "4 / 5",
      },
      {
        title: "同一原图 → 暖光洞石场景主图",
        note: "验证同一商品原图既能出标准白底/浅灰棚拍，也能拓展到自然光石材生活场景，减少重复棚拍成本。",
        beforeSrc: "/ai-product-photography/source-01.webp",
        afterSrc: "/ai-product-photography/result-01-lifestyle.webp",
        beforeAlt: "场景图制作前的 SOLIS 精华瓶手机原图",
        afterAlt: "放在暖光洞石底座上的同一瓶 SOLIS 精华液场景大片",
        aspectRatio: "4 / 5",
      },
      {
        title: "办公桌随手拍 → 质感商业饮具棚拍",
        note: "去除充电线和电脑边缘，保持鼠尾草绿哑光杯身、杯盖结构与 KOVA 竖排字样。",
        beforeSrc: "/ai-product-photography/source-02.webp",
        afterSrc: "/ai-product-photography/result-02.webp",
        beforeAlt: "放在办公桌电脑旁的 KOVA 随行咖啡杯手机原图",
        afterAlt: "同一只 KOVA 随行咖啡杯的商业棚拍成品图",
        aspectRatio: "4 / 5",
      },
    ],
  },
  ja: {
    eyebrow: "商品写真の前後例",
    title: "スマホ写真1枚から、スタジオ撮影とシーン撮影へ。",
    body: "このページのワークフローで生成した前後比較です。掲載前にラベル文字、形状、接地影を確認してください。",
    beforeLabel: "スマホ写真",
    afterLabel: "スタジオ結果",
    examples: [
      {
        title: "キッチン写真からECスタジオ写真へ",
        note: "背景の生活感を除き、ボトル形状とラベル文字（SOLIS / BOTANICAL SERUM / 30ml）を保ちます。",
        beforeSrc: "/ai-product-photography/source-01.webp",
        afterSrc: "/ai-product-photography/result-01.webp",
        beforeAlt: "キッチンカウンター上のSOLIS美容液ボトルのスマホ写真",
        afterAlt: "同じSOLIS美容液ボトルのスタジオ商品写真",
        aspectRatio: "4 / 5",
      },
      {
        title: "同じ1枚から自然光のライフスタイル撮影へ",
        note: "1枚の商品写真から白背景とトラバーチン石材のシーン写真を両方作成できます。",
        beforeSrc: "/ai-product-photography/source-01.webp",
        afterSrc: "/ai-product-photography/result-01-lifestyle.webp",
        beforeAlt: "ライフスタイル撮影前のSOLISボトル元写真",
        afterAlt: "自然光と石材背景のSOLISボトル商品写真",
        aspectRatio: "4 / 5",
      },
      {
        title: "デスク写真から商業スタジオカットへ",
        note: "ケーブルやPC背景を除き、セージ色の質感とKOVAロゴを保ったまま撮影します。",
        beforeSrc: "/ai-product-photography/source-02.webp",
        afterSrc: "/ai-product-photography/result-02.webp",
        beforeAlt: "デスク上のKOVAタンブラーのスマホ写真",
        afterAlt: "同じKOVAタンブラーのスタジオ商品写真",
        aspectRatio: "4 / 5",
      },
    ],
  },
  ko: {
    eyebrow: "상품 사진 전후 예시",
    title: "스마트폰 사진 한 장으로 스튜디오 컷과 연출 컷까지.",
    body: "이 페이지 워크플로로 생성한 실제 전후 비교입니다. 스토어 등록 전 라벨 문구와 형태, 그림자를 확인하세요.",
    beforeLabel: "원본 사진",
    afterLabel: "스튜디오 결과",
    examples: [
      {
        title: "주방 스냅샷에서 깔끔한 커머스 스튜디오 컷으로",
        note: "주변 배경을 정리하고 병 형태와 SOLIS / BOTANICAL SERUM / 30ml 라벨을 유지합니다.",
        beforeSrc: "/ai-product-photography/source-01.webp",
        afterSrc: "/ai-product-photography/result-01.webp",
        beforeAlt: "주방 조리대 위 SOLIS 앰플 병 스마트폰 원본 사진",
        afterAlt: "같은 SOLIS 앰플 병의 깔끔한 스튜디오 상품 사진",
        aspectRatio: "4 / 5",
      },
      {
        title: "같은 원본으로 자연광 라이프스타일 컷 제작",
        note: "원본 한 장으로 기본 스튜디오 컷과 트래버틴 스톤 연출 컷을 모두 만들 수 있습니다.",
        beforeSrc: "/ai-product-photography/source-01.webp",
        afterSrc: "/ai-product-photography/result-01-lifestyle.webp",
        beforeAlt: "연출 촬영 전 SOLIS 병 원본 사진",
        afterAlt: "자연광 트래버틴 스톤 위의 같은 SOLIS 병 연출 사진",
        aspectRatio: "4 / 5",
      },
      {
        title: "책상 스냅샷에서 텀블러 스튜디오 컷으로",
        note: "케이블과 노트북 배경을 정리하면서 세이지 컬러와 KOVA 로고를 유지합니다.",
        beforeSrc: "/ai-product-photography/source-02.webp",
        afterSrc: "/ai-product-photography/result-02.webp",
        beforeAlt: "책상 위 KOVA 텀블러 원본 스냅샷",
        afterAlt: "같은 KOVA 텀블러의 상업용 스튜디오 사진",
        aspectRatio: "4 / 5",
      },
    ],
  },
};

const photoRestorationExamples: Record<MarketingLocale, ToolPageExampleSection> = {
  en: {
    eyebrow: "PHOTO RESTORATION PROOFS",
    title: "Creases, scratches, and color fade cleaned—faces preserved.",
    body: "Real before-and-after restoration runs using this page's prompt. Compare facial identity, clothing folds, and natural grain closely before printing or animating.",
    beforeLabel: "DAMAGED SCAN",
    afterLabel: "RESTORED PHOTO",
    examples: [
      {
        title: "1960s creased porch portrait",
        note: "Clears the diagonal paper fold, dust specks, and sepia fade while keeping both faces, expressions, and period clothing recognizable.",
        beforeSrc: "/photo-restoration/source-01.webp",
        afterSrc: "/photo-restoration/result-01.webp",
        beforeAlt: "Faded and creased 1960s vintage family portrait on a wooden porch",
        afterAlt: "Restored clear photograph of the same couple on the wooden porch",
        aspectRatio: "4 / 5",
      },
      {
        title: "1980s faded park snapshot",
        note: "Removes white surface scratches, haze, and magenta color cast while recovering crisp natural detail without plastic skin smoothing.",
        beforeSrc: "/photo-restoration/source-02.webp",
        afterSrc: "/photo-restoration/result-02.webp",
        beforeAlt: "Faded, scratched 1980s color snapshot of a man with a bicycle in a park",
        afterAlt: "Restored true-color photograph of the same man and bicycle in the park",
        aspectRatio: "4 / 5",
      },
    ],
  },
  "zh-CN": {
    eyebrow: "老照片修复实测样例",
    title: "去除折痕、划痕与偏色，保留原本样貌。",
    body: "以下为使用本页修复指令生成的真实前后对比。打印或制作动态视频前，请对照原图核对五官与衣物细节。",
    beforeLabel: "受损旧照",
    afterLabel: "修复结果",
    examples: [
      {
        title: "1960 年代折痕褪色合影修复",
        note: "清理斜向折痕、灰尘斑点与泛黄低对比度，保持两位老人的面部神态、服饰和门廊环境。",
        beforeSrc: "/photo-restoration/source-01.webp",
        afterSrc: "/photo-restoration/result-01.webp",
        beforeAlt: "带折痕与泛黄褪色的 1960 年代老夫妇门廊合影旧照",
        afterAlt: "修复清晰后的同一张门廊合影照片",
        aspectRatio: "4 / 5",
      },
      {
        title: "1980 年代偏色划痕彩照修复",
        note: "消除白色划痕、灰雾和洋红偏色，恢复自然清晰的色彩与胶片质感，不出现塑料磨皮。",
        beforeSrc: "/photo-restoration/source-02.webp",
        afterSrc: "/photo-restoration/result-02.webp",
        beforeAlt: "褪色偏红且有细小划痕的 1980 年代公园单车彩照",
        afterAlt: "修复后色彩自然的同一张公园照片",
        aspectRatio: "4 / 5",
      },
    ],
  },
  ja: {
    eyebrow: "写真修復の前後例",
    title: "折れ・傷・色あせを修復し、元の表情を守る。",
    body: "このページの修復プロンプトで生成した前後比較です。印刷や動画化の前に顔立ちや細部を確認してください。",
    beforeLabel: "元の古い写真",
    afterLabel: "修復後の写真",
    examples: [
      {
        title: "1960年代の折れ目入り家族写真",
        note: "斜めの折り目やホコリ、セピア退色を取り除き、二人の表情と服装を自然に保ちます。",
        beforeSrc: "/photo-restoration/source-01.webp",
        afterSrc: "/photo-restoration/result-01.webp",
        beforeAlt: "折れ目と色あせがある1960年代の古い家族写真",
        afterAlt: "傷と色あせを修復した同じ家族写真",
        aspectRatio: "4 / 5",
      },
      {
        title: "1980年代の色あせたカラー写真",
        note: "細かい白い傷や色かぶりを整え、自然なフィルム質感を保ったまま鮮明にします。",
        beforeSrc: "/photo-restoration/source-02.webp",
        afterSrc: "/photo-restoration/result-02.webp",
        beforeAlt: "色あせと傷がある1980年代の公園のスナップ写真",
        afterAlt: "自然な色味に修復した同じ公園の写真",
        aspectRatio: "4 / 5",
      },
    ],
  },
  ko: {
    eyebrow: "사진 복원 전후 예시",
    title: "접힘, 긁힘, 색 바램을 복원하고 원래 얼굴을 유지합니다.",
    body: "이 페이지 복원 프롬프트로 생성한 실제 전후 비교입니다. 인화하거나 영상으로 만들기 전에 얼굴과 디테일을 확인하세요.",
    beforeLabel: "손상된 원본",
    afterLabel: "복원된 사진",
    examples: [
      {
        title: "1960년대 접힌 가족 사진 복원",
        note: "대각선 접힘 자국, 먼지, 빛바랜 색감을 정리하면서 두 사람의 표정과 옷차림을 유지합니다.",
        beforeSrc: "/photo-restoration/source-01.webp",
        afterSrc: "/photo-restoration/result-01.webp",
        beforeAlt: "접힘과 색 바램이 있는 1960년대 오래된 가족 사진",
        afterAlt: "손상을 복원한 같은 가족 사진",
        aspectRatio: "4 / 5",
      },
      {
        title: "1980년대 빛바랜 컬러 스냅 복원",
        note: "하얀 긁힘과 붉은 변색을 제거하고 과도한 보정 없이 자연스러운 선명도를 되살립니다.",
        beforeSrc: "/photo-restoration/source-02.webp",
        afterSrc: "/photo-restoration/result-02.webp",
        beforeAlt: "변색과 긁힘이 있는 1980년대 공원 컬러 사진",
        afterAlt: "자연스러운 색감으로 복원된 같은 공원 사진",
        aspectRatio: "4 / 5",
      },
    ],
  },
};

export function getProductPhotographyExamples(locale: MarketingLocale): ToolPageExampleSection {
  return productPhotographyExamples[locale];
}

export function getPhotoRestorationExamples(locale: MarketingLocale): ToolPageExampleSection {
  return photoRestorationExamples[locale];
}
