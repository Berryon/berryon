export const silkscreenExampleSection = {
  eyebrow: {
    en: "PHOTO TO SILKSCREEN",
    "zh-CN": "照片转丝网印刷",
    ja: "写真からシルクスクリーンへ",
    ko: "사진을 실크스크린으로",
  },
  title: {
    en: "Keep the subject. Print it in spot-color screens.",
    "zh-CN": "保留主体，用二到四套平涂专色网印重新塑造色块。",
    ja: "被写体を残し、2〜4色のフラットなスポットインクで形をつくる。",
    ko: "피사체는 유지하고 2–4색 평평한 스팟 잉크 스크린으로 형태를 만드세요.",
  },
  body: {
    en: "Each pair keeps the source photo visible, then shows the generated silkscreen beside it. An electric guitar, retro instant camera, vinyl record, yellow taxi, chili peppers, and boombox make the range clear—without foxes, bicycles, lighthouses, or serum bottles.",
    "zh-CN":
      "每一组都保留源照片，再并排展示生成后的丝网印刷 / 波普丝印。电吉他、复古拍立得、黑胶、黄色出租车、辣椒静物和收录机共同说明适用范围，不使用狐狸、自行车、灯塔或精华液瓶。",
    ja: "各例で元写真を残し、生成したシルクスクリーンを並べて比較します。エレキギター、レトロなインスタントカメラ、レコード、黄色いタクシー、唐辛子、ブームボックスまで、キツネや自転車、灯台、美容液ボトルなしで幅を示します。",
    ko: "각 사례는 원본 사진을 유지하고 생성된 실크스크린을 나란히 보여줍니다. 일렉트릭 기타, 레트로 즉석 카메라, 바이닐, 노란 택시, 고추 정물, 붐박스까지 여우·자전거·등대·세럼 병 없이 활용 범위를 확인할 수 있습니다.",
  },
  beforeLabel: { en: "PHOTO", "zh-CN": "原始照片", ja: "元の写真", ko: "원본 사진" },
  afterLabel: {
    en: "SILKSCREEN",
    "zh-CN": "丝网印刷",
    ja: "シルクスクリーン",
    ko: "실크스크린",
  },
  // Demo pairs generated as photoreal sources + matching silkscreen / screen-print afters
  // for this lander (not a verified Berryon production generation). Subjects are
  // unique to this tool: electric guitar, instant camera, vinyl record, yellow taxi,
  // chili peppers, boombox.
  examples: [
    {
      title: {
        en: "Electric guitar to pop silkscreen",
        "zh-CN": "电吉他转波普丝网版画",
        ja: "エレキギターをポップなシルクスクリーンに",
        ko: "일렉트릭 기타를 팝 실크스크린으로",
      },
      note: {
        en: "The body, pickups, and headstock stay readable while the instrument rebuilds as yellow, magenta, and black spot screens on cream paper.",
        "zh-CN": "琴身、拾音器和琴头仍然可辨，乐器则重建为米色纸上的黄、品红与黑专色网印层。",
        ja: "ボディ、ピックアップ、ヘッドを読み取りやすく保ち、黄・マゼンタ・黒のスポットインクとして描きます。",
        ko: "바디, 픽업, 헤드스톡은 읽을 수 있게 유지하고 노랑·마젠타·검정 스팟 스크린으로 바꿉니다.",
      },
      beforeSrc: "/silkscreen/guitar-original.webp",
      beforeAlt: "Studio photograph of a sunburst electric guitar on a cream linen backdrop",
      afterSrc: "/silkscreen/guitar-after.webp",
      afterAlt: "Electric guitar photograph transformed into a Warhol-style silkscreen print",
    },
    {
      title: {
        en: "Instant camera to graphic silkscreen",
        "zh-CN": "拍立得相机转图形丝印",
        ja: "インスタントカメラをグラフィックなシルクスクリーンに",
        ko: "즉석 카메라를 그래픽 실크스크린으로",
      },
      note: {
        en: "The lens, rainbow stripe, and boxy body remain while plastic and metal print as red, blue, and cream ink screens—not carved linoleum planes.",
        "zh-CN":
          "镜头、彩虹饰带和方正机身仍然保留，塑料与金属则以红、蓝、米色网印层呈现，不是油毡刻面。",
        ja: "レンズ、虹色の帯、箱型ボディを残し、プラスチックと金属をリノカットではなく赤・青・クリームのインク面として描きます。",
        ko: "렌즈, 무지개 스트라이프, 상자형 바디는 유지하고 플라스틱과 금속을 리노컷이 아닌 빨강·파랑·크림 잉크 스크린으로 바꿉니다.",
      },
      beforeSrc: "/silkscreen/camera-original.webp",
      beforeAlt: "Still-life photograph of a retro beige instant camera on a wooden table",
      afterSrc: "/silkscreen/camera-after.webp",
      afterAlt: "Instant camera photograph transformed into a limited-color silkscreen print",
    },
    {
      title: {
        en: "Vinyl record to album silkscreen",
        "zh-CN": "黑胶唱片转专辑丝印",
        ja: "レコードをアルバムのシルクスクリーンに",
        ko: "바이닐 레코드를 앨범 실크스크린으로",
      },
      note: {
        en: "The disc, sleeve, and circular label stay in place while color reduces to black, hot pink, and mustard screens with a slight layer shift.",
        "zh-CN":
          "唱片、封套和圆形标签的位置都被保留，颜色则收成黑、桃红与芥末黄专色，并带一点套色错位。",
        ja: "盤、スリーブ、円形ラベルの位置を保ち、色を黒・ホットピンク・マスタードに絞り、わずかな見当ズレを残します。",
        ko: "디스크, 슬리브, 원형 라벨의 위치는 유지하고 색을 검정·핫핑크·머스타드로 줄이며 약간의 층 어긋남을 남깁니다.",
      },
      beforeSrc: "/silkscreen/vinyl-original.webp",
      beforeAlt: "Still-life photograph of a black vinyl LP sliding from a cream album sleeve",
      afterSrc: "/silkscreen/vinyl-after.webp",
      afterAlt: "Vinyl record photograph transformed into a pop-art silkscreen still life",
    },
    {
      title: {
        en: "Yellow taxi to street silkscreen",
        "zh-CN": "黄色出租车转街景丝印",
        ja: "黄色いタクシーを街のシルクスクリーンに",
        ko: "노란 택시를 거리 실크스크린으로",
      },
      note: {
        en: "The cab silhouette, bumper, and windows stay recognizable while paint rebuilds as taxi-yellow, red, and black matte screens—not fluorescent risograph.",
        "zh-CN":
          "车身剪影、保险杠和车窗仍然能被认出，漆面则重建为出租车黄、红与黑的哑光网印，不是荧光孔版。",
        ja: "車体のシルエット、バンパー、窓を認識できるまま、塗色をタクシーイエロー、赤、黒のマットインクとして描き、蛍光リソグラフにはしません。",
        ko: "차체 실루엣, 범퍼, 창문은 알아볼 수 있게 유지하고 도색을 택시 노랑·빨강·검정 매트 스크린으로 바꾸며 형광 리소그래프가 아닙니다.",
      },
      beforeSrc: "/silkscreen/taxi-original.webp",
      beforeAlt: "Street photograph of a classic yellow taxi cab in three-quarter view",
      afterSrc: "/silkscreen/taxi-after.webp",
      afterAlt: "Yellow taxi photograph transformed into a pop silkscreen street print",
    },
    {
      title: {
        en: "Chili peppers to still-life silkscreen",
        "zh-CN": "辣椒静物转套色网印",
        ja: "唐辛子を静物のシルクスクリーンに",
        ko: "고추 정물을 실크스크린으로",
      },
      note: {
        en: "The peppers stay a living still life—never a serum bottle—while color reduces to chili red, olive, and black screens on cream paper.",
        "zh-CN": "辣椒仍然是活体静物，绝不是精华液瓶；颜色则收成米色纸上的辣椒红、橄榄绿与黑专色。",
        ja: "唐辛子は生きた静物のまま（美容液ボトルではない）、色をチリレッド、オリーブ、黒に絞ります。",
        ko: "고추는 살아있는 정물로 유지하며 세럼 병이 아닙니다. 색은 칠리 레드, 올리브, 검정으로 줄어듭니다.",
      },
      beforeSrc: "/silkscreen/peppers-original.webp",
      beforeAlt: "Kitchen still-life photograph of red and green chili peppers on a wooden board",
      afterSrc: "/silkscreen/peppers-after.webp",
      afterAlt: "Chili pepper still life transformed into a limited-color silkscreen print",
    },
    {
      title: {
        en: "Boombox to object silkscreen",
        "zh-CN": "收录机转物件丝印",
        ja: "ブームボックスをオブジェのシルクスクリーンに",
        ko: "붐박스를 오브제 실크스크린으로",
      },
      note: {
        en: "Speaker grilles, handle, and cassette deck remain while plastic rebuilds as teal, orange, and black graphic screens—not woodcut grain or etching lines.",
        "zh-CN":
          "喇叭网、提手和卡带仓仍然保留，塑料则重建为青绿、橙与黑的图形网印层，不是木纹刻刀或蚀刻细线。",
        ja: "スピーカー網、ハンドル、カセット部を残し、プラスチックを木目やエッチング細線ではなくティール、オレンジ、黒のグラフィック面として描きます。",
        ko: "스피커 그릴, 손잡이, 카세트 덱은 유지하고 플라스틱을 나무결이나 에칭 세선이 아닌 틸·오렌지·검정 그래픽 스크린으로 바꿉니다.",
      },
      beforeSrc: "/silkscreen/boombox-original.webp",
      beforeAlt:
        "Still-life photograph of a 1980s portable boombox cassette player on a concrete stoop",
      afterSrc: "/silkscreen/boombox-after.webp",
      afterAlt: "Boombox photograph transformed into a classical silkscreen print",
    },
    {
      title: {
        en: "Banana bunch to pop print",
        "zh-CN": "香蕉串转波普印",
        ja: "バナナをポッププリントに",
        ko: "바나나를 팝 프린트로",
      },
      note: {
        en: "Yellow fruit, a hot pink field and one black shadow line, printed as three flat screens.",
        "zh-CN": "黄色果实、桃红底色和一条黑色影线，用三个平涂网版印出。",
        ja: "黄色い実、ホットピンクの地、黒い影線を三つのフラットな版で刷ります。",
        ko: "노란 열매, 핫핑크 바탕, 검은 그림자 선을 세 개의 평면 판으로 인쇄합니다.",
      },
      beforeSrc: "/silkscreen/banana-original.webp",
      beforeAlt: "Yellow bananas arranged on a pink surface",
      afterSrc: "/silkscreen/banana-after.webp",
      afterAlt: "Bananas printed as a three-colour pop silkscreen",
    },
    {
      title: {
        en: "Keyboard to spot-colour print",
        "zh-CN": "键盘转专色印",
        ja: "キーボードをスポットカラーに",
        ko: "키보드를 별색 인쇄로",
      },
      note: {
        en: "Key rows stay readable in red, black and cream with a slight screen shift.",
        "zh-CN": "键位在红、黑、奶油三色里依然清楚，网版略有错位。",
        ja: "赤、黒、クリームの版でキーの列は読み取れ、わずかな版ずれが残ります。",
        ko: "빨강, 검정, 크림 판으로 키 배열이 읽히고 판이 살짝 어긋납니다.",
      },
      beforeSrc: "/silkscreen/keyboard-original.webp",
      beforeAlt: "Black and red mechanical keyboard photographed at an angle",
      afterSrc: "/silkscreen/keyboard-after.webp",
      afterAlt: "Mechanical keyboard printed in red, black and cream spot screens",
    },
  ],
};
