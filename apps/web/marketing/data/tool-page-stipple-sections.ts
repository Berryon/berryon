import type { MarketingLocale } from "../lib/i18n";
import type { ToolPageStandardSections } from "./tool-page-standard-sections";

export const localizedStippleSections: Record<MarketingLocale, ToolPageStandardSections> = {
  en: {
    useCases: [
      {
        title: "Portrait and product stipple",
        body: "Turn a close-up, sneakers, or a watch into classical ink-dot shading for editorial posts and studio references.",
      },
      {
        title: "Cafe, city, and wildlife drawings",
        body: "Reinterpret iced coffee, night lights, or a perched bird as pointillist tone on uncoated paper.",
      },
      {
        title: "A real transformation reference",
        body: "Keep the uploaded subject visible so the finished stipple can be judged against an honest source image.",
      },
    ],
    steps: [
      {
        title: "Upload one clear photo",
        body: "Choose an image with one strong subject, readable edges, and enough contrast for dotted shading.",
      },
      {
        title: "Apply the stipple direction",
        body: "Berryon automatically applies the hand-inked stipple / pointillism direction after you upload a photo.",
      },
      {
        title: "Inspect the finished drawing",
        body: "Check subject identity, dot density as shading, and paper grain before continuing in canvas.",
      },
    ],
    limits: [
      {
        title: "Not a print-shop poster",
        body: "This page is for classical ink stipple and pointillist dots, not fluorescent risograph inks, Prussian-blue cyanotype, or mid-century vintage posters.",
      },
      {
        title: "Dot shading changes detail",
        body: "Ink-dot density, paper grain, and limited tone deliberately remove photographic smoothness from the source.",
      },
      {
        title: "Use permitted photos",
        body: "Upload only images you own or have permission to transform, especially for portraits and commercial work.",
      },
    ],
  },
  "zh-CN": {
    useCases: [
      {
        title: "人像与产品点绘",
        body: "把特写、运动鞋或腕表转成适合编辑内容和工作室参考的古典墨点明暗。",
      },
      {
        title: "咖啡馆、城市与野生点彩",
        body: "用未经涂布纸上的点彩层次重新演绎冰咖啡、夜灯或停栖的鸟。",
      },
      {
        title: "可核对的真实转换",
        body: "原始上传图始终保留，方便把点绘成片与真实来源逐项比较。",
      },
    ],
    steps: [
      { title: "上传一张清晰照片", body: "选择主体明确、边缘易读，并有足够反差做点绘明暗的图片。" },
      {
        title: "应用点绘方向",
        body: "照片上传后，Berryon 会自动应用手绘墨点 / 点彩方向。",
      },
      { title: "检查最终成片", body: "进入画布前检查主体辨识度、点密度明暗与纸纹是否可信。" },
    ],
    limits: [
      {
        title: "不是印刷海报",
        body: "这个页面面向古典墨点点绘和点彩，不是荧光孔版油墨、普鲁士蓝蓝晒，也不是中世纪胶印海报。",
      },
      {
        title: "点绘明暗会损失细节",
        body: "墨点密度、纸纹和有限色调会主动去掉原照片中的光滑质感。",
      },
      {
        title: "只使用有权处理的照片",
        body: "尤其涉及人像和商业用途时，只上传自己拥有或获准转换的图片。",
      },
    ],
  },
  ja: {
    useCases: [
      {
        title: "肖像とプロダクトの点描",
        body: "クローズアップ、スニーカー、時計を、編集投稿やスタジオ参照向けの古典的なインク点の陰影に変換します。",
      },
      {
        title: "カフェ、都市、野生の点描",
        body: "アイスコーヒー、夜の明かり、枝に止まった鳥を、非塗工紙上の点彩トーンとして再解釈します。",
      },
      {
        title: "比較できる変換",
        body: "元画像を残し、完成した点描を実際の入力写真と見比べられます。",
      },
    ],
    steps: [
      {
        title: "鮮明な写真を追加",
        body: "主役が明確で輪郭を読みやすく、点の陰影に十分なコントラストがある画像を選びます。",
      },
      {
        title: "点描の方向性を適用",
        body: "写真をアップロードすると、Berryon が手描きインク点描 / 点彩の方向性を自動で適用します。",
      },
      {
        title: "完成した描画を確認",
        body: "被写体の識別性、陰影としての点の密度、紙目を確認してからキャンバスへ進みます。",
      },
    ],
    limits: [
      {
        title: "印刷ポスターではない",
        body: "このページは古典的なインク点描と点彩向けで、蛍光リソグラフインク、プルシアンブルーのサイアノタイプ、ミッドセンチュリーのヴィンテージポスターではありません。",
      },
      {
        title: "点の陰影は細部を変える",
        body: "点の密度、紙目、限られたトーンにより、写真の滑らかさは意図的に減ります。",
      },
      {
        title: "使用許可のある写真のみ",
        body: "人物や商用利用では、所有または変換許可のある写真だけを使用してください。",
      },
    ],
  },
  ko: {
    useCases: [
      {
        title: "인물과 제품 점묘",
        body: "클로즈업, 스니커즈, 시계를 편집 게시물과 스튜디오 참조용 고전 잉크 점 명암으로 바꾸세요.",
      },
      {
        title: "카페, 도시, 야생 점묘",
        body: "아이스 커피, 밤 조명, 앉은 새를 비도포지 위의 점묘 톤으로 재해석하세요.",
      },
      {
        title: "비교 가능한 변환",
        body: "원본 업로드를 유지해 완성 점묘를 실제 입력 사진과 비교할 수 있습니다.",
      },
    ],
    steps: [
      {
        title: "선명한 사진 업로드",
        body: "피사체가 분명하고 가장자리가 잘 보이며 점 명암에 충분한 대비가 있는 이미지를 선택하세요.",
      },
      {
        title: "점묘 방향 적용",
        body: "사진을 업로드하면 Berryon이 손잉크 스티플 / 점묘 방향을 자동으로 적용합니다.",
      },
      {
        title: "완성 그림 확인",
        body: "캔버스로 이동하기 전에 피사체 식별성, 명암으로서의 점 밀도, 종이결을 확인하세요.",
      },
    ],
    limits: [
      {
        title: "인쇄 포스터가 아닙니다",
        body: "이 페이지는 고전 잉크 스티플과 점묘용이며, 형광 리소그래프 잉크, 프러시안 블루 시아노타입, 미드센추리 빈티지 포스터가 아닙니다.",
      },
      {
        title: "점 명암은 디테일을 바꿉니다",
        body: "점 밀도, 종이결, 제한된 톤은 원본 사진의 매끈함을 의도적으로 줄입니다.",
      },
      {
        title: "허용된 사진만 사용",
        body: "특히 인물과 상업 작업에는 소유했거나 변환 권한이 있는 사진만 업로드하세요.",
      },
    ],
  },
};
