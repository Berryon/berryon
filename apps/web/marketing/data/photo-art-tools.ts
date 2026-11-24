import type { MarketingLocale } from "../lib/i18n";
import type { MarketingToolPage } from "./schemas";
import type { ToolPageExampleSection } from "./tool-page-examples";
import type { ToolPageStandardSections } from "./tool-page-standard-sections";

export const photoArtSlugs = [
  "photo-to-illustration",
  "photo-to-oil-painting",
  "photo-to-crayon",
] as const;
type PhotoArtSlug = (typeof photoArtSlugs)[number];

type ArtCopy = {
  title: string;
  description: string;
  difference: [string, string];
  output: [string, string];
  examples: [string, string][];
};

const copy: Record<MarketingLocale, Record<PhotoArtSlug, ArtCopy>> = {
  en: {
    "photo-to-crayon": {
      title: "Photo to Crayon Drawing",
      description:
        "Turn a photo into a light pastel crayon drawing with grainy lines, a few soft colors, and room to breathe. Upload your photo to apply the AI crayon effect—no prompt needed.",
      difference: [
        "What does this crayon filter do?",
        "It redraws the subject with loose, broken crayon lines and simplifies the surroundings on near-white paper. It keeps recognizable visual cues rather than tracing every detail or applying a texture overlay.",
      ],
      output: [
        "Will I get the original photo and drawing in one poster?",
        "The tool generates one standalone crayon illustration. Download it or open it in Berryon's canvas to arrange it beside your original photo and add your own text.",
      ],
      examples: [
        [
          "A bicycle, remembered in a few lines",
          "Yellow tubing, blue wheel rims, and a flower basket remain recognizable while spokes and the wooden doorway become a few rough marks.",
        ],
        [
          "A familiar face and red bandana",
          "The dog's floppy ears, face markings, and red scarf carry its character; loose pigment replaces individual hairs and fabric patterns.",
        ],
        [
          "A rainy afternoon in Busan",
          "A yellow umbrella and the traveler's silhouette anchor a small sketch, with the railing and falling rain reduced to a few loose marks.",
        ],
        [
          "The beach huts, in five colors",
          "Each hut keeps one flat crayon color and a rough roof line, with sand left as a few pale strokes.",
        ],
        [
          "A geranium on the table",
          "The terracotta pot stays firm while petals and leaves become loose, broken crayon marks.",
        ],
        [
          "Grapes on the counter",
          "One bunch keeps its silhouette and the crate edge, with individual grapes suggested by texture rather than drawn.",
        ],
        [
          "Durian crates, yellow wall",
          "The stacked crates and the warm wall hold the frame while the spiky fruit simplifies into rough shapes.",
        ],
        [
          "Snow on the crossing",
          "The walking figure and the signals anchor the scene, and falling snow is left as open paper.",
        ],
      ],
    },
    "photo-to-illustration": {
      title: "Photo to Illustration",
      description:
        "Redraw your photo as a clean, hand-drawn illustration with simple color shapes, selective lines, and a quieter background. Upload a photo to begin—no prompt needed.",
      difference: [
        "How is this different from photo to cartoon?",
        "This tool focuses on clean 2D editorial illustration: simplified shapes, coordinated colors, and selective hand-drawn lines. It does not aim for anime, exaggerated cartoon faces, or thick paint texture. The subject stays recognizable, but details can change.",
      ],
      output: [
        "Will I get an editable vector illustration?",
        "No. The result is a raster image, not SVG, paths, or separate paint layers. Download it or continue editing it in Berryon's canvas.",
      ],
      examples: [
        [
          "Architecture in color shapes",
          "Burano's red and yellow facades become clear geometric forms; grouped flowers and simplified shadows keep the street readable without photographic texture.",
        ],
        [
          "A small coastal character",
          "Broad blue shapes quiet the sea while the puffin's orange beak and dark silhouette remain the focal point above the grassy cliff.",
        ],
        [
          "Fur becomes a character study",
          "The red panda's face markings and rounded ears translate into deliberate shapes rather than photographic strands of fur.",
        ],
        [
          "A woodland miniature",
          "The pale mushroom remains the focal point as moss and bark become layers of simpler shapes, with fewer surface details competing for attention.",
        ],
        [
          "A Lisbon tram, flattened into shapes",
          "The yellow tram, its window frames and the street behind it stay readable as clean editorial shapes with one warm shadow tone.",
        ],
        [
          "A flower shop, simplified",
          "Wreaths and plants collapse into grouped masses while the shopfront frame and awning keep the street reading.",
        ],
        [
          "One sailboat, plain water",
          "The hull, mast and rigging stay precise, the sea becomes banded shapes, and the sky is left empty.",
        ],
        [
          "A greenhouse walkway",
          "The frame and path hold the perspective while individual leaves become a few flat plant masses.",
        ],
      ],
    },
    "photo-to-oil-painting": {
      title: "Photo to Oil Painting",
      description:
        "Turn a photo into a digital oil painting with visible brushstrokes, rich pigments, and canvas texture. Upload a portrait, pet, or still life—no physical painting is shipped.",
      difference: [
        "Is this a commissioned oil painting?",
        "No. Berryon generates a digital image with an oil-painted appearance. It is not a hand-painted physical canvas, printing service, or delivery service.",
      ],
      output: [
        "Can I print the result?",
        "You can download the image and arrange printing yourself. Check pixel dimensions, faces, and brush detail at your intended print size; a generated image is not automatically print-ready.",
      ],
      examples: [
        [
          "Sunset in broad strokes",
          "The sailboat silhouette anchors a warm seascape; horizontal brushwork separates glowing water from the lavender sky.",
        ],
        [
          "A portrait in two temperatures",
          "Warm red and cool blue light become painted facial planes, with richer strokes describing the red headpiece.",
        ],
        [
          "Figs, linen, and side light",
          "Glossy fruit, pale ceramic, and folded linen offer three distinct textures for oil-painted edges and highlights.",
        ],
        [
          "One sunflower in a glass vase",
          "The bloom keeps its heavy head and the window light stays pale, now built from thick impasto strokes.",
        ],
        [
          "Moored boats at the harbor",
          "Hulls, rigging and the harbor wall survive while sky and water become loaded, broken brush marks.",
        ],
        [
          "Lake below the ridge",
          "The ridgeline, grassland and water keep their shapes, painted with visible strokes and warm earth tones.",
        ],
        [
          "Three pears on cloth",
          "Fruit, cloth folds and shadow are built from loaded strokes, keeping the still life readable.",
        ],
        [
          "A cafe facade with a clock",
          "Stone, awning and the clock face hold the street while the whole facade turns into warm oils.",
        ],
      ],
    },
  },
  "zh-CN": {
    "photo-to-crayon": {
      title: "照片转蜡笔画",
      description:
        "用粗颗粒线条、柔和粉彩与大面积留白，把照片画成轻盈的蜡笔插画。上传一张照片即可生成，无需填写提示词。",
      difference: [
        "这个蜡笔滤镜会怎样处理照片？",
        "它会用松弛、断续的蜡笔线条重新描绘主体，把周围环境简化在近白纸面上。画面保留辨识特征，不会逐个临摹细节或只叠加一层纹理。",
      ],
      output: [
        "会把原图和蜡笔画拼在同一张海报里吗？",
        "工具生成一张独立蜡笔插画。你可以下载，或进入 Berryon 画布，将结果与原始照片排在一起，再添加自己的文字。",
      ],
      examples: [
        [
          "用几笔记住一辆单车",
          "黄色车架、蓝色轮圈和花篮依然可辨，辐条与木门被简化成几笔粗糙的线条。",
        ],
        [
          "熟悉的表情与红领巾",
          "垂耳、面部花纹和红色领巾保留了小狗的特点，松散的颜料颗粒代替毛发与布料图案。",
        ],
        [
          "釜山的雨天片刻",
          "黄伞与旅行者的身影成为小幅画作的重点，栏杆与雨滴被归纳成几笔松散的线条。",
        ],
        ["五色的海边小屋", "每间小屋保留一块平涂蜡笔色和一条粗糙的屋脊线，沙滩只用几笔浅色带过。"],
        ["桌上的天竺葵", "陶盆轮廓保持明确，花瓣与叶子化成断续的蜡笔笔触。"],
        ["柜台上的葡萄", "一串葡萄保留整体轮廓与木箱边缘，单颗葡萄用颗粒感暗示而不逐个描画。"],
        ["榴莲木箱与黄墙", "堆叠的木箱和暖色墙面撑住画面，带刺的果实简化为几块粗糙形状。"],
        ["落雪的路口", "行走的人影与信号灯成为焦点，飘雪留成纸面的空白。"],
      ],
    },
    "photo-to-illustration": {
      title: "照片转插画",
      description:
        "保留照片中主体的主要特征，用简洁色块、手绘线条和更清晰的层次重新画成插画。上传照片即可开始，无需填写提示词。",
      difference: [
        "这和照片转卡通有什么区别？",
        "这里采用清晰的二维插画表达：简化形状、协调配色，并用少量手绘线条勾勒细节，不追求动漫脸、夸张卡通比例或厚重颜料纹理。主体仍可辨认，但细节可能发生变化。",
      ],
      output: [
        "会得到可编辑的矢量插画吗？",
        "不会。生成结果是位图，不是 SVG、矢量路径或独立绘画图层。你可以下载，也可以进入 Berryon 画布继续编辑。",
      ],
      examples: [
        [
          "用色块重画街道",
          "布拉诺红黄相间的外墙变成清晰的几何形状，花草与阴影被简化，不再依赖照片纹理。",
        ],
        ["海岸边的小主角", "海面被归纳成大块蓝色，海鹦的橙色鸟喙与深色轮廓成为草坡上的视觉重点。"],
        [
          "把毛发画成角色感",
          "小熊猫的面部花纹与圆耳朵，被重新组织成明确的形状，而非一根根写实毛发。",
        ],
        ["林间的微小世界", "苔藓和树皮被归纳成简洁的前后层次，减少表面细节，让浅色蘑菇更突出。"],
        [
          "压成色块的里斯本电车",
          "黄色电车、车窗框和身后的街道都保留为清晰的编辑插画形状，只留一层暖色阴影。",
        ],
        ["简化后的花店门面", "花环与绿植合并成几组色块，店招与遮阳篷仍在，街道依然读得懂。"],
        ["一条帆船，干净的海面", "船身、桅杆和缆绳保持准确，海面变成分层色带，天空留白。"],
        ["温室里的走道", "结构与走道撑住透视，单片叶子被归纳成几块平涂植物体块。"],
      ],
    },
    "photo-to-oil-painting": {
      title: "照片转油画",
      description:
        "把照片转成有笔触、浓郁颜料和画布质感的数字油画。支持人像、宠物和静物，生成的是图片，不寄送实体油画。",
      difference: [
        "这是人工定制的实体油画吗？",
        "不是。Berryon 生成具有油画外观的数字图片，不提供人工手绘、实体画布、印刷或配送服务。",
      ],
      output: [
        "生成结果可以打印吗？",
        "可以下载后自行安排打印。请按预期打印尺寸检查像素、面部与笔触细节；生成图片不等于已经达到印刷要求。",
      ],
      examples: [
        ["用宽笔触画出日落", "帆船剪影稳住画面，横向笔触把发光的水面与淡紫色天空区分开。"],
        ["冷暖光下的人像", "暖红与冷蓝光转化成面部的色彩平面，红色头饰用更厚的笔触表现。"],
        ["无花果、亚麻与侧光", "果肉、浅色陶盘与褶皱亚麻，分别展现油画对材质、边缘和高光的处理。"],
        ["玻璃瓶里的一朵向日葵", "沉甸甸的花头与窗光都保留，只是改用厚重的厚涂笔触堆出来。"],
        ["港口里停泊的渔船", "船体、缆绳与防波堤仍在，天空和水面变成有力的断续笔痕。"],
        ["山脊下的湖面", "山脊、草地与湖面保持轮廓，用可见的笔触和温暖的土色画出。"],
        ["布上的三只梨", "果实、布褶和阴影都由厚颜料笔触堆成，静物依然清楚。"],
        ["带钟表的咖啡馆立面", "石材、遮阳篷和钟面撑住街景，整面外墙化成温暖的油彩。"],
      ],
    },
  },
  ja: {
    "photo-to-crayon": {
      title: "写真をクレヨン画に変換",
      description:
        "粒のある線、やわらかなパステル色、たっぷりの余白で写真を軽やかなクレヨン画に。写真を1枚アップロードするだけで、プロンプトは不要です。",
      difference: [
        "クレヨンフィルターはどのように写真を変えますか？",
        "かすれたゆるいクレヨンの線で被写体を描き直し、背景を白に近い紙の上で簡略化します。特徴を残しつつ細部を省き、単なる質感の重ね合わせにはしません。",
      ],
      output: [
        "元の写真と絵を1枚のポスターにできますか？",
        "生成されるのは独立したクレヨン画1枚です。ダウンロードするか、Berryonのキャンバスで元の写真と並べ、自分の言葉を添えられます。",
      ],
      examples: [
        [
          "数本の線で思い出す自転車",
          "黄色のフレーム、青い車輪、花かごを残し、スポークと木の扉をラフな線に整理。",
        ],
        [
          "いつもの表情と赤いバンダナ",
          "垂れた耳、顔の模様、赤いスカーフで犬らしさを残し、細かな毛や布の柄を粗い顔料に置き換えます。",
        ],
        [
          "釜山の雨の午後",
          "黄色い傘と旅人の姿を小さな絵の中心に。手すりと雨粒は少しのラフな線で表現します。",
        ],
        [
          "五色のビーチハッチ",
          "それぞれの小屋は平らなクレヨンの色と粗い屋根の線だけを残し、砂は淡い数本の線になります。",
        ],
        [
          "テーブルのゼラニウム",
          "テラコッタの鉢はしっかり残し、花びらと葉は途切れたクレヨンの線になります。",
        ],
        [
          "カウンターの葡萄",
          "房のシルエットと木箱の縁を保ち、一粒ずつは描かずに粒状感で示します。",
        ],
        [
          "ドリアンの木箱と黄色い壁",
          "積まれた木箱と暖かな壁が画面を支え、棘のある果実は粗い形に単純化されます。",
        ],
        ["雪の交差点", "歩く人影と信号が軸になり、降る雪は紙の余白として残ります。"],
      ],
    },
    "photo-to-illustration": {
      title: "写真をイラストに変換",
      description:
        "被写体の特徴を残し、シンプルな色面と手描きの線、すっきりした背景で写真をイラストに。アップロードするだけで、プロンプトは不要です。",
      difference: [
        "カートゥーン変換との違いは？",
        "形を整理し、配色と必要な手描きの線で表現する2Dイラストです。アニメ顔、誇張したカートゥーンの比率、厚い絵の具の質感は目指しません。被写体の特徴は残しますが、細部は変わる場合があります。",
      ],
      output: [
        "編集可能なベクター画像ですか？",
        "いいえ。出力はラスター画像で、SVG、パス、独立した描画レイヤーではありません。ダウンロードするか、Berryonのキャンバスで編集を続けられます。",
      ],
      examples: [
        [
          "色面で描く街角",
          "ブラーノの赤と黄色の壁を明確な形に。花や影を整理し、写真の質感に頼らず街並みを表現します。",
        ],
        [
          "海辺の小さな主人公",
          "海を大きな青い色面に整理し、草地に立つパフィンの橙色のくちばしと暗い輪郭を引き立てます。",
        ],
        [
          "毛並みをキャラクターに",
          "レッサーパンダの顔の模様と丸い耳を、細かな毛ではなく明確な形で表現。",
        ],
        ["森の小さな世界", "苔と樹皮を前後のシンプルな形に整理し、淡いキノコに視線を集めます。"],
        [
          "図形に落とすリスボンの路面電車",
          "黄色い電車、窓枠、背後の街並みは明快なエディトリアルの形として残り、暖かい影は一色だけになります。",
        ],
        [
          "整理された花屋の店先",
          "リースと植物はいくつかの塊にまとまり、店の枠と日よけが街の景観を保ちます。",
        ],
        [
          "一艘のヨットと静かな海",
          "船体、マスト、索は正確なまま、海は帯状の形になり、空は空白で残ります。",
        ],
        ["温室の通路", "骨組みと通路が遠近を支え、一枚ずつの葉は平らな植物の塊になります。"],
      ],
    },
    "photo-to-oil-painting": {
      title: "写真を油絵に変換",
      description:
        "筆のタッチ、豊かな顔料、キャンバスの質感を持つデジタル油絵に変換。人物、ペット、静物に対応します。現物の絵画は発送しません。",
      difference: [
        "手描きの油絵を注文できますか？",
        "いいえ。油絵のようなデジタル画像を生成します。手描きの現物、印刷、配送サービスではありません。",
      ],
      output: [
        "印刷できますか？",
        "ダウンロードしてご自身で印刷を手配できます。印刷サイズに合わせて画素数、顔、筆の細部を確認してください。生成だけで印刷品質が保証されるわけではありません。",
      ],
      examples: [
        [
          "大きな筆使いで描く夕景",
          "帆船のシルエットを中心に、横方向の筆の跡で輝く海と薄紫の空を描き分けます。",
        ],
        ["暖色と寒色の肖像", "赤と青の光を顔の色面に置き換え、赤い髪飾りを厚い筆使いで表現。"],
        [
          "イチジクとリネンと斜光",
          "果実、淡い陶器、折り重なる布で、油彩の質感と輪郭、光の違いを確認できます。",
        ],
        [
          "ガラスの瓶に一輪のひまわり",
          "重い花の頭と窓の光はそのまま、厚いインパストの筆致で描き直します。",
        ],
        [
          "港に停まる漁船",
          "船体、索具、防波堤は残し、空と水面は勢いのある途切れた筆跡になります。",
        ],
        ["尾根の下の湖", "尾根、草地、水面の形を保ち、目に見える筆致と暖かな土色で描きます。"],
        ["布の上の三つの洋梨", "果実、布のひだ、影を厚い絵具の筆致で作り、静物として読めます。"],
        [
          "時計のあるカフェの正面",
          "石、日よけ、時計の文字盤が街並みを支え、正面全体が暖かな油絵になります。",
        ],
      ],
    },
  },
  ko: {
    "photo-to-crayon": {
      title: "사진을 크레용 그림으로 변환",
      description:
        "거친 입자의 선, 부드러운 파스텔 색, 넉넉한 여백으로 사진을 가벼운 크레용 그림으로 바꿔보세요. 프롬프트 없이 사진 한 장을 업로드하면 됩니다.",
      difference: [
        "크레용 필터는 사진을 어떻게 바꾸나요?",
        "끊어지고 느슨한 크레용 선으로 피사체를 다시 그리고 배경은 흰색에 가까운 종이 위에 단순화합니다. 세부를 모두 따라 그리거나 질감만 덧씌우지 않고 알아볼 수 있는 특징을 남겨요.",
      ],
      output: [
        "원본과 그림을 한 장의 포스터로 만들 수 있나요?",
        "도구는 독립된 크레용 그림 한 장을 생성합니다. 다운로드하거나 Berryon 캔버스에서 원본과 나란히 배치하고 직접 글을 더할 수 있어요.",
      ],
      examples: [
        [
          "몇 개의 선으로 기억하는 자전거",
          "노란 프레임, 파란 바퀴 테두리, 꽃바구니는 남기고 바퀴살과 나무 문은 거친 선으로 줄여요.",
        ],
        [
          "익숙한 표정과 빨간 반다나",
          "늘어진 귀와 얼굴 무늬, 빨간 스카프로 강아지의 특징을 살리고 털과 천의 패턴은 느슨한 입자로 표현해요.",
        ],
        [
          "부산의 비 오는 오후",
          "노란 우산과 여행자의 실루엣을 작은 그림의 중심으로 삼고 난간과 빗방울은 몇 개의 느슨한 선으로 정리해요.",
        ],
        [
          "다섯 색 해변 오두막",
          "오두막마다 평평한 크레용 색과 거친 지붕선만 남기고, 모래는 옅은 선 몇 개로 끝냅니다.",
        ],
        ["테이블 위 제라늄", "테라코타 화분은 또렷하게 남고 꽃잎과 잎은 끊긴 크레용 선이 됩니다."],
        [
          "카운터 위 포도",
          "송이 윤곽과 상자 가장자리를 지키고, 알맹이는 그리지 않고 질감으로 암시합니다.",
        ],
        [
          "두리안 상자와 노란 벽",
          "쌓인 상자와 따뜻한 벽이 화면을 잡고, 가시 열매는 거친 형태로 단순해집니다.",
        ],
        [
          "눈 내리는 건널목",
          "걷는 사람과 신호등이 중심이 되고, 내리는 눈은 종이 여백으로 남습니다.",
        ],
      ],
    },
    "photo-to-illustration": {
      title: "사진을 일러스트로 변환",
      description:
        "피사체의 특징을 살리면서 단순한 색면과 손그림 선, 정돈된 배경으로 사진을 일러스트로 바꿔보세요. 프롬프트 없이 사진을 업로드하면 시작할 수 있어요.",
      difference: [
        "카툰 변환과 무엇이 다른가요?",
        "단순한 형태와 조화로운 색, 필요한 곳의 손그림 선으로 표현하는 깔끔한 2D 일러스트입니다. 애니메이션 얼굴이나 과장된 비율, 두꺼운 물감 질감을 목표로 하지 않아요. 피사체는 알아볼 수 있게 표현하지만 세부 요소는 달라질 수 있어요.",
      ],
      output: [
        "편집 가능한 벡터 이미지인가요?",
        "아니요. 결과는 SVG나 경로, 개별 페인트 레이어가 아닌 래스터 이미지입니다. 다운로드하거나 Berryon 캔버스에서 계속 편집할 수 있어요.",
      ],
      examples: [
        [
          "색면으로 그린 거리",
          "부라노의 빨강과 노랑 벽을 명확한 형태로 정리하고 꽃과 그림자를 단순화해 사진 질감 없이 거리를 표현해요.",
        ],
        [
          "해안의 작은 주인공",
          "바다를 넓은 파란 색면으로 정리해 풀밭 위 퍼핀의 주황색 부리와 짙은 실루엣을 돋보이게 해요.",
        ],
        [
          "털에서 캐릭터로",
          "레서판다의 얼굴 무늬와 둥근 귀를 사진 속 털 한 올 대신 분명한 형태로 표현해요.",
        ],
        [
          "숲속의 작은 세계",
          "이끼와 나무껍질을 단순한 앞뒤 형태로 정리해 표면 디테일보다 밝은 버섯에 시선이 모이게 해요.",
        ],
        [
          "도형으로 정리한 리스본 트램",
          "노란 트램과 창틀, 뒤쪽 거리는 또렷한 편집 일러스트 형태로 남고 따뜻한 그림자는 한 톤만 남습니다.",
        ],
        [
          "단순해진 꽃가게 앞",
          "화환과 식물은 몇 개의 덩어리로 묶이고, 가게 틀과 차양이 거리 풍경을 유지합니다.",
        ],
        [
          "요트 한 척과 잔잔한 바다",
          "선체와 돛대, 로프는 정확하게 남고 바다는 띠 모양으로, 하늘은 비워 둡니다.",
        ],
        ["온실 통로", "구조와 통로가 원근을 잡고, 낱개 잎은 몇 개의 평면 식물 덩어리가 됩니다."],
      ],
    },
    "photo-to-oil-painting": {
      title: "사진을 유화로 변환",
      description:
        "사진을 붓 자국, 풍부한 물감, 캔버스 질감의 디지털 유화로 바꿔보세요. 인물, 반려동물, 정물에 사용할 수 있으며 실물 그림은 배송하지 않습니다.",
      difference: [
        "직접 그린 실물 유화를 주문하는 건가요?",
        "아니요. 유화처럼 보이는 디지털 이미지를 생성합니다. 수작업 그림, 실물 캔버스, 인쇄나 배송 서비스가 아닙니다.",
      ],
      output: [
        "결과를 인쇄할 수 있나요?",
        "다운로드 후 직접 인쇄를 맡길 수 있어요. 원하는 인쇄 크기에 맞춰 픽셀 수, 얼굴과 붓 디테일을 확인하세요. 생성만으로 인쇄 품질이 보장되지는 않습니다.",
      ],
      examples: [
        [
          "넓은 붓질로 그린 노을",
          "돛배의 실루엣을 중심으로 가로 붓질이 빛나는 수면과 연보라 하늘을 구분해요.",
        ],
        [
          "차갑고 따뜻한 빛의 초상",
          "빨강과 파랑 조명을 얼굴의 색면으로 바꾸고 붉은 머리 장식은 두꺼운 붓질로 표현해요.",
        ],
        [
          "무화과, 리넨과 옆빛",
          "과육과 밝은 도자기, 접힌 리넨을 통해 유화의 재질과 가장자리, 하이라이트를 살펴보세요.",
        ],
        [
          "유리병에 담긴 해바라기 한 송이",
          "무거운 꽃송이와 창빛은 그대로 두고 두터운 임파스토 붓질로 다시 그립니다.",
        ],
        [
          "항구에 정박한 어선",
          "선체와 삭구, 방파제는 남고 하늘과 물은 힘 있는 끊긴 붓자국이 됩니다.",
        ],
        [
          "능선 아래의 호수",
          "능선과 초지, 수면의 형태를 지키고 눈에 보이는 붓질과 따뜻한 흙색으로 칠합니다.",
        ],
        ["천 위의 배 세 개", "과일과 천 주름, 그림자를 두터운 물감 붓질로 쌓아 정물로 읽힙니다."],
        [
          "시계가 있는 카페 정면",
          "석재와 차양, 시계판이 거리를 잡고 정면 전체가 따뜻한 유화가 됩니다.",
        ],
      ],
    },
  },
};

const shared = {
  en: {
    before: "Original photo",
    after: "AI style study",
    examples: "See the transformation",
    eyebrow: "PHOTO → ARTWORK",
    note: "These AI-generated style studies use the source photos shown here. They illustrate the intended treatment, not guaranteed Berryon outputs; your result will vary.",
    upload: [
      "Upload one photo",
      "Use a JPG, PNG, or WebP you own or have permission to edit. A clear subject and readable lighting work best.",
    ],
    generate: [
      "Generate the artwork",
      "Sign in, review the credit estimate, and generate. The style is applied automatically; there is no preset menu or prompt to write.",
    ],
    review: [
      "Review and continue",
      "Check identity, composition, and small details. Download the result or continue editing in the canvas.",
    ],
    cost: [
      "Is this photo converter free?",
      "Local file preview is free. AI generation requires sign-in and Berryon credits; the estimated cost is shown before you generate.",
    ],
    identity: [
      "Will every detail stay unchanged?",
      "No. AI redraws the image, so faces, lettering, textures, and small objects can change. Inspect the result before using it.",
    ],
    files: [
      "Which photos should I upload?",
      "Use one clear JPG, PNG, or WebP that you own or have permission to edit. Portraits, pets, landscapes, and still lifes are useful starting points.",
    ],
  },
  "zh-CN": {
    before: "原始照片",
    after: "AI 风格示意",
    examples: "先看照片如何变化",
    eyebrow: "照片 → 艺术表达",
    note: "这些 AI 风格示意由展示的原图生成，用于说明预期画风，不是 Berryon 输出效果的保证；你的生成结果会有所不同。",
    upload: [
      "上传一张照片",
      "使用你拥有或获准编辑的 JPG、PNG 或 WebP，主体与光线清晰的照片更合适。",
    ],
    generate: [
      "生成画作",
      "登录并查看预计积分后生成。系统自动应用画风，无需选择预设或填写提示词。",
    ],
    review: ["检查并继续编辑", "检查身份特征、构图与细节，再下载结果或进入画布继续编辑。"],
    cost: [
      "照片转换是免费的吗？",
      "本地选图预览免费。AI 生成需要登录并消耗 Berryon 积分，开始前会显示预计费用。",
    ],
    identity: [
      "所有细节都会保持不变吗？",
      "不会。AI 会重绘图片，面部、文字、纹理和小物件可能改变。使用前请检查结果。",
    ],
    files: [
      "适合上传什么照片？",
      "上传一张清晰且拥有编辑权限的 JPG、PNG 或 WebP。人像、宠物、风景和静物都可以尝试。",
    ],
  },
  ja: {
    before: "元の写真",
    after: "AI表現サンプル",
    examples: "写真の変化を確認",
    eyebrow: "写真 → アート表現",
    note: "表示した元写真から生成したAI表現サンプルです。画風の方向を示すもので、Berryonでの出力を保証するものではありません。",
    upload: [
      "写真を1枚アップロード",
      "所有または編集許可のあるJPG、PNG、WebPを使用します。被写体と光が明瞭な写真がおすすめです。",
    ],
    generate: [
      "作品を生成",
      "ログインし、必要なクレジットを確認して生成します。画風は自動適用され、プリセットやプロンプトの入力は不要です。",
    ],
    review: [
      "確認して編集を続ける",
      "人物の特徴、構図、細部を確認し、ダウンロードするかキャンバスで編集を続けます。",
    ],
    cost: [
      "変換は無料ですか？",
      "ローカルでの写真プレビューは無料です。AI生成にはログインとBerryonクレジットが必要で、生成前に見積もりが表示されます。",
    ],
    identity: [
      "すべての細部が保持されますか？",
      "いいえ。AIが描き直すため、顔、文字、質感、小さな物体は変わる場合があります。使用前に確認してください。",
    ],
    files: [
      "どんな写真を使えますか？",
      "編集権限のある鮮明なJPG、PNG、WebPを1枚使用します。人物、ペット、風景、静物を試せます。",
    ],
  },
  ko: {
    before: "원본 사진",
    after: "AI 스타일 예시",
    examples: "사진의 변화를 확인하세요",
    eyebrow: "사진 → 아트워크",
    note: "표시된 원본 사진으로 만든 AI 스타일 예시입니다. 의도한 화풍을 보여주며 Berryon의 실제 출력 결과를 보장하지 않습니다.",
    upload: [
      "사진 한 장 업로드",
      "소유했거나 편집 권한이 있는 JPG, PNG, WebP를 사용하세요. 피사체와 빛이 선명한 사진이 좋아요.",
    ],
    generate: [
      "작품 생성",
      "로그인하고 예상 크레딧을 확인한 후 생성하세요. 화풍이 자동 적용되므로 프리셋이나 프롬프트 입력이 필요 없어요.",
    ],
    review: [
      "확인 후 계속 편집",
      "인물의 특징, 구도와 세부 요소를 확인하고 다운로드하거나 캔버스에서 편집을 계속하세요.",
    ],
    cost: [
      "사진 변환은 무료인가요?",
      "로컬 사진 미리보기는 무료입니다. AI 생성은 로그인과 Berryon 크레딧이 필요하며 생성 전에 예상 비용이 표시됩니다.",
    ],
    identity: [
      "모든 디테일이 그대로 유지되나요?",
      "아니요. AI가 다시 그리므로 얼굴, 글자, 질감과 작은 사물이 바뀔 수 있어요. 사용 전에 결과를 확인하세요.",
    ],
    files: [
      "어떤 사진을 업로드하면 되나요?",
      "편집 권한이 있는 선명한 JPG, PNG, WebP 한 장을 사용하세요. 인물, 반려동물, 풍경과 정물로 시작할 수 있어요.",
    ],
  },
} satisfies Record<
  MarketingLocale,
  {
    before: string;
    after: string;
    examples: string;
    eyebrow: string;
    note: string;
    upload: [string, string];
    generate: [string, string];
    review: [string, string];
    cost: [string, string];
    identity: [string, string];
    files: [string, string];
  }
>;

const sources = {
  "photo-to-crayon": [
    "/photo-to-crayon/bicycle-original.webp",
    "/photo-to-crayon/dog-original.webp",
    "/photo-to-crayon/umbrella-original.webp",
    "/photo-to-crayon/beach-huts-original.webp",
    "/photo-to-crayon/geranium-original.webp",
    "/photo-to-crayon/grapes-original.webp",
    "/photo-to-crayon/durian-original.webp",
    "/photo-to-crayon/snow-walk-original.webp",
  ],
  "photo-to-illustration": [
    "/photo-to-illustration/burano-original.webp",
    "/photo-to-illustration/puffin-original.webp",
    "/photo-to-illustration/red-panda-original.webp",
    "/photo-to-illustration/mushroom-original.webp",
    "/photo-to-illustration/lisbon-original.webp",
    "/photo-to-illustration/storefront-original.webp",
    "/photo-to-illustration/sailboat-original.webp",
    "/photo-to-illustration/greenhouse-original.webp",
  ],
  "photo-to-oil-painting": [
    "/photo-to-oil-painting/sailboat-original.webp",
    "/photo-to-oil-painting/portrait-original.webp",
    "/photo-to-oil-painting/figs-original.webp",
    "/photo-to-oil-painting/sunflowers-original.webp",
    "/photo-to-oil-painting/harbor-original.webp",
    "/photo-to-oil-painting/mountain-lake-original.webp",
    "/photo-to-oil-painting/pears-original.webp",
    "/photo-to-oil-painting/cafe-clock-original.webp",
  ],
};
const exampleRatios = {
  "photo-to-crayon": [
    "1200 / 1041",
    "2 / 3",
    "758 / 1200",
    "1000 / 656",
    "750 / 1000",
    "1000 / 656",
    "656 / 1000",
    "1000 / 656",
  ],
  "photo-to-illustration": [
    "3 / 2",
    "3 / 2",
    "9 / 16",
    "4 / 5",
    "797 / 1000",
    "656 / 1000",
    "1000 / 656",
    "797 / 1000",
  ],
  "photo-to-oil-painting": [
    "3 / 2",
    "150 / 173",
    "2 / 3",
    "1000 / 656",
    "1000 / 750",
    "1000 / 750",
    "656 / 1000",
    "1000 / 766",
  ],
};

export function getPhotoArtPage(
  slug: string,
  locale: MarketingLocale,
): MarketingToolPage | undefined {
  if (!photoArtSlugs.includes(slug as PhotoArtSlug)) return undefined;
  const key = slug as PhotoArtSlug;
  const text = copy[locale][key];
  const common = shared[locale];
  return {
    slug,
    route: `/${slug}`,
    title: text.title,
    description: text.description,
    primaryKeyword: text.title,
    heroMode: "reference-redraw",
    requiresReferenceImage: true,
    promptPresetIds: [slug],
    relatedTools: [
      ...photoArtSlugs.filter((other) => other !== slug),
      "photo-to-cartoon",
      "ai-age-filter",
    ],
    faqs: [text.difference, text.output, common.cost, common.identity, common.files].map(
      ([question, answer]) => ({ question, answer }),
    ),
    seo: {
      title: `${text.title} | Berryon`,
      description: text.description,
      canonicalPath: `/${slug}`,
    },
  };
}

export function getPhotoArtExamples(
  slug: string,
  locale: MarketingLocale,
): ToolPageExampleSection | undefined {
  const page = getPhotoArtPage(slug, locale);
  if (!page) return undefined;
  const key = slug as PhotoArtSlug;
  const common = shared[locale];
  return {
    title: common.examples,
    body: common.note,
    eyebrow: common.eyebrow,
    beforeLabel: common.before,
    afterLabel: common.after,
    examples: copy[locale][key].examples.map(([title, note], index) => ({
      title,
      note,
      beforeSrc: sources[key][index],
      afterSrc: `/${slug}/example-${index + 1}.webp`,
      aspectRatio: exampleRatios[key][index],
      beforeAlt: `${common.before}: ${title}`,
      afterAlt: `${common.after}: ${title}`,
    })),
  };
}

export function getPhotoArtSections(
  slug: string,
  locale: MarketingLocale,
): ToolPageStandardSections | undefined {
  const page = getPhotoArtPage(slug, locale);
  if (!page) return undefined;
  const common = shared[locale];
  const items = (pairs: [string, string][]) => pairs.map(([title, body]) => ({ title, body }));
  return {
    useCases: [],
    steps: items([common.upload, common.generate, common.review]),
    limits: [],
  };
}
