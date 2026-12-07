import type { MarketingLocale } from "../lib/i18n";
import type { ToolPageStandardSections } from "./tool-page-standard-sections";

export const localizedCyanotypeSections: Record<MarketingLocale, ToolPageStandardSections> = {
  en: {
    useCases: [
      {
        title: "Lace and architecture photograms",
        body: "Turn a window, facade, or lace silhouette into a Prussian-blue UV print for editorial posts and studio references.",
      },
      {
        title: "Botanical and still-life blueprints",
        body: "Reinterpret ferns, leaves, shells, or glassware as pale silhouettes on handmade cyanotype paper.",
      },
      {
        title: "A real transformation reference",
        body: "Keep the uploaded subject visible so the finished cyanotype can be judged against an honest source image.",
      },
    ],
    steps: [
      {
        title: "Upload one clear photo",
        body: "Choose an image with one strong silhouette, readable edges, and enough contrast for a photogram.",
      },
      {
        title: "Apply the cyanotype direction",
        body: "Berryon automatically applies the Prussian-blue photogram direction after you upload a photo.",
      },
      {
        title: "Inspect the finished print",
        body: "Check silhouette fidelity, paper grain, chemical wash, and contrast before continuing in canvas.",
      },
    ],
    limits: [
      {
        title: "Cyanotype only",
        body: "This page makes cyanotype photograms in blueprint blue. Mid-century offset posters and fluorescent risograph inks each have their own tool.",
      },
      {
        title: "Photogram texture changes detail",
        body: "Chemical wash, paper grain, and high-contrast silhouettes deliberately remove photographic smoothness from the source.",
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
        title: "蕾丝与建筑光影图",
        body: "把窗景、立面或蕾丝剪影转成适合编辑内容和工作室参考的普鲁士蓝紫外晒印。",
      },
      {
        title: "植物与静物蓝图",
        body: "用手工蓝晒纸上的浅色剪影重新演绎蕨类、叶片、贝壳或玻璃器皿。",
      },
      {
        title: "可核对的真实转换",
        body: "原始上传图始终保留，方便把蓝晒成片与真实来源逐项比较。",
      },
    ],
    steps: [
      { title: "上传一张清晰照片", body: "选择剪影明确、边缘易读，并有足够反差做光影图的图片。" },
      {
        title: "应用蓝晒方向",
        body: "照片上传后，Berryon 会自动应用普鲁士蓝光影图方向。",
      },
      { title: "检查最终成片", body: "进入画布前检查剪影、纸纹、化学冲洗与对比是否可信。" },
    ],
    limits: [
      {
        title: "只做蓝晒",
        body: "这个页面制作蓝晒光影图和蓝图纸蓝色。中世纪胶印海报和荧光孔版油墨各有独立的工具页。",
      },
      {
        title: "光影图纹理会损失细节",
        body: "化学冲洗、纸纹和高反差剪影会主动去掉原照片中的光滑质感。",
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
        title: "レースと建築のフォトグラム",
        body: "窓、ファサード、レースのシルエットを、編集投稿やスタジオ参照向けのプルシアンブルー紫外線プリントに変換します。",
      },
      {
        title: "植物と静物のブループリント",
        body: "シダ、葉、貝殻、ガラス器を手漉きサイアノタイプ紙上の淡いシルエットとして再解釈します。",
      },
      {
        title: "比較できる変換",
        body: "元画像を残し、完成したサイアノタイプを実際の入力写真と見比べられます。",
      },
    ],
    steps: [
      {
        title: "鮮明な写真を追加",
        body: "シルエットが明確で輪郭を読みやすく、フォトグラムに十分なコントラストがある画像を選びます。",
      },
      {
        title: "サイアノタイプの方向性を適用",
        body: "写真をアップロードすると、Berryon がプルシアンブルーのフォトグラム方向性を自動で適用します。",
      },
      {
        title: "完成した印刷表現を確認",
        body: "シルエット、紙目、薬品ウォッシュ、コントラストを確認してからキャンバスへ進みます。",
      },
    ],
    limits: [
      {
        title: "サイアノタイプ専用",
        body: "このページではサイアノタイプのフォトグラムを青写真の青で作れます。ミッドセンチュリーのオフセットポスターと蛍光リソグラフインクには、それぞれ専用ページがあります。",
      },
      {
        title: "フォトグラム質感は細部を変える",
        body: "薬品ウォッシュ、紙目、高コントラストのシルエットにより、写真の滑らかさは意図的に減ります。",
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
        title: "레이스와 건축 포토그램",
        body: "창, 입면, 레이스 실루엣을 편집 게시물과 스튜디오 참조용 프러시안 블루 자외선 인화로 바꾸세요.",
      },
      {
        title: "식물과 정물 블루프린트",
        body: "고사리, 잎, 조개, 유리그릇을 수제 시아노타입 용지 위의 옅은 실루엣으로 재해석하세요.",
      },
      {
        title: "비교 가능한 변환",
        body: "원본 업로드를 유지해 완성 시아노타입을 실제 입력 사진과 비교할 수 있습니다.",
      },
    ],
    steps: [
      {
        title: "선명한 사진 업로드",
        body: "실루엣이 분명하고 가장자리가 잘 보이며 포토그램에 충분한 대비가 있는 이미지를 선택하세요.",
      },
      {
        title: "시아노타입 방향 적용",
        body: "사진을 업로드하면 Berryon이 프러시안 블루 포토그램 방향을 자동으로 적용합니다.",
      },
      {
        title: "완성 인화물 확인",
        body: "캔버스로 이동하기 전에 실루엣, 종이결, 화학 워시, 대비를 확인하세요.",
      },
    ],
    limits: [
      {
        title: "시아노타입 전용",
        body: "이 페이지는 청사진 블루의 시아노타입 포토그램을 만듭니다. 미드센추리 오프셋 포스터와 형광 리소그래프 잉크는 각각 전용 도구가 있습니다.",
      },
      {
        title: "포토그램 질감은 디테일을 바꿉니다",
        body: "화학 워시, 종이결, 고대비 실루엣은 원본 사진의 매끈함을 의도적으로 줄입니다.",
      },
      {
        title: "허용된 사진만 사용",
        body: "특히 인물과 상업 작업에는 소유했거나 변환 권한이 있는 사진만 업로드하세요.",
      },
    ],
  },
};
