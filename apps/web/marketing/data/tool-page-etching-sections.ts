import type { MarketingLocale } from "../lib/i18n";
import type { ToolPageStandardSections } from "./tool-page-standard-sections";

export const localizedEtchingSections: Record<MarketingLocale, ToolPageStandardSections> = {
  en: {
    useCases: [
      {
        title: "Wildlife, architecture, and still-life etching",
        body: "Turn an owl, cathedral, violin, locomotive, orchid, or fountain pen into classical intaglio line for editorial posts and studio references.",
      },
      {
        title: "Bitten copper-plate lines instead of photographic tone",
        body: "Reinterpret the source as fine needle lines, delicate cross-hatch, plate tone, and a soft plate-mark on cream uncoated paper.",
      },
      {
        title: "A real transformation reference",
        body: "Keep the uploaded subject visible so the finished etching can be judged against an honest source image.",
      },
    ],
    steps: [
      {
        title: "Upload one clear photo",
        body: "Choose an image with one strong subject, readable edges, and enough contrast for bitten-line shading.",
      },
      {
        title: "Apply the etching direction",
        body: "Berryon automatically applies the classical intaglio / copper-plate etching direction after you upload a photo.",
      },
      {
        title: "Inspect the finished print",
        body: "Check subject identity, needle-line shading, and plate tone before continuing in canvas.",
      },
    ],
    limits: [
      {
        title: "Not another print-shop look",
        body: "This page is for classical intaglio etching: fine bitten copper-plate lines and plate tone, not woodcut gouge relief, stipple dots, Prussian-blue cyanotype, fluorescent risograph inks, or mid-century vintage posters.",
      },
      {
        title: "Etched shading changes detail",
        body: "Needle lines, cross-hatching, and wiped plate tone deliberately remove photographic smoothness from the source.",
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
        title: "野生、建筑与静物蚀刻",
        body: "把仓鸮、教堂、小提琴、蒸汽机车、兰花或钢笔转成适合编辑内容和工作室参考的古典凹版 / 铜版画。",
      },
      {
        title: "用酸蚀细线代替照片层次",
        body: "把原图重新演绎为米色未经涂布纸上的细针线、交叉排线、擦版版调和浅浅的版痕。",
      },
      {
        title: "可核对的真实转换",
        body: "原始上传图始终保留，方便把蚀刻成片与真实来源逐项比较。",
      },
    ],
    steps: [
      {
        title: "上传一张清晰照片",
        body: "选择主体明确、边缘易读，并有足够反差做凹版细线明暗的图片。",
      },
      {
        title: "应用蚀刻方向",
        body: "照片上传后，Berryon 会自动应用古典凹版 / 铜版蚀刻方向。",
      },
      { title: "检查最终成片", body: "进入画布前检查主体辨识度、针线明暗与版调是否可信。" },
    ],
    limits: [
      {
        title: "不是另一种印刷海报",
        body: "这个页面面向古典凹版蚀刻：细酸蚀铜版线和版调，不是木刻凸版刻刀线、点绘墨点、普鲁士蓝蓝晒、荧光孔版油墨，也不是中世纪胶印海报。",
      },
      {
        title: "蚀刻明暗会损失细节",
        body: "细针线、交叉排线和擦版版调会主动去掉原照片中的光滑质感。",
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
        title: "野生、建築、静物のエッチング",
        body: "フクロウ、聖堂、バイオリン、蒸気機関車、蘭、万年筆を、編集投稿やスタジオ参照向けの古典的な凹版 / 銅版画に変換します。",
      },
      {
        title: "写真の階調ではなく腐食の細線",
        body: "細い針線、繊細なクロスハッチ、プレートトーン、薄いプレートマークとして、クリーム色の非塗工紙上に再解釈します。",
      },
      {
        title: "比較できる変換",
        body: "元画像を残し、完成したエッチングを実際の入力写真と見比べられます。",
      },
    ],
    steps: [
      {
        title: "鮮明な写真を追加",
        body: "主役が明確で輪郭を読みやすく、凹版の陰影に十分なコントラストがある画像を選びます。",
      },
      {
        title: "エッチングの方向性を適用",
        body: "写真をアップロードすると、Berryon が古典的な凹版 / 銅版エッチングの方向性を自動で適用します。",
      },
      {
        title: "完成した版画を確認",
        body: "被写体の識別性、針線の陰影、プレートトーンを確認してからキャンバスへ進みます。",
      },
    ],
    limits: [
      {
        title: "別の印刷ポスターではない",
        body: "このページは古典的な凹版エッチング向けで、ウッドカットの太い彫り線、点描の点、プルシアンブルーのサイアノタイプ、蛍光リソグラフインク、ミッドセンチュリーのヴィンテージポスターではありません。",
      },
      {
        title: "エッチングの陰影は細部を変える",
        body: "針線、クロスハッチング、拭き残しのプレートトーンにより、写真の滑らかさは意図的に減ります。",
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
        title: "야생, 건축, 정물 에칭",
        body: "부엉이, 성당, 바이올린, 증기 기관차, 난초, 만년필을 편집 게시물과 스튜디오 참조용 고전 요판 / 동판화로 바꾸세요.",
      },
      {
        title: "사진 톤 대신 부식 세선",
        body: "가는 바늘 선, 섬세한 크로스해칭, 플레이트 톤, 얕은 플레이트 마크로 크림색 비도포지 위에 재해석하세요.",
      },
      {
        title: "비교 가능한 변환",
        body: "원본 업로드를 유지해 완성 에칭을 실제 입력 사진과 비교할 수 있습니다.",
      },
    ],
    steps: [
      {
        title: "선명한 사진 업로드",
        body: "피사체가 분명하고 가장자리가 잘 보이며 요판 명암에 충분한 대비가 있는 이미지를 선택하세요.",
      },
      {
        title: "에칭 방향 적용",
        body: "사진을 업로드하면 Berryon이 고전 요판 / 동판 에칭 방향을 자동으로 적용합니다.",
      },
      {
        title: "완성 판화 확인",
        body: "캔버스로 이동하기 전에 피사체 식별성, 바늘 선 명암, 플레이트 톤을 확인하세요.",
      },
    ],
    limits: [
      {
        title: "다른 인쇄 포스터가 아닙니다",
        body: "이 페이지는 고전 요판 에칭용이며, 우드컷의 굵은 조각 선, 점묘 점, 프러시안 블루 시아노타입, 형광 리소그래프 잉크, 미드센추리 빈티지 포스터가 아닙니다.",
      },
      {
        title: "에칭 명암은 디테일을 바꿉니다",
        body: "바늘 선, 크로스해칭, 닦아낸 플레이트 톤은 원본 사진의 매끈함을 의도적으로 줄입니다.",
      },
      {
        title: "허용된 사진만 사용",
        body: "특히 인물과 상업 작업에는 소유했거나 변환 권한이 있는 사진만 업로드하세요.",
      },
    ],
  },
};
