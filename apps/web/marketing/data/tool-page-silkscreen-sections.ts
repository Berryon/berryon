import type { MarketingLocale } from "../lib/i18n";
import type { ToolPageStandardSections } from "./tool-page-standard-sections";

export const localizedSilkscreenSections: Record<MarketingLocale, ToolPageStandardSections> = {
  en: {
    useCases: [
      {
        title: "Object, street, and still-life silkscreen",
        body: "Turn an electric guitar, instant camera, vinyl record, yellow taxi, chili peppers, or boombox into classical screen print / Warhol pop print for editorial posts and studio references.",
      },
      {
        title: "Limited spot-color screens instead of photographic tone",
        body: "Reinterpret the source as 2–4 flat matte inks, bold graphic shapes, posterized tones, and optional slight misregistration on cream or poster paper.",
      },
      {
        title: "A real transformation reference",
        body: "Keep the uploaded subject visible so the finished silkscreen can be judged against an honest source image.",
      },
    ],
    steps: [
      {
        title: "Upload one clear photo",
        body: "Choose an image with one strong subject, readable edges, and enough contrast for posterized spot screens.",
      },
      {
        title: "Apply the silkscreen direction",
        body: "Berryon automatically applies the classical silkscreen / screen-print direction after you upload a photo.",
      },
      {
        title: "Inspect the finished print",
        body: "Check subject identity, flat ink screens, and cream-paper color layers before continuing in canvas.",
      },
    ],
    limits: [
      {
        title: "Silkscreen only",
        body: "This page makes classical silkscreen / screen prints: 2–4 matte spot-color screens and bold graphic shapes on cream or poster paper. Linocut, woodcut, etching, stipple, cyanotype, risograph, and vintage poster looks each have their own tool. Silkscreen here means the printmaking technique. Industrial garment color separation, film positives, mesh LPI, and underbase are out of scope.",
      },
      {
        title: "Posterized screens change detail",
        body: "Limited color, flat ink shapes, and optional slight misregistration deliberately remove photographic smoothness from the source.",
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
        title: "物件、街景与静物丝网印刷",
        body: "把电吉他、拍立得、黑胶、黄色出租车、辣椒静物或收录机转成适合编辑内容和工作室参考的古典丝网印刷 / 波普套色网印。",
      },
      {
        title: "用有限专色网印代替照片层次",
        body: "把原图重新演绎为米色或海报纸上的二到四套哑光平涂油墨、大胆图形色块、海报化层次和可选的轻微套色错位。",
      },
      {
        title: "可核对的真实转换",
        body: "原始上传图始终保留，方便把丝印成片与真实来源逐项比较。",
      },
    ],
    steps: [
      {
        title: "上传一张清晰照片",
        body: "选择主体明确、边缘易读，并有足够反差做海报化专色分版的图片。",
      },
      {
        title: "应用丝网印刷方向",
        body: "照片上传后，Berryon 会自动应用古典丝网印刷 / 波普丝印方向。",
      },
      {
        title: "检查最终成片",
        body: "进入画布前检查主体辨识度、平涂网印层和米色纸上的套色是否可信。",
      },
    ],
    limits: [
      {
        title: "只做丝网印刷",
        body: "这个页面制作古典丝网印刷 / 波普丝印：二到四套哑光专色和平涂图形。油毡版画、木刻、蚀刻、点绘、蓝晒、孔版印刷和复古海报各有独立的工具页。这里的丝印指版画技法，工业成衣分色、阳片、网目 LPI 和白浆底不在范围内。",
      },
      {
        title: "海报化网印会损失细节",
        body: "有限套色、平涂色块和可选的轻微套色错位会主动去掉原照片中的光滑质感。",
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
        title: "オブジェ、街、静物のシルクスクリーン",
        body: "エレキギター、インスタントカメラ、レコード、黄色いタクシー、唐辛子、ブームボックスを、編集投稿やスタジオ参照向けの古典的なスクリーン印刷 / ポップアート版画に変換します。",
      },
      {
        title: "写真の階調ではなく限定スポットインク",
        body: "2〜4色のマットな平らなインク、大胆なグラフィック形状、ポスタライズ、任意のわずかな見当ズレとして、クリーム色またはポスター紙上に再解釈します。",
      },
      {
        title: "比較できる変換",
        body: "元画像を残し、完成したシルクスクリーンを実際の入力写真と見比べられます。",
      },
    ],
    steps: [
      {
        title: "鮮明な写真を追加",
        body: "主役が明確で輪郭を読みやすく、ポスタライズしたスポットスクリーンに十分なコントラストがある画像を選びます。",
      },
      {
        title: "シルクスクリーンの方向性を適用",
        body: "写真をアップロードすると、Berryon が古典的なシルクスクリーン / スクリーン印刷の方向性を自動で適用します。",
      },
      {
        title: "完成した版画を確認",
        body: "被写体の識別性、平らなインク面、クリーム色の紙の色層を確認してからキャンバスへ進みます。",
      },
    ],
    limits: [
      {
        title: "シルクスクリーン専用",
        body: "このページでは古典的なシルクスクリーン / スクリーン印刷を作れます。2〜4色のマットなスポットカラーと大胆なグラフィック形状が特徴です。リノカット、ウッドカット、エッチング、点描、サイアノタイプ、リソグラフ、ヴィンテージポスターにはそれぞれ専用ページがあります。ここでのスクリーン印刷は版画技法を指し、工業用の衣類色分解、フィルムポジ、メッシュ LPI、アンダーベースは対象外です。",
      },
      {
        title: "ポスタライズしたスクリーンは細部を変える",
        body: "限定色、平らなインク面、任意のわずかな見当ズレにより、写真の滑らかさは意図的に減ります。",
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
        title: "오브제, 거리, 정물 실크스크린",
        body: "일렉트릭 기타, 즉석 카메라, 바이닐, 노란 택시, 고추, 붐박스를 편집 게시물과 스튜디오 참조용 고전 스크린 인쇄 / 팝아트 판화로 바꾸세요.",
      },
      {
        title: "사진 톤 대신 한정 스팟 잉크 스크린",
        body: "2–4색 매트한 평평한 잉크, 대담한 그래픽 형태, 포스터화 톤, 선택적 약간의 어긋남으로 크림색 또는 포스터지 위에 재해석하세요.",
      },
      {
        title: "비교 가능한 변환",
        body: "원본 업로드를 유지해 완성 실크스크린을 실제 입력 사진과 비교할 수 있습니다.",
      },
    ],
    steps: [
      {
        title: "선명한 사진 업로드",
        body: "피사체가 분명하고 가장자리가 잘 보이며 포스터화 스팟 스크린에 충분한 대비가 있는 이미지를 선택하세요.",
      },
      {
        title: "실크스크린 방향 적용",
        body: "사진을 업로드하면 Berryon이 고전 실크스크린 / 스크린 인쇄 방향을 자동으로 적용합니다.",
      },
      {
        title: "완성 판화 확인",
        body: "캔버스로 이동하기 전에 피사체 식별성, 평평한 잉크 스크린, 크림색 종이 색층을 확인하세요.",
      },
    ],
    limits: [
      {
        title: "실크스크린 전용",
        body: "이 페이지는 고전 실크스크린 / 스크린 인쇄를 만듭니다. 2~4개의 매트 스팟 컬러 스크린과 굵은 그래픽 형태가 특징입니다. 리노컷, 우드컷, 에칭, 점묘, 시아노타입, 리소그래프, 빈티지 포스터는 각각 전용 도구가 있습니다. 여기서 스크린 인쇄는 판화 기법을 뜻하며 공업용 의류 색 분리, 필름 포지티브, 메시 LPI, 언더베이스는 다루지 않습니다.",
      },
      {
        title: "포스터화 스크린은 디테일을 바꿉니다",
        body: "제한된 색, 평평한 잉크 면, 선택적 약간의 어긋남은 원본 사진의 매끈함을 의도적으로 줄입니다.",
      },
      {
        title: "허용된 사진만 사용",
        body: "특히 인물과 상업 작업에는 소유했거나 변환 권한이 있는 사진만 업로드하세요.",
      },
    ],
  },
};
