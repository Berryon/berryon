export const stippleExampleSection = {
  eyebrow: {
    en: "PHOTO TO STIPPLE",
    "zh-CN": "照片转点绘",
    ja: "写真から点描へ",
    ko: "사진을 점묘로",
  },
  title: {
    en: "Keep the subject. Shade it with ink dots.",
    "zh-CN": "保留主体，用墨点密度重新塑造明暗。",
    ja: "被写体を残し、点の密度で陰影をつける。",
    ko: "피사체는 유지하고 점의 밀도로 명암을 만드세요.",
  },
  body: {
    en: "Each pair keeps the source photo visible, then shows the generated stipple beside it. A portrait, sneakers, iced coffee, night lights, a kingfisher, and a mechanical watch make the range clear—without serum bottles or framed mockups.",
    "zh-CN":
      "每一组都保留源照片，再并排展示生成后的点绘。人像特写、运动鞋、冰咖啡、城市夜灯、翠鸟和机械表共同说明适用范围，不使用精华液瓶或装裱样机。",
    ja: "各例で元写真を残し、生成した点描を並べて比較します。ポートレート、スニーカー、アイスコーヒー、夜の街灯、カワセミ、機械式時計まで、美容液ボトルや額装モックアップなしで幅を示します。",
    ko: "각 사례는 원본 사진을 유지하고 생성된 점묘를 나란히 보여줍니다. 인물 클로즈업, 스니커즈, 아이스 커피, 도시 야경, 물총새, 기계식 시계까지 세럼 병이나 액자 목업 없이 활용 범위를 확인할 수 있습니다.",
  },
  beforeLabel: { en: "PHOTO", "zh-CN": "原始照片", ja: "元の写真", ko: "원본 사진" },
  afterLabel: {
    en: "STIPPLE",
    "zh-CN": "点绘",
    ja: "点描",
    ko: "점묘",
  },
  // Demo pairs generated as photoreal sources + matching stipple afters for this
  // lander (not a verified Berryon production generation). Subjects are unique
  // to this tool: portrait, sneakers, iced coffee, night alley, kingfisher, watch.
  examples: [
    {
      title: {
        en: "Portrait close-up to ink stipple",
        "zh-CN": "人像特写转墨点点绘",
        ja: "クローズアップ肖像をインク点描に",
        ko: "인물 클로즈업을 잉크 점묘로",
      },
      note: {
        en: "The curls, hoop earring, turtleneck, and facial planes stay readable while skin and hair become density of black dots on paper.",
        "zh-CN": "卷发、耳环、高领衫和面部结构仍然可辨，皮肤与头发则变成纸面上的墨点疏密。",
        ja: "巻き毛、フープピアス、タートルネック、顔の面を読み取りやすく保ち、肌と髪を紙上の点の密度に置き換えます。",
        ko: "컬, 후프 귀걸이, 터틀넥, 얼굴면은 읽을 수 있게 유지하고 피부와 머리카락을 종이 위 점의 밀도로 바꿉니다.",
      },
      beforeSrc: "/stipple/portrait-original.webp",
      beforeAlt: "Natural-light close-up portrait of a young woman in a charcoal turtleneck",
      afterSrc: "/stipple/portrait-after.webp",
      afterAlt: "Portrait photograph transformed into classical ink stipple pointillism",
    },
    {
      title: {
        en: "Sneakers to dotted still life",
        "zh-CN": "运动鞋转点绘静物",
        ja: "スニーカーを点描静物に",
        ko: "스니커즈를 점묘 정물로",
      },
      note: {
        en: "The pair, laces, overlays, and gum sole stay in place while concrete shadow becomes clustered ink dots.",
        "zh-CN": "成双鞋、鞋带、拼接面和橡胶底的位置都被保留，水泥阴影则变成聚集的墨点。",
        ja: "左右の靴、靴ひも、オーバーレイ、ガムソールの位置を保ち、コンクリートの影を点の集まりに変えます。",
        ko: "한 켤레, 신발끈, 오버레이, 검솔의 위치는 유지하고 콘크리트 그림자를 뭉친 잉크 점으로 바꿉니다.",
      },
      beforeSrc: "/stipple/sneakers-original.webp",
      beforeAlt: "Sunlit photograph of unbranded chunky sneakers on a concrete step",
      afterSrc: "/stipple/sneakers-after.webp",
      afterAlt: "Sneaker still life transformed into ink-dot stipple drawing",
    },
    {
      title: {
        en: "Iced coffee to cafe stipple",
        "zh-CN": "冰咖啡转咖啡馆点绘",
        ja: "アイスコーヒーをカフェ点描に",
        ko: "아이스 커피를 카페 점묘로",
      },
      note: {
        en: "The glass, ice, straw, croissant, and table stay recognizable while condensation and pastry layers print as dotted tone.",
        "zh-CN": "玻璃杯、冰块、吸管、可颂和桌面仍然能被认出，冷凝水与酥皮层次则以点绘明暗呈现。",
        ja: "グラス、氷、ストロー、クロワッサン、テーブルを認識できるまま、結露と層を点のトーンで描きます。",
        ko: "잔, 얼음, 빨대, 크루아상, 테이블은 알아볼 수 있게 유지하고 결로와 페이스트리 층을 점의 톤으로 그립니다.",
      },
      beforeSrc: "/stipple/coffee-original.webp",
      beforeAlt: "Window-light cafe still life of an iced latte and croissant",
      afterSrc: "/stipple/coffee-after.webp",
      afterAlt: "Iced coffee still life transformed into stipple pointillism on paper",
    },
    {
      title: {
        en: "Night alley to dotted city lights",
        "zh-CN": "夜巷转点绘城市灯光",
        ja: "夜の路地を点描の街灯に",
        ko: "밤골목을 점묘 도시 조명으로",
      },
      note: {
        en: "Lanterns, wet pavement, scooters, and distant figures remain while neon glow becomes denser clusters of ink.",
        "zh-CN": "灯笼、湿路面、摩托车和远处行人仍然成立，霓虹光则变成更密的墨点团块。",
        ja: "提灯、濡れた路面、スクーター、遠くの人影を残し、ネオンの輝きを点の密度差に置き換えます。",
        ko: "등롱, 젖은 노면, 스쿠터, 먼 실루엣은 유지하고 네온 빛을 더 촘촘한 점 무리로 바꿉니다.",
      },
      beforeSrc: "/stipple/city-original.webp",
      beforeAlt: "Rainy night photograph of a neon alley with wet pavement reflections",
      afterSrc: "/stipple/city-after.webp",
      afterAlt: "Night city photograph transformed into ink stipple with dotted light",
    },
    {
      title: {
        en: "Kingfisher to wildlife stipple",
        "zh-CN": "翠鸟转野生点绘",
        ja: "カワセミを野生点描に",
        ko: "물총새를 야생 점묘로",
      },
      note: {
        en: "The beak, chest, perched pose, and mossy branch stay sharp while plumage becomes graded ink-dot density.",
        "zh-CN": "喙、胸部、停栖姿态和长苔枝条仍然清晰，羽毛则变成有层次的墨点密度。",
        ja: "くちばし、胸、止まり方、苔の枝をシャープに保ち、羽を点の階調に変えます。",
        ko: "부리, 가슴, 앉은 자세, 이끼 가지를 선명하게 유지하고 깃털을 점의 계조로 바꿉니다.",
      },
      beforeSrc: "/stipple/bird-original.webp",
      beforeAlt: "Wildlife photograph of a kingfisher perched on a mossy branch",
      afterSrc: "/stipple/bird-after.webp",
      afterAlt: "Kingfisher photograph transformed into classical stipple wildlife drawing",
    },
    {
      title: {
        en: "Mechanical watch to dotted metal",
        "zh-CN": "机械表转点绘金属",
        ja: "機械式時計を点描の金属へ",
        ko: "기계식 시계를 점묘 금속으로",
      },
      note: {
        en: "Gears, strap stitching, and the crystal highlight remain while polished metal is rebuilt as clustered black dots on paper.",
        "zh-CN": "齿轮、表带缝线和表镜高光都被保留，抛光金属则重建为纸上的墨点聚落。",
        ja: "歯車、ストラップの縫い目、風防のハイライトを残し、研磨された金属を紙上の点の集まりとして描きます。",
        ko: "기어, 스트랩 스티치, 크리스탈 하이라이트는 유지하고 광택 금속을 종이 위 점 무리로 다시 그립니다.",
      },
      beforeSrc: "/stipple/watch-original.webp",
      beforeAlt: "Macro photograph of an unbranded mechanical watch on walnut",
      afterSrc: "/stipple/watch-after.webp",
      afterAlt: "Mechanical watch photograph transformed into ink stipple still life",
    },
    {
      title: {
        en: "Succulent rosette to ink dots",
        "zh-CN": "多肉莲座转墨点",
        ja: "多肉のロゼットを点描に",
        ko: "다육 로제트를 점묘로",
      },
      note: {
        en: "Leaf edges stay crisp while the gaps between leaves deepen into dense dot shadow.",
        "zh-CN": "叶片边缘保持清晰，叶隙间的暗部用更密的墨点压深。",
        ja: "葉の縁は鋭いまま、葉の間の影は密度の高い点で沈めます。",
        ko: "잎 가장자리는 선명하게, 잎 사이 그늘은 촘촘한 점으로 깊어집니다.",
      },
      beforeSrc: "/stipple/succulent-original.webp",
      beforeAlt: "Close-up of a green succulent rosette",
      afterSrc: "/stipple/succulent-after.webp",
      afterAlt: "Succulent rosette shaded as black ink stipple",
    },
    {
      title: {
        en: "Fossil shells to stipple still life",
        "zh-CN": "化石贝壳转点彩静物",
        ja: "化石の貝を点描静物に",
        ko: "화석 조개를 점묘 정물로",
      },
      note: {
        en: "Each shell is built from contour and dot density, with paper left in the highlights.",
        "zh-CN": "每枚贝壳都由轮廓与点的疏密堆出，高光处留出纸白。",
        ja: "貝は輪郭と点の密度で描き、ハイライトは紙の白を残します。",
        ko: "조개마다 윤곽과 점 밀도로 형태를 만들고 하이라이트는 종이 흰색을 남깁니다.",
      },
      beforeSrc: "/stipple/shells-original.webp",
      beforeAlt: "Assortment of fossilized shells on a white background",
      afterSrc: "/stipple/shells-after.webp",
      afterAlt: "Fossil shells drawn as an ink stipple still life",
    },
  ],
};
