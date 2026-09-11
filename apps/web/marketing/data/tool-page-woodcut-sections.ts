import type { MarketingLocale } from "../lib/i18n";
import type { ToolPageStandardSections } from "./tool-page-standard-sections";

export const localizedWoodcutSections: Record<MarketingLocale, ToolPageStandardSections> = {
  en: {
    useCases: [
      {
        title: "Coast, still life, and wildlife woodcut",
        body: "Turn a lighthouse, teapot, helmet, raven, typewriter, or tall ship into classical relief ink for editorial posts and studio references.",
      },
      {
        title: "Carved lines instead of photographic tone",
        body: "Reinterpret the source as bold gouge marks, cross-hatching, and wood grain on cream uncoated paper.",
      },
      {
        title: "A real transformation reference",
        body: "Keep the uploaded subject visible so the finished woodcut can be judged against an honest source image.",
      },
    ],
    steps: [
      {
        title: "Upload one clear photo",
        body: "Choose an image with one strong subject, readable edges, and enough contrast for carved shading.",
      },
      {
        title: "Apply the woodcut direction",
        body: "Berryon automatically applies the classical woodcut / relief-print direction after you upload a photo.",
      },
      {
        title: "Inspect the finished print",
        body: "Check subject identity, gouge-line shading, and paper grain before continuing in canvas.",
      },
    ],
    limits: [
      {
        title: "Not another print-shop look",
        body: "This page is for classical woodcut relief: carved gouge lines and wood-grain ink, not stipple dots, Prussian-blue cyanotype, fluorescent risograph inks, or mid-century vintage posters.",
      },
      {
        title: "Carved shading changes detail",
        body: "Gouge lines, cross-hatching, and limited tone deliberately remove photographic smoothness from the source.",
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
        title: "海岸、静物与野生木刻",
        body: "把灯塔、陶壶、头盔、乌鸦、打字机或帆船转成适合编辑内容和工作室参考的古典凸版木刻。",
      },
      {
        title: "用刻线代替照片层次",
        body: "把原图重新演绎为米色未经涂布纸上的粗刻刀痕迹、交叉排线和木纹墨色。",
      },
      {
        title: "可核对的真实转换",
        body: "原始上传图始终保留，方便把木刻成片与真实来源逐项比较。",
      },
    ],
    steps: [
      { title: "上传一张清晰照片", body: "选择主体明确、边缘易读，并有足够反差做刻线明暗的图片。" },
      {
        title: "应用木刻方向",
        body: "照片上传后，Berryon 会自动应用古典木刻 / 凸版版画方向。",
      },
      { title: "检查最终成片", body: "进入画布前检查主体辨识度、刻线明暗与纸纹是否可信。" },
    ],
    limits: [
      {
        title: "不是另一种印刷海报",
        body: "这个页面面向古典木刻凸版：刻刀线条和木纹墨色，不是点绘墨点、普鲁士蓝蓝晒、荧光孔版油墨，也不是中世纪胶印海报。",
      },
      {
        title: "刻线明暗会损失细节",
        body: "刻刀线条、交叉排线和有限色调会主动去掉原照片中的光滑质感。",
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
        title: "海岸、静物、野生のウッドカット",
        body: "灯台、急須、ヘルメット、カラス、タイプライター、帆船を、編集投稿やスタジオ参照向けの古典的なレリーフインクに変換します。",
      },
      {
        title: "写真の階調ではなく彫りの線",
        body: "太い彫刻痕、クロスハッチング、木目のインクとして、クリーム色の非塗工紙上に再解釈します。",
      },
      {
        title: "比較できる変換",
        body: "元画像を残し、完成したウッドカットを実際の入力写真と見比べられます。",
      },
    ],
    steps: [
      {
        title: "鮮明な写真を追加",
        body: "主役が明確で輪郭を読みやすく、彫りの陰影に十分なコントラストがある画像を選びます。",
      },
      {
        title: "ウッドカットの方向性を適用",
        body: "写真をアップロードすると、Berryon が古典的なウッドカット / レリーフ版画の方向性を自動で適用します。",
      },
      {
        title: "完成した版画を確認",
        body: "被写体の識別性、彫り線の陰影、紙目を確認してからキャンバスへ進みます。",
      },
    ],
    limits: [
      {
        title: "別の印刷ポスターではない",
        body: "このページは古典的なウッドカットのレリーフ向けで、点描の点、プルシアンブルーのサイアノタイプ、蛍光リソグラフインク、ミッドセンチュリーのヴィンテージポスターではありません。",
      },
      {
        title: "彫りの陰影は細部を変える",
        body: "彫り線、クロスハッチング、限られたトーンにより、写真の滑らかさは意図的に減ります。",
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
        title: "해안, 정물, 야생 우드컷",
        body: "등대, 주전자, 헬멧, 까마귀, 타자기, 범선을 편집 게시물과 스튜디오 참조용 고전 부조 잉크로 바꾸세요.",
      },
      {
        title: "사진 톤 대신 조각 선",
        body: "굵은 조각 자국, 크로스해칭, 나무결 잉크로 크림색 비도포지 위에 재해석하세요.",
      },
      {
        title: "비교 가능한 변환",
        body: "원본 업로드를 유지해 완성 우드컷을 실제 입력 사진과 비교할 수 있습니다.",
      },
    ],
    steps: [
      {
        title: "선명한 사진 업로드",
        body: "피사체가 분명하고 가장자리가 잘 보이며 조각 명암에 충분한 대비가 있는 이미지를 선택하세요.",
      },
      {
        title: "우드컷 방향 적용",
        body: "사진을 업로드하면 Berryon이 고전 우드컷 / 부조 판화 방향을 자동으로 적용합니다.",
      },
      {
        title: "완성 판화 확인",
        body: "캔버스로 이동하기 전에 피사체 식별성, 조각 선 명암, 종이결을 확인하세요.",
      },
    ],
    limits: [
      {
        title: "다른 인쇄 포스터가 아닙니다",
        body: "이 페이지는 고전 우드컷 부조용이며, 점묘 점, 프러시안 블루 시아노타입, 형광 리소그래프 잉크, 미드센추리 빈티지 포스터가 아닙니다.",
      },
      {
        title: "조각 명암은 디테일을 바꿉니다",
        body: "조각 선, 크로스해칭, 제한된 톤은 원본 사진의 매끈함을 의도적으로 줄입니다.",
      },
      {
        title: "허용된 사진만 사용",
        body: "특히 인물과 상업 작업에는 소유했거나 변환 권한이 있는 사진만 업로드하세요.",
      },
    ],
  },
};
