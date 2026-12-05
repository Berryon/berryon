import type { MarketingLocale } from "../../lib/i18n";

const en = {
  nav: ["Sketch to photo", "Image editing", "Styles", "Text & layout"],
  heroCaption: "One idea. More than one way to see it.",
  intro: "See what changes. See what stays.",
  sketchTitle: "A few lines can direct an entire image.",
  sketchBody:
    "Start with a silhouette, then describe the finish. Here, a simple lamp sketch becomes a product photograph with tactile metal, warm light and a natural shadow. Drag to compare the composition.",
  editTitle: "Change one detail. Then take the next step.",
  editBody:
    "Follow the same lamp through two edits. First change the shade to frosted glass; then add a red apple. Each edit uses the previous result as its input. Compare the shade, stem and base across the sequence.",
  editSteps: [
    "01 · Original photograph",
    "02 · Change the shade to glass",
    "03 · Add an apple in front",
  ],
  editAlts: [
    "Terracotta dome lamp on a pale studio background",
    "The same lamp with a glowing frosted-glass shade",
    "Frosted-glass lamp with a red apple in front of its base",
  ],
  editTry: "Try the editing inputs below",
  styleTitle: "The same brief, four visual languages.",
  styleBody:
    "A scarlet ibis, a blue tidal pool and a crescent moon. Keep the subject in the brief and change the medium: photography, cut paper, clay or risograph. These are separate text-to-image generations, not filters applied to one photo.",
  typeTitle: "Give the words a place in the picture.",
  typeBody:
    "A fictional flower-market poster puts six requested lines into a clear hierarchy. The brief specifies the copy, palette, flower placement and spacing together. Inspect the actual lettering before adapting it for your own event.",
  typeBrief:
    "The brief: cobalt blue, scarlet flowers, off-white type. Keep flowers away from the words. Make the event name largest, then the date, time and venue.",
  prompt: "View the generation prompt",
  usePrompt: "Use this prompt",
  evidence:
    "Original Berryon examples generated with GPT Image 2.5 via APIMart, at 1024 × 1024 and medium quality. Images are compressed for the web; the depicted content has not been retouched. These examples illustrate individual results, not a guarantee of exact geometry or identical output.",
  names: [
    "Blue-hour photography",
    "Layered cut paper",
    "Handmade clay",
    "Two-ink risograph",
    "Typography & composition",
    "A second, targeted edit",
  ],
  notes: [
    "Fine feathers, reflected light and ripples in a photographic scene.",
    "Paper edges and layer shadows turn a silhouette into a handmade illustration.",
    "Finger impressions, sculpted shapes and miniature-set lighting.",
    "Spot colors, halftones and offset ink on textured paper.",
    "A flower-market poster with specified wording and a structured layout.",
    "Add a red apple while keeping the glass shade from the previous edit.",
  ],
  alts: [
    "Scarlet ibis reflected in cobalt water beneath a crescent moon",
    "Coral ibis made from layered paper over turquoise and blue water",
    "Vermilion clay ibis in an indigo pool on a lilac miniature set",
    "Red and blue risograph ibis print on warm ivory paper",
    "AFTER HOURS FLOWER MARKET poster with scarlet anthuriums, date, time and venue",
    "Red apple added in front of a terracotta lamp with a frosted-glass shade",
  ],
};

export const gpt25ShowcaseCopy = {
  en,
  "zh-CN": {
    nav: ["草图转实拍", "图片编辑", "多种风格", "文字与排版"],
    heroCaption: "同一个想法，可以有不同的视觉表达。",
    intro: "看见改变，也看见保留。",
    sketchTitle: "几笔线条，就能指导一张完整的图。",
    sketchBody:
      "先画轮廓，再描述最终效果。简单的台灯草图变成产品实拍，带出金属质感、温暖灯光和自然阴影。拖动滑块，观察构图的对应关系。",
    editTitle: "改一个细节，再接着往下做。",
    editBody:
      "看同一盏台灯经历两轮编辑：先把灯罩换成磨砂玻璃，再在前方添加红苹果。每一步都以上一步的结果为输入，可以对照灯罩、灯杆和底座的变化。",
    editSteps: ["01 · 原始产品图", "02 · 灯罩换成磨砂玻璃", "03 · 在前方添加苹果"],
    editAlts: [
      "浅色摄影棚背景中的陶土色穹顶台灯",
      "同一盏台灯，灯罩改为发光的磨砂玻璃",
      "磨砂玻璃台灯的底座前方添加了一颗红苹果",
    ],
    editTry: "使用下方输入图尝试编辑",
    styleTitle: "同一段构思，四种视觉语言。",
    styleBody:
      "朱鹮、蓝色水湾、一弯新月。保留文字中的主体，分别用摄影、剪纸、黏土和孔版印刷来表现。这是四次独立的文生图，不是在一张照片上叠加滤镜。",
    typeTitle: "让文字在画面里有自己的位置。",
    typeBody:
      "一张虚构的夜间花市海报，把六行指定文字安排出清晰层级。提示词同时描述文案、配色、花卉位置和留白。可以直接查看成图中的字形，再改成你自己的活动信息。",
    typeBrief:
      "构思：钴蓝背景、朱红花卉、米白文字。花卉避开文字，活动名称最大，其次是日期、时间与地点。",
    prompt: "查看生成提示词",
    usePrompt: "使用这个提示词",
    evidence:
      "Berryon 原创示例，通过 APIMart 使用 GPT Image 2.5 实际生成，尺寸为 1024 × 1024，中等质量。图片仅为网页展示压缩，画面内容未经后期修饰。示例展示单次结果，不代表精确几何约束或相同提示词必然得到相同图片。",
    names: [
      "蓝调时刻摄影",
      "层叠剪纸",
      "手作黏土",
      "双色孔版印刷",
      "文字与构图",
      "继续进行局部编辑",
    ],
    notes: [
      "细腻羽毛、水面倒影和涟漪组成摄影画面。",
      "纸张边缘与层叠阴影，把轮廓变成手作插画。",
      "指痕、雕塑造型和微缩场景灯光带来黏土质感。",
      "用专色、网点和套印偏移表现纸上的油墨。",
      "以指定文字和层级排版制作花市海报。",
      "保留上一轮的玻璃灯罩，在前方添加红苹果。",
    ],
    alts: [
      "新月下，朱鹮在钴蓝水面中留下倒影",
      "珊瑚红纸雕朱鹮站在蓝绿相间的层叠水面上",
      "淡紫色微缩场景中，朱红黏土朱鹮站在靛蓝水湾里",
      "米白纸上以红蓝双色孔版印刷呈现的朱鹮",
      "AFTER HOURS FLOWER MARKET 花市海报，包含红掌花、日期、时间和地点",
      "陶土色磨砂玻璃台灯底座前方新增一颗红苹果",
    ],
  },
  ja: {
    nav: ["スケッチから写真へ", "画像編集", "スタイル", "文字とレイアウト"],
    heroCaption: "ひとつのアイデアに、いくつもの表現を。",
    intro: "変わるところ、残るところ。",
    sketchTitle: "数本の線が、一枚の画像を導く。",
    sketchBody:
      "輪郭を描き、仕上がりを言葉で指定。ランプの下絵が、金属の質感、温かな光、自然な影を持つ商品写真になります。スライダーで構図を比較してください。",
    editTitle: "細部を変えて、次の編集へ。",
    editBody:
      "同じランプを2回編集。まずシェードをすりガラスに変え、次に手前へ赤いリンゴを追加します。各編集は直前の結果を入力に使用。シェード、支柱、台座を見比べられます。",
    editSteps: ["01 · 元の商品写真", "02 · シェードをすりガラスに", "03 · 手前にリンゴを追加"],
    editAlts: [
      "淡い背景のテラコッタ色ドームランプ",
      "同じランプのシェードを光るすりガラスに変更",
      "すりガラスのランプの台座前に赤いリンゴを追加",
    ],
    editTry: "下の入力画像で編集を試す",
    styleTitle: "同じテーマを、4つの表現で。",
    styleBody:
      "ショウジョウトキ、青い潮だまり、三日月。テーマはそのままに、写真、切り紙、粘土、リソグラフへ。1枚の写真へのフィルターではなく、それぞれ文章から生成した画像です。",
    typeTitle: "画像の中に、文字の居場所を。",
    typeBody:
      "架空の夜間フラワーマーケットのポスターに、指定した6行を明確な階層で配置。文言、配色、花の位置、余白をまとめて指示しています。実際の文字を確認して、自分のイベント向けに調整できます。",
    typeBrief:
      "指定内容：コバルトブルー、朱色の花、オフホワイトの文字。花は文字と重ねず、イベント名を最大に。続いて日付、時間、会場を配置。",
    prompt: "生成プロンプトを見る",
    usePrompt: "このプロンプトを使う",
    evidence:
      "Berryon のオリジナル実例。APIMart 経由の GPT Image 2.5、1024 × 1024、中品質で生成。Web 用に圧縮していますが、画像内容のレタッチはしていません。個別の生成結果であり、厳密な形状や同一出力を保証するものではありません。",
    names: [
      "ブルーアワーの写真",
      "重ねた切り紙",
      "手作りの粘土",
      "2色リソグラフ",
      "文字と構図",
      "次の部分編集",
    ],
    notes: [
      "羽毛の細部、反射光、水面の波紋を写真で表現。",
      "紙の縁と重なりの影が生む手作りイラスト。",
      "指跡、立体造形、ミニチュアの照明。",
      "特色、網点、版ずれを質感のある紙に。",
      "指定の文言と階層を持つ花市のポスター。",
      "前の編集のガラスシェードを保ち、赤いリンゴを追加。",
    ],
    alts: [
      "三日月の下、コバルトの水に映るショウジョウトキ",
      "青緑の水面とサンゴ色の鳥を重ねた切り紙",
      "薄紫のミニチュアセットの藍色の池に立つ朱色の粘土の鳥",
      "アイボリーの紙に赤と青で刷った鳥のリソグラフ",
      "赤いアンスリウムと日時、会場を配した AFTER HOURS FLOWER MARKET ポスター",
      "すりガラスのランプの台座前に追加した赤いリンゴ",
    ],
  },
  ko: {
    nav: ["스케치에서 사진으로", "이미지 편집", "스타일", "글자와 레이아웃"],
    heroCaption: "하나의 아이디어, 다양한 시각적 표현.",
    intro: "바뀌는 부분과 유지되는 부분을 확인하세요.",
    sketchTitle: "몇 개의 선으로 완성 이미지의 방향을 정하세요.",
    sketchBody:
      "윤곽을 그리고 마감 효과를 설명하세요. 간단한 램프 스케치가 금속 질감, 따뜻한 빛, 자연스러운 그림자를 갖춘 제품 사진이 됩니다. 슬라이더로 구도를 비교해 보세요.",
    editTitle: "한 부분을 바꾸고, 다음 편집으로.",
    editBody:
      "같은 램프를 두 번 편집합니다. 먼저 갓을 반투명 유리로 바꾸고, 그다음 앞에 빨간 사과를 추가합니다. 매번 직전 결과를 입력으로 사용합니다. 갓, 기둥, 받침대를 비교해 보세요.",
    editSteps: ["01 · 원본 제품 사진", "02 · 갓을 반투명 유리로", "03 · 앞에 사과 추가"],
    editAlts: [
      "밝은 스튜디오 배경의 테라코타 돔 램프",
      "같은 램프의 갓을 빛나는 반투명 유리로 변경",
      "반투명 유리 램프 받침대 앞에 빨간 사과 추가",
    ],
    editTry: "아래 입력 이미지로 편집하기",
    styleTitle: "같은 구상, 네 가지 시각 언어.",
    styleBody:
      "붉은 따오기, 푸른 물웅덩이, 초승달. 설명 속 주제를 유지하며 사진, 종이 공예, 클레이, 리소그래프로 표현했습니다. 한 사진에 필터를 적용한 것이 아니라 각각 글에서 생성한 이미지입니다.",
    typeTitle: "그림 속에 글자의 자리를 만드세요.",
    typeBody:
      "가상의 야간 꽃시장 포스터에 지정한 여섯 줄을 명확한 위계로 배치했습니다. 문구, 색상, 꽃의 위치, 여백을 함께 지정합니다. 실제 글자를 확인하고 자신의 행사에 맞게 수정하세요.",
    typeBrief:
      "구상: 코발트 블루, 주홍색 꽃, 미색 글자. 꽃은 글자를 가리지 않게 배치하고 행사명을 가장 크게, 다음으로 날짜, 시간, 장소를 배치합니다.",
    prompt: "생성 프롬프트 보기",
    usePrompt: "이 프롬프트 사용",
    evidence:
      "Berryon이 APIMart를 통해 GPT Image 2.5로 직접 생성한 예시입니다. 1024 × 1024, 중간 품질이며 웹용 압축 외에 이미지 내용은 보정하지 않았습니다. 개별 결과 예시로, 정확한 형태나 동일한 출력을 보장하지 않습니다.",
    names: [
      "블루아워 사진",
      "겹겹이 쌓은 종이",
      "수제 클레이",
      "2색 리소그래프",
      "글자와 구도",
      "이어서 부분 편집",
    ],
    notes: [
      "섬세한 깃털, 반사광, 물결을 사진으로 표현합니다.",
      "종이 가장자리와 층의 그림자로 만든 수제 일러스트.",
      "손자국, 조형물, 미니어처 세트 조명.",
      "별색, 망점, 인쇄 어긋남과 종이 질감.",
      "지정 문구와 구조적인 레이아웃의 꽃시장 포스터.",
      "이전 편집의 유리 갓을 유지하고 빨간 사과를 추가합니다.",
    ],
    alts: [
      "초승달 아래 코발트 물에 비친 붉은 따오기",
      "청록과 파랑 종이 물결 위 산호색 종이 따오기",
      "연보라 미니어처 세트의 남색 웅덩이에 선 주홍 클레이 따오기",
      "미색 종이에 빨강과 파랑으로 인쇄한 따오기 리소그래프",
      "붉은 안스리움과 날짜, 시간, 장소가 있는 AFTER HOURS FLOWER MARKET 포스터",
      "반투명 유리 갓의 테라코타 램프 받침대 앞에 추가된 빨간 사과",
    ],
  },
} satisfies Record<MarketingLocale, typeof en>;
