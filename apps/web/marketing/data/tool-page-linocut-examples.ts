export const linocutExampleSection = {
  eyebrow: {
    en: "PHOTO TO LINOCUT",
    "zh-CN": "照片转橡胶版画",
    ja: "写真からリノカットへ",
    ko: "사진을 리노컷으로",
  },
  title: {
    en: "Keep the subject. Print it in linoleum ink.",
    "zh-CN": "保留主体，用平涂墨面和干净刻边重新塑造明暗。",
    ja: "被写体を残し、平らなインク面ときれいな彫り際で陰影をつける。",
    ko: "피사체는 유지하고 평평한 잉크 면과 깨끗한 조각 가장자리로 명암을 만드세요.",
  },
  body: {
    en: "Each pair keeps the source photo visible, then shows the generated linocut beside it. A fox portrait, vintage bicycle, sunflower head, koi, alpine cabin, and accordion make the range clear—without lighthouses, owls, sneakers, or serum bottles.",
    "zh-CN":
      "每一组都保留源照片，再并排展示生成后的橡胶版画 / 油毡版画。狐狸特写、老式自行车、向日葵、锦鲤、山地木屋和手风琴共同说明适用范围，不使用灯塔、仓鸮、运动鞋或精华液瓶。",
    ja: "各例で元写真を残し、生成したリノカットを並べて比較します。キツネ、ヴィンテージ自転車、ひまわり、鯉、山小屋、アコーディオンまで、灯台やフクロウ、スニーカー、美容液ボトルなしで幅を示します。",
    ko: "각 사례는 원본 사진을 유지하고 생성된 리노컷을 나란히 보여줍니다. 여우, 빈티지 자전거, 해바라기, 비단잉어, 산장, 아코디언까지 등대·부엉이·스니커즈·세럼 병 없이 활용 범위를 확인할 수 있습니다.",
  },
  beforeLabel: { en: "PHOTO", "zh-CN": "原始照片", ja: "元の写真", ko: "원본 사진" },
  afterLabel: {
    en: "LINOCUT",
    "zh-CN": "橡胶版画",
    ja: "リノカット",
    ko: "리노컷",
  },
  // Demo pairs generated as photoreal sources + matching linoleum block-print afters
  // for this lander (not a verified Berryon production generation). Subjects are
  // unique to this tool: fox, bicycle, sunflower, koi, cabin, accordion.
  examples: [
    {
      title: {
        en: "Fox portrait to wildlife linocut",
        "zh-CN": "狐狸特写转野生橡胶版画",
        ja: "キツネの肖像を野生のリノカットに",
        ko: "여우 초상을 야생 리노컷으로",
      },
      note: {
        en: "The eyes, muzzle, and winter ruff stay readable while fur rebuilds as flat black ink planes and a few clean carved edges on cream paper.",
        "zh-CN": "眼睛、吻部和冬毛领仍然可辨，毛皮则重建为米色纸上的平涂黑墨与干净刻边。",
        ja: "目、口吻、冬毛の襟を読み取りやすく保ち、毛並みを平らな黒インク面ときれいな彫り際として描きます。",
        ko: "눈, 주둥이, 겨울 목털은 읽을 수 있게 유지하고 털을 평평한 검정 잉크 면과 깨끗한 조각 가장자리로 바꿉니다.",
      },
      beforeSrc: "/linocut/fox-original.webp",
      beforeAlt: "Close wildlife photograph of a red fox facial portrait in winter fur",
      afterSrc: "/linocut/fox-after.webp",
      afterAlt: "Fox portrait photograph transformed into a classical linoleum block print",
    },
    {
      title: {
        en: "Vintage bicycle to workshop linocut",
        "zh-CN": "老式自行车转工坊橡胶版画",
        ja: "ヴィンテージ自転車を工房リノカットに",
        ko: "빈티지 자전거를 공방 리노컷으로",
      },
      note: {
        en: "Wheels, saddle, handlebars, and the brick wall stay in place while metal and mortar print as graphic ink shapes, not wood-grain gouge marks.",
        "zh-CN":
          "轮圈、鞍座、车把和砖墙的位置都被保留，金属与砖缝则以图形墨块呈现，不是木纹刻刀痕。",
        ja: "車輪、サドル、ハンドル、煉瓦壁の位置を保ち、金属と目地を木目の彫りではなくグラフィックなインク面として描きます。",
        ko: "바퀴, 안장, 핸들, 벽돌 벽의 위치는 유지하고 금속과 모르타르를 나무결 조각이 아닌 그래픽 잉크 면으로 바꿉니다.",
      },
      beforeSrc: "/linocut/bicycle-original.webp",
      beforeAlt:
        "Still-life photograph of a vintage steel town bicycle against a brick workshop wall",
      afterSrc: "/linocut/bicycle-after.webp",
      afterAlt: "Vintage bicycle photograph transformed into a linoleum block-print still life",
    },
    {
      title: {
        en: "Sunflower head to botanical linocut",
        "zh-CN": "向日葵转植物橡胶版画",
        ja: "ひまわりを植物リノカットに",
        ko: "해바라기를 식물 리노컷으로",
      },
      note: {
        en: "The seed spiral, petals, and stem stay a living plant—never a serum bottle—while color reduces to black plus one ochre spot on cream paper.",
        "zh-CN":
          "籽盘、花瓣和茎仍然是活体植株，绝不是精华液瓶；颜色则收成米色纸上的黑墨加一处赭黄专色。",
        ja: "種の渦、花弁、茎は生きた植物のまま（美容液ボトルではない）、色を黒と一色のオーカーに絞ります。",
        ko: "씨 나선, 꽃잎, 줄기는 살아있는 식물로 유지하며 세럼 병이 아닙니다. 색은 검정과 황토 스팟 한 색으로 줄어듭니다.",
      },
      beforeSrc: "/linocut/sunflower-original.webp",
      beforeAlt: "Botanical close-up of a single sunflower head with a dense seed spiral",
      afterSrc: "/linocut/sunflower-after.webp",
      afterAlt: "Sunflower photograph transformed into a limited-color linoleum block print",
    },
    {
      title: {
        en: "Koi pond to aquatic linocut",
        "zh-CN": "锦鲤转水中橡胶版画",
        ja: "鯉を水辺のリノカットに",
        ko: "비단잉어를 수중 리노컷으로",
      },
      note: {
        en: "The two fish silhouettes, markings, and pond edge remain while scales become flat orange-black planes instead of photographic water.",
        "zh-CN":
          "两条鱼的剪影、斑纹和池沿仍然保留，鳞片则变成平涂橙黑墨面，而不是照片里的水面反光。",
        ja: "二匹のシルエット、模様、池の縁を残し、鱗を写真の水面ではなく平らな橙と黒のインク面に変えます。",
        ko: "두 마리의 실루엣, 무늬, 연못 가장자리는 유지하고 비늘을 사진 속 물이 아닌 평평한 주황·검정 잉크 면으로 바꿉니다.",
      },
      beforeSrc: "/linocut/koi-original.webp",
      beforeAlt: "Garden-pond photograph of orange and white koi near the water surface",
      afterSrc: "/linocut/koi-after.webp",
      afterAlt: "Koi photograph transformed into a linoleum block-print pond scene",
    },
    {
      title: {
        en: "Alpine cabin to landscape linocut",
        "zh-CN": "山地木屋转风景橡胶版画",
        ja: "山小屋を風景リノカットに",
        ko: "산장을 풍경 리노컷으로",
      },
      note: {
        en: "The steep roof, balcony, chimney, and pines stay recognizable while snow and timber print as large cream and black planes with clean carved eaves.",
        "zh-CN":
          "陡屋顶、阳台、烟囱和松树仍然能被认出，积雪与木墙则以大块米色与黑墨平面呈现，檐口是干净的刻边。",
        ja: "急な屋根、バルコニー、煙突、松を認識できるまま、雪と木材を大きなクリームと黒の面できれいな軒先として描きます。",
        ko: "가파른 지붕, 발코니, 굴뚝, 소나무는 알아볼 수 있게 유지하고 눈과 목재를 큰 크림·검정 면과 깨끗한 처마로 바꿉니다.",
      },
      beforeSrc: "/linocut/cabin-original.webp",
      beforeAlt: "Winter photograph of a timber alpine chalet with a snow-covered roof and pines",
      afterSrc: "/linocut/cabin-after.webp",
      afterAlt: "Mountain cabin photograph transformed into a linoleum block-print landscape",
    },
    {
      title: {
        en: "Accordion to instrument linocut",
        "zh-CN": "手风琴转乐器橡胶版画",
        ja: "アコーディオンを楽器リノカットに",
        ko: "아코디언을 악기 리노컷으로",
      },
      note: {
        en: "Bellows folds, piano keys, and bass buttons remain while wood and metal rebuild as graphic ink planes—not etching needle lines or a violin still life.",
        "zh-CN":
          "风箱褶皱、钢琴键和贝斯钮仍然保留，木材与金属则重建为图形墨面，不是蚀刻细针线，也不是小提琴静物。",
        ja: "蛇腹、ピアノ鍵盤、バスボタンを残し、木と金属をエッチングの細線やバイオリンではなくグラフィックなインク面として描きます。",
        ko: "벨로즈 주름, 피아노 건반, 베이스 버튼은 유지하고 나무와 금속을 에칭 세선이나 바이올린이 아닌 그래픽 잉크 면으로 바꿉니다.",
      },
      beforeSrc: "/linocut/accordion-original.webp",
      beforeAlt:
        "Still-life photograph of a vintage piano accordion with open bellows on a wooden table",
      afterSrc: "/linocut/accordion-after.webp",
      afterAlt: "Accordion still life transformed into a classical linoleum block print",
    },
    {
      title: {
        en: "Hare portrait to linocut",
        "zh-CN": "野兔肖像转油毡版",
        ja: "野ウサギをリノカットに",
        ko: "산토끼 초상을 리노컷으로",
      },
      note: {
        en: "Ears, eye and whiskers stay readable while fur prints as flat black planes with clean carved edges.",
        "zh-CN": "耳朵、眼睛和胡须保持清楚，皮毛变成平涂黑块与干净的刻边。",
        ja: "耳、目、ひげは読み取れ、毛並みは平らな黒の面と鋭い彫り縁になります。",
        ko: "귀와 눈, 수염은 읽히고 털은 평면 검정과 깔끔한 조각 가장자리로 인쇄됩니다.",
      },
      beforeSrc: "/linocut/hare-original.webp",
      beforeAlt: "Close-up portrait of a grey hare",
      afterSrc: "/linocut/hare-after.webp",
      afterAlt: "Hare portrait printed as a flat black linocut",
    },
    {
      title: {
        en: "Cactus pots to two-colour print",
        "zh-CN": "仙人掌盆栽转双色版画",
        ja: "サボテンの鉢を二色刷りに",
        ko: "선인장 화분을 두 색 판화로",
      },
      note: {
        en: "Terracotta pots print as one ochre spot while the cacti stay flat black.",
        "zh-CN": "陶盆用一个赭色专色印，仙人掌保持平涂黑。",
        ja: "テラコッタの鉢はオーカーの一点で、サボテンは平らな黒で刷ります。",
        ko: "테라코타 화분은 오커 한 색으로, 선인장은 평면 검정으로 인쇄됩니다.",
      },
      beforeSrc: "/linocut/cactus-original.webp",
      beforeAlt: "Several small cacti in terracotta pots on a wooden table",
      afterSrc: "/linocut/cactus-after.webp",
      afterAlt: "Cactus pots printed as a black and ochre linocut",
    },
  ],
};
