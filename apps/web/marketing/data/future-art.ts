import type { MarketingLocale } from "../lib/i18n";
import type { MarketingPrompt, MarketingToolPage } from "./schemas";
import type { ToolPageExampleSection, ToolPageGallerySection } from "./tool-page-examples";
import type { ToolPageStandardSections } from "./tool-page-standard-sections";

export const futureArtSlug = "ai-future-art-generator";
export const futureArtStyle = {
  id: "future-art",
  route: "/ai-future-art-generator",
  beforeSrc: "/future-art/headphones-source.webp",
  afterSrc: "/future-art/headphones-result.webp",
  posterSrc: "/future-art/duo-poster.webp",
  roverSrc: "/future-art/lunar-rover.webp",
  watchSrc: "/future-art/watch-source.webp",
  watchCampaignSrc: "/future-art/watch-campaign.webp",
  sunglassesSrc: "/future-art/sunglasses-source.webp",
  sunglassesCampaignSrc: "/future-art/sunglasses-campaign.webp",
  chairSrc: "/future-art/chair-source.webp",
  chairCampaignSrc: "/future-art/chair-campaign.webp",
  vaseSrc: "/future-art/vase-source.webp",
  vaseCampaignSrc: "/future-art/vase-campaign.webp",
  lampSrc: "/future-art/lamp-source.webp",
  lampCampaignSrc: "/future-art/lamp-campaign.webp",
  skateSrc: "/future-art/skate-source.webp",
  skateCampaignSrc: "/future-art/skate-campaign.webp",
  position: "50% 50%",
  copy: {
    en: [
      "Future Art",
      "Create a futuristic product campaign, concert poster or concept illustration from a brief or photo.",
    ],
    "zh-CN": ["未来技术风", "从一句描述或一张照片开始，制作未来感产品广告、演出海报或概念插画。"],
    ja: [
      "フューチャーアート",
      "文章や写真から、近未来の商品広告、ライブポスター、コンセプトアートを制作。",
    ],
    ko: [
      "퓨처 아트",
      "글이나 사진으로 미래적인 제품 광고, 공연 포스터, 콘셉트 일러스트를 만드세요.",
    ],
  },
} as const;

const copy = {
  en: {
    title: "AI Future Art Generator",
    caseProduct: "Transparent product materials",
    caseProductTip:
      "Mention which parts should transmit light. For clear headphones, specify the shell and internal components you need to see.",
    casePoster: "Posters with a short title",
    casePosterTip:
      "Give the exact billing order and line breaks. State how many performers belong in the picture.",
    caseVehicle: "Vehicle concept art",
    caseVehicleTip:
      "Define the vehicle’s job and scale. A wide view leaves room for the terrain and helps the viewer read its silhouette.",
    posterAlt: "Two performers on a poster with the title PHASE SHIFT and date 22 NOV",
    roverAlt: "Wide composition showing a lunar survey vehicle on the Moon",

    intro:
      "Generate futuristic artwork from text or a photo. Create a product campaign, set the title for a concert poster, or design a lunar survey vehicle.",
    before: "Example input (AI-generated)",
    after: "Generated campaign image",
    source: "AI-generated catalog image of a transparent over-ear headphone prototype",
    result: "Campaign image generated using the headphone prototype as a reference",
    product: "From product prototype to campaign image",
    productBody:
      "Create a futuristic audio launch ad for these transparent headphones. Keep the copper coils in the ear cups, the metal headband and the orange connector. Leave out all text.",
    sectionTitle: "From product to campaign",
    sectionBody:
      "Each product photograph and the campaign image built around it. The product, its materials and its details stay; the world around it is new.",
    watch: [
      "Watch in a glass chamber",
      "A rose-gold watch with a dark dial on a white background",
      "The same watch suspended inside a lit glass chamber with chrome rings",
      "The dial, hands and bracelet survive; the white backdrop becomes a glass cylinder and orbiting rings.",
    ],
    sunglasses: [
      "Sunglasses on a pale sweep",
      "Round tortoise-shell sunglasses on a white table",
      "The same sunglasses floating over a pale blue studio sweep",
      "The frames and lenses keep their tortoise pattern and reflection.",
    ],
    chair: [
      "Chair under a circular skylight",
      "A light plywood chair on a white background",
      "The same chair alone in a plaster room under a round skylight",
      "The chair keeps its plywood grain and joins; only the room and the light are new.",
    ],
    vase: [
      "Vase in a red alcove",
      "A slim red ceramic vase on a white surface",
      "The same vase on dark stone in a deep red-lit alcove",
      "The glaze pattern and silhouette stay; the white studio becomes red stone and shadow.",
    ],
    lamp: [
      "Lamp lighting a dark desk",
      "A teal anglepoise desk lamp on a wooden table beside books",
      "The same lamp alone on a steel desk in the dark, lighting the frame",
      "The paint, springs and shade are unchanged; the books are gone.",
    ],
    skate: [
      "Roller skate on an orange sweep",
      "A white roller skate with blue wheels on a white background",
      "The same skate floating on an orange gradient with a long shadow",
      "The boot, laces and wheels are unchanged; only the set and the light are new.",
    ],
    gallery: "Made from text alone",
    galleryBody:
      "These two finished images started with written briefs. Neither used an uploaded photo.",
    poster: "PHASE SHIFT concert poster",
    posterBrief:
      "Design a vertical poster for two electronic musicians. Set PHASE SHIFT on one complete line and 22 NOV on the next. Show both performers clearly.",
    rover: "Lunar survey vehicle",
    roverBrief: "A wide view of a lunar survey vehicle on the surface of the Moon.",
    step1: "Write the brief",
    step1Body:
      "Name the subject, the intended format and any words that should appear. For a product edit, add a clear photo and say which details to keep.",
    step2: "Generate on this page",
    step2Body:
      "Check the credit estimate, sign in and generate one image. The result appears alongside the form.",
    step3: "Review the image",
    step3Body:
      "Check the subject, the number of people and any lettering at full size before downloading.",
    faq1: "Do I need a reference photo?",
    answer1:
      "No. A description is enough for an original scene or poster. Add a reference when the design should feature a specific object.",
    faq2: "Can I put my own words on a poster?",
    answer2:
      "Include the exact heading and date in your brief. Check the spelling in the generated image before printing.",
    faq3: "Will my product stay identical?",
    answer3:
      "A reference guides the shape, material and color. Inspect small controls, lettering and proportions before using the result in an advertisement.",
    faq4: "Does generating an image use credits?",
    answer4:
      "Yes. You can browse the examples first. The form shows the estimated cost before you sign in and generate.",
    limit1: "The brief decides the picture",
    limit1Body:
      "Place, materials, the number of people and any words all come from what you wrote. Vague direction gets filled in by the model.",
    limit2: "Lettering needs a proofread",
    limit2Body:
      "Titles and dates are drawn by the model. Read every character at full size before printing or running the ad.",
  },
  "zh-CN": {
    title: "AI 未来技术风生成器",
    caseProduct: "透明材质产品广告",
    caseProductTip: "指明哪些部位能够透光。以透明耳机为例，可以说明哪些外壳和内部结构需要看清。",
    casePoster: "有标题的演出海报",
    casePosterTip: "给出艺人排序和标题分行方式，并写清画面需要几位表演者。",
    caseVehicle: "交通工具概念设计",
    caseVehicleTip: "描述车辆用途与尺度。横幅构图可以多保留一些地形，突出车身轮廓。",
    posterAlt: "双人演出海报，印有 PHASE SHIFT 和 22 NOV",
    roverAlt: "横幅概念图中的月球勘测车",

    intro:
      "写下创意描述，或上传参考照片，制作未来技术风作品。你可以给产品拍一张概念广告，为电子音乐演出设计海报，或想象月球上的勘测车。",
    before: "示例输入图（AI 生成）",
    after: "生成广告图",
    source: "AI 生成的产品目录风格输入图，主体为透明头戴式耳机原型",
    result: "使用耳机原型输入图生成的广告图",
    product: "从产品原型到耳机广告",
    productBody:
      "给这副透明头戴耳机做一张未来音频新品广告。保留耳罩里的铜线圈、金属头梁和橙色接口。画面不要文字。",
    sectionTitle: "从产品图到广告图",
    sectionBody: "每张产品照片和围绕它搭出的广告画面。产品、材质和细节保留，周围的世界是新的。",
    watch: [
      "玻璃舱里的腕表",
      "白底上的一只玫瑰金腕表，深色表盘",
      "同一只表悬在打光的玻璃舱里，周围绕着铬色圆环",
      "表盘、指针和表链都保留；白底变成了玻璃圆筒与环绕的金属圈。",
    ],
    sunglasses: [
      "浅色背景上的墨镜",
      "白桌上的圆框玳瑁墨镜",
      "同一副墨镜浮在浅蓝色影棚背景前",
      "镜框与镜片保留玳瑁纹理和反光。",
    ],
    chair: [
      "圆形天窗下的椅子",
      "白底上的一把浅色胶合板椅",
      "同一把椅子独自放在石膏房间里，头顶一个圆形天窗",
      "椅子的木纹和结构没变，变的只是房间和光。",
    ],
    vase: [
      "红色壁龛里的花瓶",
      "白面上的一只细长红色陶瓷花瓶",
      "同一只花瓶放在深色石台上，处在深红打光的壁龛里",
      "釉面纹理和轮廓保留，白色影棚变成红石与阴影。",
    ],
    lamp: [
      "照亮暗桌的台灯",
      "木桌上一盏青绿色摇臂台灯，旁边堆着书",
      "同一盏灯单独放在暗处的钢桌上，自己照亮画面",
      "漆面、弹簧和灯罩都没变，书不见了。",
    ],
    skate: [
      "橙色背景上的旱冰鞋",
      "白底上一只白色旱冰鞋，蓝轮子",
      "同一只旱冰鞋浮在橙色渐变上，带一道长影",
      "鞋身、鞋带和轮子都没变，换的只是布景和光。",
    ],
    gallery: "仅用文字生成的作品",
    galleryBody: "下面两张都是根据文字描述生成的最终成品，均未上传参考图。",
    poster: "PHASE SHIFT 双人演出海报",
    posterBrief:
      "给两位电子音乐演出者设计一张竖版海报。只印两行英文：第一行完整横排「PHASE SHIFT」，第二行「22 NOV」。两个人都要清楚可辨。",
    rover: "月球勘测车概念图",
    roverBrief: "横幅构图，展现一辆行驶在月球表面的勘测车。",
    step1: "描述你想做的作品",
    step1Body: "写清主体、用途和要出现的文字。如果是产品改造，添加清晰照片，并说明需要保留的细节。",
    step2: "在本页生成",
    step2Body: "查看预计积分，登录后生成一张图片，直接在表单旁查看结果。",
    step3: "检查成品",
    step3Body: "下载前放大检查主体、人物数量和文字拼写。",
    faq1: "一定要上传照片吗？",
    answer1: "不用。只写描述就能生成原创场景或海报。想让特定产品入镜时，可以上传它的照片。",
    faq2: "海报可以使用自己的标题和日期吗？",
    answer2: "可以。请在描述中写下需要印出的确切文字，送印前检查成品的拼写和日期。",
    faq3: "生成图会完全保留产品外观吗？",
    answer3: "参考照片有助于保留外形、材质与颜色。用于商业广告前，请逐一核对按钮、文字和比例。",
    faq4: "生成需要积分吗？",
    answer4: "需要。你可以先查看示例，生成表单会显示预计消耗的积分，再登录生成。",
    limit1: "描述决定画面",
    limit1Body: "地点、材质、人数和文字都来自你的描述，描述含糊的部分会由模型自行补全。",
    limit2: "文字需要校对",
    limit2Body: "标题和日期由模型绘制，送印或投放广告前请放大逐个字检查。",
  },
  ja: {
    title: "AI フューチャーアート生成ツール",
    caseProduct: "透明素材の商品広告",
    caseProductTip:
      "光を通す部分を指定します。透明ヘッドホンなら、見せたい筐体や内部部品を記述できます。",
    casePoster: "タイトルのあるライブポスター",
    casePosterTip: "出演者の順番、タイトルの改行、画面に入れる人数を指定します。",
    caseVehicle: "乗り物のコンセプトアート",
    caseVehicleTip: "用途と大きさを伝えます。横長の構図なら地形と車体の輪郭を一緒に表現できます。",
    posterAlt: "二人の出演者と「PHASE SHIFT」「22 NOV」のポスター",
    roverAlt: "月面探査車を描いた横長のコンセプトアート",

    intro:
      "文章や参考写真から近未来のビジュアルを制作。商品の広告写真、文字を生かしたライブポスター、月面探査車のコンセプトアートを作れます。",
    before: "入力例（AI生成）",
    after: "生成した広告画像",
    source: "AIで生成した透明なオーバーイヤーヘッドホン試作品のカタログ風画像",
    result: "ヘッドホン試作品を参照して生成した広告画像",
    product: "試作品をもとにしたヘッドホン広告",
    productBody:
      "この透明ヘッドホンを使って近未来の新製品広告を作成。イヤーカップ内の銅製コイル、金属製ヘッドバンド、オレンジの端子を残し、文字は入れない。",
    sectionTitle: "商品写真から広告へ",
    sectionBody:
      "商品写真と、それを軸に組み立てた広告画像。商品、素材、細部は残し、周囲の世界だけを作り替えます。",
    watch: [
      "ガラスチャンバーの中の時計",
      "白い背景に置かれたローズゴールドの腕時計",
      "同じ時計が、光るガラスチャンバーの中でクロームの輪に囲まれて浮かぶ",
      "文字盤、針、ブレスレットはそのまま。白い背景がガラス筒と軌道リングに変わります。",
    ],
    sunglasses: [
      "淡い背景のサングラス",
      "白いテーブルの上の丸い鼈甲サングラス",
      "同じサングラスが淡いブルーのスタジオ背景に浮かぶ",
      "フレームとレンズの鼈甲模様と反射は保たれます。",
    ],
    chair: [
      "円形天窓の下の椅子",
      "白い背景に置かれた明るい合板の椅子",
      "同じ椅子が石膏の部屋に一脚だけ、円形天窓の下に置かれる",
      "椅子の木目と接合はそのまま。変わったのは部屋と光だけです。",
    ],
    vase: [
      "赤い壁龕の花瓶",
      "白い面に置かれた細長い赤い陶器の花瓶",
      "同じ花瓶が暗い石の台に、深紅の光の壁龕の中で置かれる",
      "釉薬の模様とシルエットは保たれ、白いスタジオが赤い石と影になります。",
    ],
    lamp: [
      "暗い机を照らすランプ",
      "木の机で本の横に置かれた青緑のアームランプ",
      "同じランプが暗い部屋の鉄の机に一台だけ置かれ、自ら画面を照らす",
      "塗装、バネ、シェードはそのまま。本は消えています。",
    ],
    skate: [
      "オレンジの背景のローラースケート",
      "白い背景に置かれた白いローラースケートと青い車輪",
      "同じスケートがオレンジのグラデーションに浮かび、長い影を落とす",
      "ブーツ、紐、車輪はそのまま。変わったのは舞台と光だけです。",
    ],
    gallery: "文章だけで生成した作品",
    galleryBody: "以下はいずれも参考写真を使わず、文章から生成した完成画像です。",
    poster: "PHASE SHIFT ライブポスター",
    posterBrief:
      "電子音楽の演奏者二人の縦型ポスターをデザイン。文字は横書き二行で、一行目に「PHASE SHIFT」、二行目に「22 NOV」。二人ともはっきり見せてください。",
    rover: "月面探査車のコンセプトアート",
    roverBrief: "月の地表を進む探査車を横長の広い構図で描く。",
    step1: "内容を指定する",
    step1Body:
      "被写体、用途、載せたい文字を書きます。商品写真を使う場合は、残したい形や色も指定してください。",
    step2: "このページで生成する",
    step2Body: "必要なクレジットを確認し、ログインして一枚生成。結果はフォームの横に表示されます。",
    step3: "仕上がりを確認する",
    step3Body: "ダウンロードの前に画像を拡大し、被写体、人数、文字を確認します。",
    faq1: "参考写真は必要ですか？",
    answer1:
      "文章だけでもオリジナルの場面やポスターを作れます。特定の商品を描く場合は、その写真を追加してください。",
    faq2: "自分のタイトルと日付を入れられますか？",
    answer2: "掲載したい文字をそのまま入力し、印刷前に生成画像の表記を確認してください。",
    faq3: "商品の外観は完全に一致しますか？",
    answer3:
      "写真は形、素材、色の手掛かりになります。広告に使う前にボタンや刻印、寸法の比率を確認してください。",
    faq4: "生成にはクレジットを使いますか？",
    answer4: "はい。作例を見て、フォームで必要なクレジットを確認してからログインして生成できます。",
    limit1: "内容は指定した文章で決まる",
    limit1Body:
      "場所、素材、人数、文字はすべて入力した内容に従います。あいまいな部分はモデルが補います。",
    limit2: "文字は校正が必要",
    limit2Body:
      "タイトルや日付はモデルが描きます。印刷や広告出稿の前に、拡大して一文字ずつ確認してください。",
  },
  ko: {
    title: "AI 퓨처 아트 생성기",
    caseProduct: "투명 소재 제품 광고",
    caseProductTip:
      "빛이 투과하는 부분을 적으세요. 투명 헤드폰이라면 보여 주고 싶은 외장과 내부 부품을 지정하세요.",
    casePoster: "제목이 있는 공연 포스터",
    casePosterTip: "출연자 순서와 제목의 줄바꿈을 적고 화면에 나올 인원수를 정하세요.",
    caseVehicle: "차량 콘셉트 디자인",
    caseVehicleTip:
      "차량의 임무와 크기를 설명하세요. 넓은 구도로 지형과 차체의 윤곽을 함께 보여 줄 수 있어요.",
    posterAlt: "두 공연자와 PHASE SHIFT, 22 NOV 문구가 있는 포스터",
    roverAlt: "달 표면의 탐사차가 담긴 가로형 콘셉트 아트",

    intro:
      "글이나 참고 사진으로 미래적인 이미지를 만드세요. 제품 광고, 제목이 들어간 공연 포스터, 달 표면을 달리는 탐사차까지 표현할 수 있어요.",
    before: "입력 예시 (AI 생성)",
    after: "생성된 광고 이미지",
    source: "AI로 만든 투명 오버이어 헤드폰 시제품의 카탈로그풍 이미지",
    result: "헤드폰 시제품을 참고해 생성한 광고 이미지",
    product: "시제품 이미지로 만든 헤드폰 광고",
    productBody:
      "이 투명 헤드폰으로 미래적인 오디오 신제품 광고를 만들어 주세요. 이어컵 안의 구리 코일, 금속 헤드밴드와 주황색 단자를 유지하고 글자는 넣지 마세요.",
    sectionTitle: "제품 사진에서 광고로",
    sectionBody:
      "각 제품 사진과 그것을 중심으로 만든 광고 이미지. 제품과 재질, 디테일은 남고 주변 세계만 새로 만들어집니다.",
    watch: [
      "유리 챔버 속의 시계",
      "흰 배경 위의 로즈골드 손목시계",
      "같은 시계가 빛나는 유리 챔버 안에서 크롬 링에 둘러싸여 떠 있는 모습",
      "다이얼, 바늘, 브레이슬릿은 그대로이고 흰 배경이 유리 원통과 궤도 링으로 바뀝니다.",
    ],
    sunglasses: [
      "옅은 배경의 선글라스",
      "흰 테이블 위의 둥근 거북이무늬 선글라스",
      "같은 선글라스가 옅은 파란 스튜디오 배경 위에 떠 있는 모습",
      "프레임과 렌즈의 거북이무늬와 반사는 유지됩니다.",
    ],
    chair: [
      "원형 천창 아래의 의자",
      "흰 배경 위의 밝은 합판 의자",
      "같은 의자가 석고 방에 하나만, 원형 천창 아래에 놓인 모습",
      "의자의 나뭇결과 구조는 그대로이고 방과 빛만 새로워집니다.",
    ],
    vase: [
      "붉은 벽감 속의 화병",
      "흰 면 위의 가느다란 붉은 도자기 화병",
      "같은 화병이 어두운 돌 받침 위, 붉은 조명의 벽감 안에 놓인 모습",
      "유약 무늬와 실루엣은 남고 흰 스튜디오가 붉은 돌과 그림자로 바뀝니다.",
    ],
    lamp: [
      "어두운 책상을 비추는 램프",
      "나무 책상에서 책 옆에 놓인 청록색 스탠드 램프",
      "같은 램프가 어두운 방의 철제 책상에 하나만 놓여 스스로 화면을 비추는 모습",
      "도장, 스프링, 갓은 그대로이고 책은 사라집니다.",
    ],
    skate: [
      "주황 배경의 롤러스케이트",
      "흰 배경 위의 흰 롤러스케이트와 파란 바퀴",
      "같은 스케이트가 주황 그라데이션 위에 떠 있고 긴 그림자가 생김",
      "부츠와 끈, 바퀴는 그대로이고 배경과 빛만 새로워집니다.",
    ],
    gallery: "글만으로 만든 작품",
    galleryBody: "아래 두 작품은 참고 사진 없이 글로 설명해서 만든 최종 이미지입니다.",
    poster: "PHASE SHIFT 공연 포스터",
    posterBrief:
      "전자 음악 공연자 두 명의 세로 포스터를 디자인해 주세요. 첫 줄은 ‘PHASE SHIFT’, 둘째 줄은 ‘22 NOV’로 두 줄만 인쇄하고 두 사람 모두 또렷하게 보여 주세요.",
    rover: "달 탐사차 콘셉트 아트",
    roverBrief: "달 표면 위를 달리는 탐사차를 넓은 가로 구도로 보여 주세요.",
    step1: "원하는 작품 설명하기",
    step1Body:
      "피사체, 용도, 넣을 문구를 적으세요. 제품을 바꿔 표현하려면 선명한 사진과 유지할 특징을 함께 알려 주세요.",
    step2: "이 페이지에서 생성하기",
    step2Body:
      "예상 크레딧을 확인하고 로그인한 뒤 이미지 한 장을 생성하세요. 입력란 옆에서 결과를 볼 수 있어요.",
    step3: "결과 확인하기",
    step3Body: "다운로드하기 전에 이미지를 확대해서 피사체와 인원수, 철자를 확인하세요.",
    faq1: "참고 사진이 필요한가요?",
    answer1:
      "설명만으로 장면이나 포스터를 만들 수 있어요. 특정 제품을 등장시키려면 그 제품 사진을 추가하세요.",
    faq2: "포스터에 원하는 제목과 날짜를 넣을 수 있나요?",
    answer2:
      "원하는 글자를 정확하게 입력하고 인쇄 전에 생성된 이미지에서 철자와 날짜를 확인하세요.",
    faq3: "제품 외형이 그대로 유지되나요?",
    answer3:
      "사진은 형태, 재질, 색상을 표현하는 데 도움이 됩니다. 광고에 쓰기 전에 작은 버튼과 각인, 비율을 확인하세요.",
    faq4: "생성에 크레딧이 드나요?",
    answer4:
      "네. 예시를 먼저 살펴보고 입력란에서 예상 크레딧을 확인한 뒤 로그인해 생성할 수 있어요.",
    limit1: "설명이 그림을 결정",
    limit1Body:
      "장소, 재질, 인원, 문구가 모두 입력한 설명을 따릅니다. 모호한 부분은 모델이 채웁니다.",
    limit2: "글자는 교정이 필요",
    limit2Body:
      "제목과 날짜는 모델이 그립니다. 인쇄하거나 광고에 쓰기 전에 확대해서 한 글자씩 확인하세요.",
  },
};

export function getFutureArtPage(locale: MarketingLocale): MarketingToolPage {
  const c = copy[locale];
  return {
    slug: futureArtSlug,
    route: futureArtStyle.route,
    title: c.title,
    description: c.intro,
    primaryKeyword: futureArtStyle.copy[locale][0],
    heroMode: "creative-brief",
    requiresReferenceImage: false,
    promptPresetIds: ["future-art"],
    relatedTools: ["ai-dreamcore-generator", "ai-risograph-generator", "ai-vintage-poster-maker"],
    faqs: [
      [c.faq1, c.answer1],
      [c.faq2, c.answer2],
      [c.faq3, c.answer3],
      [c.faq4, c.answer4],
    ].map(([question, answer]) => ({ question, answer })),
    seo: {
      title: `${c.title} | Berryon`,
      description: c.intro,
      canonicalPath: futureArtStyle.route,
    },
  };
}

export function getFutureArtPreset(locale: MarketingLocale): MarketingPrompt {
  return {
    slug: "future-art",
    title: futureArtStyle.copy[locale][0],
    description: copy[locale].intro,
    prompt: "",
    recommendedModel: "gpt-image-2.5-flare",
    compatibleModels: ["gpt-image-2.5-flare"],
    mediaType: "image",
    category: ["ad-creative"],
    thumbnail: futureArtStyle.afterSrc,
    featured: false,
    aspectRatio: "1 / 1",
    suggestedParams: { aspectRatio: "1:1", outputs: 1 },
  };
}

export function getFutureArtComparison(locale: MarketingLocale): ToolPageExampleSection {
  const c = copy[locale];
  return {
    beforeLabel: c.before,
    afterLabel: c.after,
    title: c.sectionTitle,
    body: c.sectionBody,
    eyebrow: futureArtStyle.copy[locale][0],
    examples: [
      {
        aspectRatio: "1 / 1",
        beforeSrc: futureArtStyle.beforeSrc,
        afterSrc: futureArtStyle.afterSrc,
        beforeAlt: c.source,
        afterAlt: c.result,
        title: c.product,
        note: c.productBody,
      },
      ...(
        [
          ["watch", futureArtStyle.watchSrc, futureArtStyle.watchCampaignSrc],
          ["sunglasses", futureArtStyle.sunglassesSrc, futureArtStyle.sunglassesCampaignSrc],
          ["chair", futureArtStyle.chairSrc, futureArtStyle.chairCampaignSrc],
          ["vase", futureArtStyle.vaseSrc, futureArtStyle.vaseCampaignSrc],
          ["lamp", futureArtStyle.lampSrc, futureArtStyle.lampCampaignSrc],
          ["skate", futureArtStyle.skateSrc, futureArtStyle.skateCampaignSrc],
        ] as const
      ).map(([key, beforeSrc, afterSrc]) => {
        const [title, beforeAlt, afterAlt, note] = c[key];
        return {
          aspectRatio: "1 / 1",
          beforeSrc,
          afterSrc,
          beforeAlt,
          afterAlt,
          title,
          note,
        };
      }),
    ],
  };
}

export function getFutureArtGallery(locale: MarketingLocale): ToolPageGallerySection {
  const c = copy[locale];
  return {
    title: c.gallery,
    body: c.galleryBody,
    examples: [
      {
        src: futureArtStyle.posterSrc,
        alt: c.posterAlt,
        title: c.poster,
        structure: c.posterBrief,
        note: "",
      },
      {
        src: futureArtStyle.roverSrc,
        alt: c.roverAlt,
        title: c.rover,
        structure: c.roverBrief,
        note: "",
      },
    ],
  };
}

export function getFutureArtSections(locale: MarketingLocale): ToolPageStandardSections {
  const c = copy[locale];
  return {
    useCases: [
      { title: c.caseProduct, body: c.caseProductTip },
      { title: c.casePoster, body: c.casePosterTip },
      { title: c.caseVehicle, body: c.caseVehicleTip },
    ],
    steps: [
      { title: c.step1, body: c.step1Body },
      { title: c.step2, body: c.step2Body },
      { title: c.step3, body: c.step3Body },
    ],
    limits: [
      { title: c.faq3, body: c.answer3 },
      { title: c.limit1, body: c.limit1Body },
      { title: c.limit2, body: c.limit2Body },
    ],
  };
}
