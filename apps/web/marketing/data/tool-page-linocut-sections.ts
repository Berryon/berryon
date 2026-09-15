import type { MarketingLocale } from "../lib/i18n";
import type { ToolPageStandardSections } from "./tool-page-standard-sections";

export const localizedLinocutSections: Record<MarketingLocale, ToolPageStandardSections> = {
  en: {
    useCases: [
      {
        title: "Wildlife, still life, and landscape linocut",
        body: "Turn a fox, vintage bicycle, sunflower, koi, alpine cabin, or accordion into classical linoleum block print for editorial posts and studio references.",
      },
      {
        title: "Flat ink planes instead of photographic tone",
        body: "Reinterpret the source as clean carved edges, graphic poster shapes, and a limited 1–2 color ink set on cream uncoated paper.",
      },
      {
        title: "A real transformation reference",
        body: "Keep the uploaded subject visible so the finished linocut can be judged against an honest source image.",
      },
    ],
    steps: [
      {
        title: "Upload one clear photo",
        body: "Choose an image with one strong subject, readable edges, and enough contrast for flat-plane carving.",
      },
      {
        title: "Apply the linocut direction",
        body: "Berryon automatically applies the classical linoleum block-print direction after you upload a photo.",
      },
      {
        title: "Inspect the finished print",
        body: "Check subject identity, carved edges, and cream-paper ink planes before continuing in canvas.",
      },
    ],
    limits: [
      {
        title: "Not another print-shop look",
        body: "This page is for classical linocut / linoleum block print: flat ink planes and clean carved edges on cream paper, not woodcut wood grain, intaglio etching needle lines, stipple dots, Prussian-blue cyanotype, fluorescent risograph inks, or mid-century vintage posters. It is printmaking, not industrial rubber molds.",
      },
      {
        title: "Carved planes change detail",
        body: "Limited color, large ink shapes, and clean cut edges deliberately remove photographic smoothness from the source.",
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
        title: "野生、静物与风景橡胶版画",
        body: "把狐狸、老式自行车、向日葵、锦鲤、山地木屋或手风琴转成适合编辑内容和工作室参考的古典油毡 / 橡胶凸版版画。",
      },
      {
        title: "用平涂墨面代替照片层次",
        body: "把原图重新演绎为米色未经涂布纸上的干净刻边、图形海报色块和有限的一到两套油墨。",
      },
      {
        title: "可核对的真实转换",
        body: "原始上传图始终保留，方便把橡胶版画成片与真实来源逐项比较。",
      },
    ],
    steps: [
      {
        title: "上传一张清晰照片",
        body: "选择主体明确、边缘易读，并有足够反差做平涂刻面的图片。",
      },
      {
        title: "应用橡胶版画方向",
        body: "照片上传后，Berryon 会自动应用古典油毡 / 橡胶凸版版画方向。",
      },
      { title: "检查最终成片", body: "进入画布前检查主体辨识度、刻边和米色纸上的墨面是否可信。" },
    ],
    limits: [
      {
        title: "不是另一种印刷海报",
        body: "这个页面面向古典橡胶版画 / 油毡版画：平涂墨面和干净刻边，不是木纹刻刀凸版、凹版蚀刻细针线、点绘墨点、普鲁士蓝蓝晒、荧光孔版油墨，也不是中世纪胶印海报。这里指版画油毡，不是工业橡胶模具。",
      },
      {
        title: "平涂刻面会损失细节",
        body: "有限套色、大块墨面和干净刻边会主动去掉原照片中的光滑质感。",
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
        title: "野生、静物、風景のリノカット",
        body: "キツネ、ヴィンテージ自転車、ひまわり、鯉、山小屋、アコーディオンを、編集投稿やスタジオ参照向けの古典的なリノリウム凸版に変換します。",
      },
      {
        title: "写真の階調ではなく平らなインク面",
        body: "きれいな彫り際、グラフィックなポスター形状、1〜2色の限定インクとして、クリーム色の非塗工紙上に再解釈します。",
      },
      {
        title: "比較できる変換",
        body: "元画像を残し、完成したリノカットを実際の入力写真と見比べられます。",
      },
    ],
    steps: [
      {
        title: "鮮明な写真を追加",
        body: "主役が明確で輪郭を読みやすく、平らな彫り面に十分なコントラストがある画像を選びます。",
      },
      {
        title: "リノカットの方向性を適用",
        body: "写真をアップロードすると、Berryon が古典的なリノリウム凸版の方向性を自動で適用します。",
      },
      {
        title: "完成した版画を確認",
        body: "被写体の識別性、彫り際、クリーム色の紙のインク面を確認してからキャンバスへ進みます。",
      },
    ],
    limits: [
      {
        title: "別の印刷ポスターではない",
        body: "このページは古典的なリノカット / リノリウム凸版向けで、ウッドカットの木目、凹版エッチングの細針線、点描の点、プルシアンブルーのサイアノタイプ、蛍光リソグラフインク、ミッドセンチュリーのヴィンテージポスターではありません。版画用リノリウムであり、工業用ゴム型ではありません。",
      },
      {
        title: "平らな彫り面は細部を変える",
        body: "限定色、大きなインク面、きれいな切り際により、写真の滑らかさは意図的に減ります。",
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
        title: "야생, 정물, 풍경 리노컷",
        body: "여우, 빈티지 자전거, 해바라기, 비단잉어, 산장, 아코디언을 편집 게시물과 스튜디오 참조용 고전 리놀륨 볼록 판화로 바꾸세요.",
      },
      {
        title: "사진 톤 대신 평평한 잉크 면",
        body: "깨끗한 조각 가장자리, 그래픽 포스터 형태, 1–2색 한정 잉크로 크림색 비도포지 위에 재해석하세요.",
      },
      {
        title: "비교 가능한 변환",
        body: "원본 업로드를 유지해 완성 리노컷을 실제 입력 사진과 비교할 수 있습니다.",
      },
    ],
    steps: [
      {
        title: "선명한 사진 업로드",
        body: "피사체가 분명하고 가장자리가 잘 보이며 평평한 조각 면에 충분한 대비가 있는 이미지를 선택하세요.",
      },
      {
        title: "리노컷 방향 적용",
        body: "사진을 업로드하면 Berryon이 고전 리놀륨 볼록 판화 방향을 자동으로 적용합니다.",
      },
      {
        title: "완성 판화 확인",
        body: "캔버스로 이동하기 전에 피사체 식별성, 조각 가장자리, 크림색 종이 잉크 면을 확인하세요.",
      },
    ],
    limits: [
      {
        title: "다른 인쇄 포스터가 아닙니다",
        body: "이 페이지는 고전 리노컷 / 리놀륨 볼록 판화용이며, 우드컷 나무결, 요판 에칭 바늘 선, 점묘 점, 프러시안 블루 시아노타입, 형광 리소그래프 잉크, 미드센추리 빈티지 포스터가 아닙니다. 판화용 리놀륨이며 공업용 고무 몰드가 아닙니다.",
      },
      {
        title: "평평한 조각 면은 디테일을 바꿉니다",
        body: "제한된 색, 큰 잉크 면, 깨끗한 절단 가장자리는 원본 사진의 매끈함을 의도적으로 줄입니다.",
      },
      {
        title: "허용된 사진만 사용",
        body: "특히 인물과 상업 작업에는 소유했거나 변환 권한이 있는 사진만 업로드하세요.",
      },
    ],
  },
};
