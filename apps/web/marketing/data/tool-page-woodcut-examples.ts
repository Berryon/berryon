export const woodcutExampleSection = {
  eyebrow: {
    en: "PHOTO TO WOODCUT",
    "zh-CN": "照片转木刻",
    ja: "写真からウッドカットへ",
    ko: "사진을 우드컷으로",
  },
  title: {
    en: "Keep the subject. Carve it in relief ink.",
    "zh-CN": "保留主体，用刻刀线条和木纹墨色重新塑造明暗。",
    ja: "被写体を残し、彫りの線と木目のインクで陰影をつける。",
    ko: "피사체는 유지하고 조각 선과 나무결 잉크로 명암을 만드세요.",
  },
  body: {
    en: "Each pair keeps the source photo visible, then shows the generated woodcut beside it. A storm lighthouse, ceramic teapot, motorcycle helmet, raven, typewriter, and tall ship make the range clear—without sneakers, watches, coffee, or serum bottles.",
    "zh-CN":
      "每一组都保留源照片，再并排展示生成后的木刻。风暴灯塔、陶壶、摩托车盔、乌鸦、打字机和帆船共同说明适用范围，不使用运动鞋、腕表、咖啡或精华液瓶。",
    ja: "各例で元写真を残し、生成したウッドカットを並べて比較します。嵐の灯台、陶製の急須、ヘルメット、カラス、タイプライター、帆船まで、スニーカーや時計、コーヒー、美容液ボトルなしで幅を示します。",
    ko: "각 사례는 원본 사진을 유지하고 생성된 우드컷을 나란히 보여줍니다. 폭풍 등대, 도자기 주전자, 헬멧, 까마귀, 타자기, 범선까지 스니커즈·시계·커피·세럼 병 없이 활용 범위를 확인할 수 있습니다.",
  },
  beforeLabel: { en: "PHOTO", "zh-CN": "原始照片", ja: "元の写真", ko: "원본 사진" },
  afterLabel: {
    en: "WOODCUT",
    "zh-CN": "木刻",
    ja: "ウッドカット",
    ko: "우드컷",
  },
  // Demo pairs generated as photoreal sources + matching woodcut afters for this
  // lander (not a verified Berryon production generation). Subjects are unique
  // to this tool: lighthouse, teapot, helmet, raven, typewriter, ship.
  examples: [
    {
      title: {
        en: "Coastal lighthouse to relief print",
        "zh-CN": "海岸灯塔转木刻版画",
        ja: "海岸の灯台をレリーフ版画に",
        ko: "해안 등대를 부조 판화로",
      },
      note: {
        en: "The tower, keeper house, cliffs, and breaking surf stay in place while storm clouds become carved gouge lines and wood-grain ink.",
        "zh-CN": "灯塔、守灯人小屋、悬崖和拍岸浪花的位置都被保留，风暴云则变成刻刀线条与木纹墨色。",
        ja: "塔、灯台守の小屋、崖、砕ける波の位置を保ち、嵐の雲を彫りの線と木目のインクに置き換えます。",
        ko: "등탑, 등대지기 집, 절벽, 부서지는 파도의 위치는 유지하고 폭풍 구름을 조각 선과 나무결 잉크로 바꿉니다.",
      },
      beforeSrc: "/woodcut/lighthouse-original.webp",
      beforeAlt: "Stormy coastal photograph of a white lighthouse on a rocky headland",
      afterSrc: "/woodcut/lighthouse-after.webp",
      afterAlt: "Lighthouse photograph transformed into a classical woodcut relief print",
    },
    {
      title: {
        en: "Ceramic teapot to table woodcut",
        "zh-CN": "陶壶转桌面木刻",
        ja: "陶製の急須を卓上ウッドカットに",
        ko: "도자기 주전자를 테이블 우드컷으로",
      },
      note: {
        en: "The arched handle, spout, lid, and companion cup remain readable while table grain and window light print as carved hatching.",
        "zh-CN": "拱形提梁、壶嘴、壶盖和旁边的杯子仍然可辨，桌面木纹与窗光则以刻线排线呈现。",
        ja: "アーチ状の取っ手、注ぎ口、蓋、隣の湯飲みを読み取りやすく保ち、テーブルの木目と窓光を彫りのハッチングにします。",
        ko: "아치형 손잡이, 주둥이, 뚜껑, 옆 찻잔은 읽을 수 있게 유지하고 테이블 결과 창가 빛을 조각 해칭으로 바꿉니다.",
      },
      beforeSrc: "/woodcut/teapot-original.webp",
      beforeAlt: "Window-light still life of a white speckled teapot and cup on oak",
      afterSrc: "/woodcut/teapot-after.webp",
      afterAlt: "Teapot still life transformed into a woodcut relief print on cream paper",
    },
    {
      title: {
        en: "Night helmet to carved visor",
        "zh-CN": "夜色头盔转木刻护目镜",
        ja: "夜のヘルメットを彫りのバイザーに",
        ko: "밤 헬멧을 조각 바이저로",
      },
      note: {
        en: "The visor, chin bar, and wet asphalt stay recognizable while city bokeh becomes clustered carved highlights on paper.",
        "zh-CN": "护目镜、下颌护和下湿沥青仍然能被认出，城市光斑则变成纸上成团的刻线高光。",
        ja: "バイザー、チンバー、濡れた路面を認識できるまま、街のボケ光を紙上の彫られたハイライトに変えます。",
        ko: "바이저, 턱 가드, 젖은 아스팔트는 알아볼 수 있게 유지하고 도시 보케를 종이 위 조각 하이라이트로 바꿉니다.",
      },
      beforeSrc: "/woodcut/helmet-original.webp",
      beforeAlt: "Dusk photograph of a matte black motorcycle helmet on wet city asphalt",
      afterSrc: "/woodcut/helmet-after.webp",
      afterAlt: "Motorcycle helmet photograph transformed into a woodcut night print",
    },
    {
      title: {
        en: "Raven to wildlife woodcut",
        "zh-CN": "乌鸦转野生木刻",
        ja: "カラスを野生のウッドカットに",
        ko: "까마귀를 야생 우드컷으로",
      },
      note: {
        en: "The beak, perched pose, and lichen branch stay sharp while plumage becomes dense carved hatching instead of photographic black.",
        "zh-CN": "喙、停栖姿态和长苔枝条仍然清晰，羽毛则变成密集的刻线排线，而不是照片里的纯黑。",
        ja: "くちばし、止まり方、苔の枝をシャープに保ち、羽を写真の黒ではなく密な彫りのハッチングに変えます。",
        ko: "부리, 앉은 자세, 이끼 가지를 선명하게 유지하고 깃털을 사진의 검은색 대신 촘촘한 조각 해칭으로 바꿉니다.",
      },
      beforeSrc: "/woodcut/raven-original.webp",
      beforeAlt: "Wildlife photograph of a raven perched on a lichen-covered winter branch",
      afterSrc: "/woodcut/raven-after.webp",
      afterAlt: "Raven photograph transformed into a classical woodcut wildlife print",
    },
    {
      title: {
        en: "Typewriter to lamplit woodcut",
        "zh-CN": "打字机转灯下木刻",
        ja: "タイプライターを灯りのウッドカットに",
        ko: "타자기를 램프 우드컷으로",
      },
      note: {
        en: "Round keys, the blank sheet, lamp, books, and pen remain while polished metal and paper glow rebuild as carved ink and hatching.",
        "zh-CN":
          "圆形按键、空白纸张、台灯、书叠和钢笔都被保留，抛光金属与纸面反光则重建为刻墨与排线。",
        ja: "丸いキー、白紙、ランプ、本、ペンを残し、研磨された金属と紙の輝きを彫りのインクとハッチングとして描きます。",
        ko: "둥근 키, 백지, 램프, 책, 펜은 유지하고 광택 금속과 종이 빛을 조각 잉크와 해칭으로 다시 그립니다.",
      },
      beforeSrc: "/woodcut/typewriter-original.webp",
      beforeAlt: "Warm lamplight photograph of a vintage typewriter with a blank sheet of paper",
      afterSrc: "/woodcut/typewriter-after.webp",
      afterAlt: "Typewriter still life transformed into a woodcut desk print",
    },
    {
      title: {
        en: "Tall ship to storm woodcut",
        "zh-CN": "帆船转风暴木刻",
        ja: "帆船を嵐のウッドカットへ",
        ko: "범선을 폭풍 우드컷으로",
      },
      note: {
        en: "Masts, sails, hull, and whitecaps stay in place while the storm sky is rebuilt as bold gouge lines on cream paper.",
        "zh-CN": "桅杆、帆面、船体和白浪的位置都被保留，风暴天空则重建为米色纸上的粗刻刀线条。",
        ja: "マスト、帆、船体、白波の位置を保ち、嵐の空をクリーム色の紙の上の太い彫り線として描きます。",
        ko: "돛대, 돛, 선체, 흰 파도의 위치는 유지하고 폭풍 하늘을 크림색 종이 위 굵은 조각 선으로 다시 그립니다.",
      },
      beforeSrc: "/woodcut/ship-original.webp",
      beforeAlt: "Stormy seascape photograph of a three-masted wooden sailing ship",
      afterSrc: "/woodcut/ship-after.webp",
      afterAlt: "Sailing ship photograph transformed into a woodcut maritime relief print",
    },
    {
      title: {
        en: "Snow cabin to relief print",
        "zh-CN": "雪夜小屋转木刻",
        ja: "雪の小屋を木版に",
        ko: "눈 덮인 오두막을 목판으로",
      },
      note: {
        en: "The lit windows stay unprinted while snow, pines and tracks become carved gouge lines.",
        "zh-CN": "亮着的窗子留白不印，雪地、松林和脚印变成刻刀线条。",
        ja: "灯りの窓は刷らずに残し、雪原、松林、足跡は彫り跡の線になります。",
        ko: "불 켜진 창은 인쇄하지 않고 남기며 눈밭, 소나무, 발자국은 조각선이 됩니다.",
      },
      beforeSrc: "/woodcut/cabin-original.webp",
      beforeAlt: "Cabin glowing in snowy woods at night",
      afterSrc: "/woodcut/cabin-after.webp",
      afterAlt: "Snowy cabin printed as a black relief woodcut",
    },
    {
      title: {
        en: "Stag portrait to carved relief",
        "zh-CN": "雄鹿肖像转木刻",
        ja: "雄鹿の肖像を木版に",
        ko: "수사슴 초상을 목판으로",
      },
      note: {
        en: "Antlers read as bold gouge strokes and the coat as dense hatching, without losing the animal's face.",
        "zh-CN": "鹿角是大胆的刻痕，皮毛是密集排线，同时保住鹿的脸。",
        ja: "枝角は大胆な彫り跡、毛並みは密なハッチングで表し、顔は保ちます。",
        ko: "뿔은 굵은 조각선, 털은 촘촘한 해칭으로 표현하고 얼굴은 유지합니다.",
      },
      beforeSrc: "/woodcut/stag-original.webp",
      beforeAlt: "Portrait of a red deer stag with large antlers",
      afterSrc: "/woodcut/stag-after.webp",
      afterAlt: "Stag portrait carved as a bold relief woodcut",
    },
  ],
};
