export const etchingExampleSection = {
  eyebrow: {
    en: "PHOTO TO ETCHING",
    "zh-CN": "照片转蚀刻",
    ja: "写真からエッチングへ",
    ko: "사진을 에칭으로",
  },
  title: {
    en: "Keep the subject. Bite it into copper-plate line.",
    "zh-CN": "保留主体，用细针线和酸蚀凹版重新塑造明暗。",
    ja: "被写体を残し、細針と腐食の凹版線で陰影をつける。",
    ko: "피사체는 유지하고 가는 바늘 선과 부식 요판 선으로 명암을 만드세요.",
  },
  body: {
    en: "Each pair keeps the source photo visible, then shows the generated intaglio etching beside it. A barn owl, gothic cathedral, violin, steam locomotive, orchid bloom, and fountain-pen desk make the range clear—without sneakers, watches, coffee, or serum bottles.",
    "zh-CN":
      "每一组都保留源照片，再并排展示生成后的凹版蚀刻。仓鸮、哥特教堂、小提琴、蒸汽机车、兰花和钢笔书桌共同说明适用范围，不使用运动鞋、腕表、咖啡或精华液瓶。",
    ja: "各例で元写真を残し、生成した凹版エッチングを並べて比較します。メンフクロウ、ゴシック聖堂、バイオリン、蒸気機関車、蘭、万年筆の机まで、スニーカーや時計、コーヒー、美容液ボトルなしで幅を示します。",
    ko: "각 사례는 원본 사진을 유지하고 생성된 요판 에칭을 나란히 보여줍니다. 부엉이, 고딕 성당, 바이올린, 증기 기관차, 난초, 만년필 책상까지 스니커즈·시계·커피·세럼 병 없이 활용 범위를 확인할 수 있습니다.",
  },
  beforeLabel: { en: "PHOTO", "zh-CN": "原始照片", ja: "元の写真", ko: "원본 사진" },
  afterLabel: {
    en: "ETCHING",
    "zh-CN": "蚀刻",
    ja: "エッチング",
    ko: "에칭",
  },
  // Demo pairs generated as photoreal sources + matching intaglio etching afters
  // for this lander (not a verified Berryon production generation). Subjects are
  // unique to this tool: owl, cathedral, violin, locomotive, orchid, fountain-pen.
  examples: [
    {
      title: {
        en: "Barn owl to copper-plate etching",
        "zh-CN": "仓鸮转铜版蚀刻",
        ja: "メンフクロウを銅版エッチングに",
        ko: "부엉이를 동판 에칭으로",
      },
      note: {
        en: "The facial disc, dark eyes, and barred plumage stay readable while feathers rebuild as fine bitten lines, crosshatch, and plate tone on cream paper.",
        "zh-CN":
          "面盘、深色眼睛和横斑羽毛仍然可辨，羽毛则重建为米色纸上的细酸蚀线、交叉排线和版调。",
        ja: "顔盤、暗い目、横斑の羽を読み取りやすく保ち、羽を細い腐食線、クロスハッチ、プレートトーンとして描きます。",
        ko: "얼굴 원반, 어두운 눈, 가로무늬 깃털은 읽을 수 있게 유지하고 깃털을 가는 부식 선, 크로스해칭, 플레이트 톤으로 다시 그립니다.",
      },
      beforeSrc: "/etching/owl-original.webp",
      beforeAlt: "Close wildlife photograph of a barn owl facial disc and barred plumage",
      afterSrc: "/etching/owl-after.webp",
      afterAlt: "Barn owl photograph transformed into a classical intaglio copper-plate etching",
    },
    {
      title: {
        en: "Gothic facade to architectural etching",
        "zh-CN": "哥特立面转建筑蚀刻",
        ja: "ゴシックファサードを建築エッチングに",
        ko: "고딕 파사드를 건축 에칭으로",
      },
      note: {
        en: "The rose window, pointed arches, and limestone tracery stay in place while stone carving becomes delicate needle lines and bitten crosshatch.",
        "zh-CN": "玫瑰窗、尖拱和石灰石花窗的位置都被保留，石雕则变成细针线和酸蚀交叉排线。",
        ja: "バラ窓、尖頭アーチ、石灰岩のトレーサリーの位置を保ち、石彫を細い針線と腐食ハッチングに変えます。",
        ko: "장미창, 첨두 아치, 석회암 트레이서리의 위치는 유지하고 석조 조각을 가는 바늘 선과 부식 해칭으로 바꿉니다.",
      },
      beforeSrc: "/etching/cathedral-original.webp",
      beforeAlt: "Architectural photograph of a Gothic cathedral west facade and rose window",
      afterSrc: "/etching/cathedral-after.webp",
      afterAlt: "Cathedral facade photograph transformed into an intaglio architectural etching",
    },
    {
      title: {
        en: "Violin still life to chamber etching",
        "zh-CN": "小提琴静物转室内蚀刻",
        ja: "バイオリンの静物を室内エッチングに",
        ko: "바이올린 정물을 실내 에칭으로",
      },
      note: {
        en: "The f-holes, bridge, strings, and music stand remain while maple grain and room light print as fine copper-plate hatching.",
        "zh-CN": "f 孔、琴马、琴弦和谱架仍然保留，枫木纹与室内光线则以细铜版排线呈现。",
        ja: "f 字孔、駒、弦、譜面台を残し、楓の木目と室内光を細い銅版ハッチングとして描きます。",
        ko: "f홀, 브리지, 현, 보면대는 유지하고 단풍나무 결과 실내 빛을 가는 동판 해칭으로 그립니다.",
      },
      beforeSrc: "/etching/violin-original.webp",
      beforeAlt: "Still-life photograph of a classical violin on a wooden music stand",
      afterSrc: "/etching/violin-after.webp",
      afterAlt: "Violin still life transformed into a classical intaglio etching on cream paper",
    },
    {
      title: {
        en: "Steam locomotive to industrial etching",
        "zh-CN": "蒸汽机车转工业蚀刻",
        ja: "蒸気機関車を産業エッチングに",
        ko: "증기 기관차를 산업 에칭으로",
      },
      note: {
        en: "Driving wheels, rods, boiler, and drifting steam stay recognizable while metal planes rebuild as bitten line and wiped plate tone.",
        "zh-CN": "动轮、连杆、锅炉和飘散蒸汽仍然能被认出，金属体面则重建为酸蚀线条与擦版版调。",
        ja: "動輪、ロッド、ボイラー、漂う蒸気を認識できるまま、金属面を腐食線と拭き残しのプレートトーンに変えます。",
        ko: "구동 바퀴, 로드, 보일러, 흩어지는 증기는 알아볼 수 있게 유지하고 금속면을 부식 선과 닦아낸 플레이트 톤으로 바꿉니다.",
      },
      beforeSrc: "/etching/locomotive-original.webp",
      beforeAlt: "Heritage-railway photograph of a black steam locomotive in three-quarter view",
      afterSrc: "/etching/locomotive-after.webp",
      afterAlt: "Steam locomotive photograph transformed into an intaglio industrial etching",
    },
    {
      title: {
        en: "Orchid bloom to botanical etching",
        "zh-CN": "兰花转植物蚀刻",
        ja: "蘭の花を植物エッチングに",
        ko: "난초를 식물 에칭으로",
      },
      note: {
        en: "Petals, labellum, and stem stay a living plant—never a serum bottle—while veining becomes fine needle line on cream paper.",
        "zh-CN": "花瓣、唇瓣和茎仍然是活体植株，绝不是精华液瓶；叶脉则变成米色纸上的细针线。",
        ja: "花弁、唇弁、茎は生きた植物のまま（美容液ボトルではない）、葉脈をクリーム色の紙の細い針線にします。",
        ko: "꽃잎, 순판, 줄기는 살아있는 식물로 유지하며 세럼 병이 아닙니다. 잎맥은 크림색 종이 위 가는 바늘 선이 됩니다.",
      },
      beforeSrc: "/etching/orchid-original.webp",
      beforeAlt: "Botanical close-up of a single white Phalaenopsis orchid bloom on a green stem",
      afterSrc: "/etching/orchid-after.webp",
      afterAlt: "Orchid bloom photograph transformed into a classical botanical intaglio etching",
    },
    {
      title: {
        en: "Fountain pen to stationery etching",
        "zh-CN": "钢笔转文具蚀刻",
        ja: "万年筆を文房具エッチングに",
        ko: "만년필을 문구 에칭으로",
      },
      note: {
        en: "The nib, barrel, glass ink bottle, and blotting paper remain stationery—not perfume packaging—while glass and wood rebuild as bitten hatching.",
        "zh-CN":
          "笔尖、笔杆、玻璃墨水瓶和吸墨纸仍然是文具，不是香水包装；玻璃与木纹则以酸蚀排线重建。",
        ja: "ペン先、軸、ガラスのインク瓶、吸取紙は文房具のまま（香水瓶ではない）、ガラスと木目を腐食ハッチングとして描きます。",
        ko: "펜촉, 몸통, 유리 잉크병, 흡수지는 문구로 유지하며 향수 포장이 아닙니다. 유리와 나무는 부식 해칭으로 다시 그립니다.",
      },
      beforeSrc: "/etching/fountain-pen-original.webp",
      beforeAlt:
        "Desk still-life photograph of a fountain pen and glass ink bottle on blotting paper",
      afterSrc: "/etching/fountain-pen-after.webp",
      afterAlt: "Fountain-pen still life transformed into a classical stationery intaglio etching",
    },
    {
      title: {
        en: "Crab study to copper etching",
        "zh-CN": "螃蟹转铜版蚀刻",
        ja: "蟹を銅版エッチングに",
        ko: "게를 동판 에칭으로",
      },
      note: {
        en: "Shell, claws and leg joints become fine bitten lines with a light plate tone on cream paper.",
        "zh-CN": "蟹壳、蟹钳和腿节变成细密的腐蚀线条，奶油色纸上留一层浅版灰。",
        ja: "甲羅、はさみ、脚の節は細い腐食線になり、クリーム色の紙に薄い版の調子が残ります。",
        ko: "껍질과 집게, 다리 마디가 가는 부식선이 되고 크림색 종이에 옅은 판 톤이 남습니다.",
      },
      beforeSrc: "/etching/crab-original.webp",
      beforeAlt: "Dark crab with raised claws photographed on white",
      afterSrc: "/etching/crab-after.webp",
      afterAlt: "Crab drawn as a fine copper-plate etching with plate tone",
    },
    {
      title: {
        en: "Rusted padlock to etch",
        "zh-CN": "锈锁转蚀刻",
        ja: "錆びた錠前をエッチングに",
        ko: "녹슨 자물쇠를 에칭으로",
      },
      note: {
        en: "Corrosion becomes dense needle hatching inside a soft plate mark.",
        "zh-CN": "锈迹化为密集针刻排线，外面留一圈柔和的版痕。",
        ja: "錆は密なニードルハッチングになり、柔らかな版の跡が残ります。",
        ko: "부식은 촘촘한 니들 해칭이 되고 부드러운 판 자국이 남습니다.",
      },
      beforeSrc: "/etching/padlock-original.webp",
      beforeAlt: "Old rusted padlock photographed at close range",
      afterSrc: "/etching/padlock-after.webp",
      afterAlt: "Rusted padlock bitten into a copper-plate etching",
    },
  ],
};
