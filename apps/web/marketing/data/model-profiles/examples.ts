import type { MarketingLocale } from "../../lib/i18n";
import { flux2ExampleObservations, flux2LeadExamples } from "./flux-2-examples";
import { flux3ExampleObservations, flux3LeadExamples } from "./flux-3-examples";
import { happyHorseExampleObservations, happyHorseLeadExamples } from "./happy-horse-examples";
import {
  kling30ExampleObservations,
  kling30KiteExamples,
  kling30LeadExamples,
} from "./kling-3-0-examples";
import { midjourneyExampleObservations, midjourneyLeadExamples } from "./midjourney-examples";
import { veo31ExampleObservations, veo31LeadExamples } from "./veo-3-1-examples";

export type ModelProfileExample = {
  id: string;
  slug: string;
  modelId: string;
  kind: "image" | "video";
  src: string;
  beforeSrc?: string;
  poster?: string;
  duration?: number;
  resolution?: string;
  imageSize?: "1K" | "2K" | "4K";
  hasAudio?: boolean;
  title: Record<MarketingLocale, string>;
  observation: Record<MarketingLocale, string>;
  prompt: string;
  aspectRatio: string;
};

const modelProfileObservations: Record<string, Record<MarketingLocale, string>> = {
  "nano-banana-2-1-typography": {
    en: "FIELD NOTES, OPEN STUDIO and SATURDAY 10 OCTOBER are readable in three separate positions around a pink flower and cobalt leaf on ivory. Check each word and spacing when changing the copy.",
    "zh-CN":
      "FIELD NOTES、OPEN STUDIO 与 SATURDAY 10 OCTOBER 分别位于画面上、中、下方，象牙色背景上是粉花与钴蓝叶。更换文案后仍需逐字检查文字与间距。",
    ja: "象牙色の背景にピンクの花とコバルト色の葉があり、FIELD NOTES、OPEN STUDIO、SATURDAY 10 OCTOBER が別々の位置で読める。文言を変えたら文字と間隔を確認する。",
    ko: "아이보리 배경의 분홍 꽃과 코발트색 잎 주변 서로 다른 위치에 FIELD NOTES, OPEN STUDIO, SATURDAY 10 OCTOBER가 읽힌다. 문구를 바꾸면 글자와 간격을 확인해야 한다.",
  },
  "nano-banana-2-1-product-edit": {
    en: "The teal bottle body changes to burnt orange while the ORBIT label geometry, silhouette, brushed steel cap, camera view, plinth and backdrop remain recognizable. The lettering tone shifts slightly; this is not pixel-identical preservation.",
    "zh-CN":
      "瓶身从青绿改为焦橙色，ORBIT 标签形状、瓶身轮廓、拉丝钢盖、机位、台座和背景仍可辨认。文字色调略有变化，并非逐像素保留。",
    ja: "青緑のボトル本体がバーントオレンジに変わり、ORBITラベルの形、輪郭、磨いた鋼のキャップ、視点、台座、背景は確認できる。文字の色調は少し変わり、ピクセル単位の保持ではない。",
    ko: "청록색 병 몸체가 번트 오렌지로 바뀌며 ORBIT 라벨의 형태, 윤곽, 브러시드 스틸 뚜껑, 시점, 받침과 배경은 알아볼 수 있다. 글자 색조는 조금 달라지며 픽셀 단위 보존은 아니다.",
  },
  "ideogram-4-5-type-poster": {
    en: "TYPE IN BLOOM is readable above an orange flower with a blue stem; the title wraps across two lines. Check spelling and spacing when changing the copy.",
    "zh-CN": "TYPE IN BLOOM 清晰可读，下方是蓝茎橙花；标题分成两行。更换文案后仍需校对拼写与间距。",
    ja: "TYPE IN BLOOM が青い茎のオレンジの花の上に読み取れる；タイトルは2行に分かれる。文言を変えたら綴りと間隔を確認する。",
    ko: "파란 줄기의 주황색 꽃 위에 TYPE IN BLOOM이 읽히며 제목은 두 줄로 나뉜다. 문구를 바꾸면 철자와 간격을 확인해야 한다.",
  },
  "ideogram-4-5-color-edit": {
    en: "The blue cup becomes red while the BERRY label and subject position remain recognizable; the surface reflections also change.",
    "zh-CN": "杯色从蓝改红，BERRY 标签与主体位置仍可辨认；表面反光也有所变化。",
    ja: "青いカップが赤くなり、BERRY ラベルと被写体の位置は確認できる；表面の反射も変化している。",
    ko: "파란 컵이 빨간색으로 바뀌며 BERRY 라벨과 피사체 위치는 유지된다; 표면 반사도 달라진다.",
  },
  "flux-3-material-still-life": {
    en: "Amber glass, porous stone, blue ribbon and brushed metal form a product scene with open space on the left; check reflections and object intersections before use.",
    "zh-CN":
      "琥珀玻璃、孔隙石材、蓝色缎带与拉丝金属形成产品场景，左侧留白；使用前检查反射与物件交接处。",
    ja: "琥珀色のガラス、多孔質の石、青いリボン、磨いた金属が左側に余白のある商品シーンを作る；反射と物体の接点は要確認。",
    ko: "호박색 유리, 다공성 석재, 파란 리본, 브러시드 금속이 왼쪽에 여백을 둔 제품 장면을 만든다; 반사와 물체 접점을 확인해야 한다.",
  },
  "nano-banana-pro-trail-map": {
    en: "RIDGE LOOP 12KM sits over four numbered stages, a line path, watercolor terrain, and a small berryon.ai footer; verify the stage labels and footer spelling.",
    "zh-CN":
      "标题 RIDGE LOOP 12KM 下方是四个编号阶段、线路径、水彩地形，以及右下角的 berryon.ai 页脚；仍需复核阶段标签与页脚拼写。",
    ja: "タイトル RIDGE LOOP 12KM の下に4つの番号付き段階、線の経路、水彩の地形、小さな berryon.ai フッターが見える；段階ラベルとフッターの綴りは要確認。",
    ko: "제목 RIDGE LOOP 12KM 아래 번호가 있는 네 단계, 선 경로, 수채 지형, 작은 berryon.ai 푸터가 보인다; 단계 라벨과 푸터 철자는 확인해야 한다.",
  },
  "nano-banana-pro-bilingual-tin": {
    en: "A matte sage tin shows 静山白茶 above QUIET MOUNTAIN WHITE, with 50g near the base and one dried citrus wheel; verify both lines and that no extra words appear.",
    "zh-CN":
      "哑光鼠尾草绿茶罐正面是“静山白茶”与 QUIET MOUNTAIN WHITE，底部附近有 50g，旁边一片干柑橘；仍需复核两行文字且没有多余词。",
    ja: "マットなセージ色の缶に「静山白茶」と QUIET MOUNTAIN WHITE、下部付近に 50g、隣に干した柑橘が一枚見える；2行の文字と余分な語がないかは要確認。",
    ko: "무광 세이지색 틴에 静山白茶와 QUIET MOUNTAIN WHITE, 하단 근처에 50g, 옆에 말린 시트러스 한 조각이 보인다; 두 줄 문구와 여분 글자를 확인해야 한다.",
  },
  "nano-banana-pro-sneaker-board": {
    en: "MESH UPPER, FOAM MIDSOLE, RUBBER LUG, and PULL TAB point at a three-quarter trail sneaker with thin leader lines; verify the exact labels and that no extra words appear.",
    "zh-CN":
      "MESH UPPER、FOAM MIDSOLE、RUBBER LUG、PULL TAB 用细引线指向三分之四视角的越野球鞋；仍需复核标签原文且没有多余词。",
    ja: "MESH UPPER、FOAM MIDSOLE、RUBBER LUG、PULL TAB の4つの注釈が細い引き出し線で斜めのトレイルスニーカーを指す；ラベルの原文と余分な語は要確認。",
    ko: "MESH UPPER, FOAM MIDSOLE, RUBBER LUG, PULL TAB 네 개의 주석이 얇은 지시선으로 사선 트레일 스니커를 가리킨다; 라벨 원문과 추가 글자를 확인해야 한다.",
  },
  "nano-banana-pro-berryon-desk": {
    en: "The laptop address bar and centered wordmark both read berryon.ai, beside an espresso cup, a kraft notebook, and a mechanical pencil; verify the wordmark spelling.",
    "zh-CN":
      "笔记本地址栏和居中字标都是 berryon.ai，旁边有浓缩咖啡杯、牛皮纸笔记本和自动铅笔；仍需复核字标拼写。",
    ja: "ノートPCのアドレスバーと中央のワードマークがどちらも berryon.ai で、エスプレッソカップ、クラフトのノート、シャープペンシルが並ぶ；綴りは要確認。",
    ko: "노트북 주소창과 중앙 워드마크가 모두 berryon.ai이고, 옆에 에스프레소 컵, 크라프트 노트, 샤프가 있다; 철자는 확인해야 한다.",
  },
  "nano-banana-pro-coffee": {
    en: "Three labeled coffee stages are visibly separated with arrows and small isometric objects; verify exact text legibility and arrow ordering.",
    "zh-CN": "三个带标签的咖啡阶段、箭头和等距物件清晰分区；仍需复核文字可读性与箭头顺序。",
    ja: "3つのコーヒー工程がラベル、矢印、等角図の小物で分かれている；文字の可読性と矢印の順序は要確認。",
    ko: "라벨, 화살표, 등각 투시 물체로 세 커피 단계가 나뉘어 보인다; 글자 가독성과 화살표 순서는 확인이 필요하다.",
  },
  "nano-banana-pro-still-life": {
    en: "Amber glass, orange flesh, and the pale plinth show distinct translucency and caustic light; verify reflections remain physically coherent.",
    "zh-CN": "琥珀玻璃、橙肉和浅色台座呈现不同的透光与焦散；仍需复核反射是否符合物理关系。",
    ja: "琥珀色のガラス、オレンジの果肉、淡い台座に透過光と集光模様の差が見える；反射の整合性は要確認。",
    ko: "호박색 유리, 오렌지 과육, 밝은 받침에서 투과광과 초점 무늬의 차이가 보인다; 반사의 물리적 일관성은 확인해야 한다.",
  },
  ...flux2ExampleObservations,
  ...flux3ExampleObservations,
  ...midjourneyExampleObservations,
  "flux-2-studio": {
    en: "Curved plywood shelves, a round sea-facing window, red chair, and three books are all visible in one interior; verify object count and joinery detail.",
    "zh-CN":
      "弧形胶合板书架、面向海面的圆窗、红椅子和三本书同处一个室内空间；仍需复核物件数量与连接细节。",
    ja: "曲面合板棚、海に面した丸窓、赤い椅子、3冊の本が同じ室内に見える；物数と接合部の細部は要確認。",
    ko: "곡선 합판 선반, 바다를 향한 둥근 창, 빨간 의자, 책 세 권이 한 실내에 보인다; 물체 수와 접합 디테일은 확인해야 한다.",
  },
  "flux-2-poster-contrast": {
    en: "The dark oxblood field, ivory two-line type, chrome portafilter, and vinyl form a left-right poster split; verify no extra lettering appears.",
    "zh-CN":
      "深酒红背景、象牙色两行文字、镀铬手柄和黑胶形成左右海报分区；仍需复核是否出现额外文字。",
    ja: "濃いバーガンディ、象牙色の2行文字、クロームのポルタフィルターとレコードが左右に分かれる；余分な文字がないか要確認。",
    ko: "짙은 버건디 배경, 아이보리 두 줄 글자, 크롬 포터필터와 바이닐이 좌우 포스터 구도를 이룬다; 추가 글자 유무를 확인해야 한다.",
  },
  "gpt-image-1-5-ad": {
    en: "A frosted mint can sits on a peach terrazzo block beside lime, with two specified headline lines; verify label and headline spelling.",
    "zh-CN":
      "磨砂薄荷绿罐子置于桃色水磨石旁并配有青柠，画面含两行指定标题；仍需复核罐身标签和标题拼写。",
    ja: "桃色テラゾー上の曇ったミント色缶とライム、指定された2行の見出しが見える；ラベルと見出しの綴りは要確認。",
    ko: "복숭아색 테라조 위의 반투명 민트 캔과 라임, 지정된 두 줄 헤드라인이 보인다; 라벨과 철자는 확인해야 한다.",
  },
  "gpt-image-1-5-paper": {
    en: "Layered paper edges, fox, blue cup, crescent, and three leaves create a cut-paper depth order; verify the requested left-right placements.",
    "zh-CN": "纸张层叠边缘、狐狸、蓝杯、月牙和三片叶子形成剪纸深度；仍需复核左右位置是否符合要求。",
    ja: "紙の切り口、狐、青いカップ、三日月、3枚の葉が切り絵の奥行きを作る；左右配置は要確認。",
    ko: "종이 가장자리, 여우, 파란 컵, 초승달, 잎 세 장이 종이 공예 깊이를 만든다; 좌우 배치는 확인해야 한다.",
  },
  "seedream-4-5-fashion": {
    en: "The cobalt pleated coat and sandstone courtyard make textile folds and negative space visible; verify wind direction does not distort anatomy.",
    "zh-CN": "钴蓝褶皱外套与砂岩庭院让衣料褶皱和留白可见；仍需复核风向变化是否造成身体变形。",
    ja: "コバルト色のプリーツコートと砂岩の中庭で布の襞と余白が見える；風向きによる身体の歪みは要確認。",
    ko: "코발트색 주름 코트와 사암 안뜰에서 옷감 주름과 여백이 보인다; 바람에 따른 신체 왜곡은 확인해야 한다.",
  },
  "seedream-4-5-product": {
    en: "Copper pen, blank cream notebook, glass ink bottle, and marble reflections form a product still life; verify the notebook stays text-free.",
    "zh-CN": "铜笔、空白奶油色笔记本、玻璃墨水瓶和大理石反光构成商品静物；仍需复核笔记本没有文字。",
    ja: "銅のペン、無地のクリーム色ノート、ガラス瓶、大理石の反射が商品静物を作る；ノートに文字がないか要確認。",
    ko: "구리 펜, 빈 크림색 노트, 유리 잉크병, 대리석 반사가 제품 정물을 이룬다; 노트에 글자가 없는지 확인해야 한다.",
  },
  "seedream-5-lite-layout": {
    en: "GROW SLOW typography occupies the upper left while fern and pots occupy the opposing areas; verify exact copy and hierarchy.",
    "zh-CN": "“GROW SLOW”位于左上，蕨叶和花盆分布在相对区域；仍需复核指定文案和层级。",
    ja: "「GROW SLOW」の文字が左上、シダと鉢が反対側に配置される；指定文言と階層は要確認。",
    ko: "‘GROW SLOW’ 글자가 왼쪽 위에 있고 고사리와 화분이 반대 영역에 배치된다; 문구와 위계는 확인해야 한다.",
  },
  "seedream-5-lite-room": {
    en: "The chair, walnut shelf, paper lamp, and foreground monstera share one rainy reading nook with warm-cool light; verify all four objects remain present.",
    "zh-CN":
      "扶手椅、胡桃木书架、纸灯和前景龟背竹同处雨天阅读角，并有冷暖光；仍需复核四个物件是否都保留。",
    ja: "椅子、ウォールナット棚、紙のランプ、前景のモンステラが雨の読書コーナーに共存し、寒暖光が見える；4物の保持は要確認。",
    ko: "의자, 월넛 선반, 종이 램프, 전경 몬스테라가 비 오는 독서 공간에 함께 있고 색온도가 대비된다; 네 물체 유지 여부를 확인해야 한다.",
  },
  "seedream-5-pro-material": {
    en: "Silk, rough basalt, polished silver, and a dried orange flower provide visibly contrasting surfaces; verify silk folds do not merge with stone.",
    "zh-CN": "丝绸、粗糙玄武岩、抛光银球和干橙花呈现明显材质对比；仍需复核丝绸褶皱没有与石头混合。",
    ja: "シルク、粗い玄武岩、磨いた銀、乾燥したオレンジの花に異なる質感が見える；シルクと石が混ざらないか要確認。",
    ko: "실크, 거친 현무암, 광택 은구, 말린 오렌지 꽃이 서로 다른 질감을 보인다; 실크와 돌이 섞이지 않는지 확인해야 한다.",
  },
  "seedream-5-pro-type": {
    en: "FORM / FIELD and OBJECTS IN BALANCE sit beside a crimson folded-steel chair on grey; verify typography remains exact and unclipped.",
    "zh-CN":
      "“FORM / FIELD”和“OBJECTS IN BALANCE”与深红折钢椅并列于灰背景；仍需复核文字准确且不被裁切。",
    ja: "「FORM / FIELD」と「OBJECTS IN BALANCE」が灰色背景の深紅の折り鋼椅と並ぶ；文字の正確さと欠けは要確認。",
    ko: "‘FORM / FIELD’와 ‘OBJECTS IN BALANCE’가 회색 배경의 진홍색 접힌 강철 의자와 배치된다; 글자 정확도와 잘림을 확인해야 한다.",
  },
  "midjourney-8-2": {
    en: "The cobalt palette and asymmetrical gallery staging create a strong launch composition, but the result has no visible strap and reads closer to a display clock than a wristwatch; product-category fidelity needs another pass.",
    "zh-CN":
      "钴蓝色调与不对称展厅构图形成鲜明发布视觉，但成品没有可见表带，更像展示钟而非腕表；产品类别准确性需要再生成或后期修正。",
    ja: "コバルトの配色と非対称なギャラリー構図は強いローンチビジュアルだが、ストラップが見えず腕時計より置き時計に近い。商品カテゴリの再確認と再生成が必要です。",
    ko: "코발트 색감과 비대칭 갤러리 구도는 강한 론칭 비주얼을 만들지만 스트랩이 보이지 않아 손목시계보다 전시용 시계에 가깝습니다. 제품 범주 정확도는 다시 생성하거나 보정해야 합니다.",
  },
  "midjourney-8-1": {
    en: "Aluminum, stitched leather, film and map remain clear under warm side light, but the requested NORTHFRAME 35 label renders as roughly NORTHFRAME 3!5; material detail succeeds while exact product text fails.",
    "zh-CN":
      "暖侧光下的铝材、缝制皮革、胶卷和地图都很清楚，但要求的 NORTHFRAME 35 被生成成近似 NORTHFRAME 3!5；材质细节成功，精确产品文字失败。",
    ja: "暖かい横光でアルミ、縫製レザー、フィルム、地図は明瞭だが、指定した NORTHFRAME 35 は NORTHFRAME 3!5 のように崩れています。素材表現は成功し、正確な商品文字は失敗です。",
    ko: "따뜻한 측면광에서 알루미늄, 스티치 가죽, 필름, 지도는 선명하지만 요청한 NORTHFRAME 35가 NORTHFRAME 3!5처럼 표시됩니다. 소재 디테일은 성공했지만 정확한 제품 문구는 실패했습니다.",
  },
  "midjourney-7": {
    en: "Velvet, crackled ceramic, knit linen, copper hardware and workshop wood separate clearly, but the requested full-body composition is cropped; hands and the mask edge also need continuity review.",
    "zh-CN":
      "天鹅绒、开片陶瓷、针织亚麻、铜件和工坊木材区分清楚，但要求的全身构图被裁掉；手部和面具边缘也需要复核连贯性。",
    ja: "ベルベット、貫入のある陶器、編まれたリネン、銅の金具、工房の木は明瞭だが、指定した全身構図は切れています。手と仮面の縁の連続性も要確認です。",
    ko: "벨벳, 균열 도자기, 니트 리넨, 구리 장식, 작업대 목재는 분명히 구분되지만 요청한 전신 구도는 잘렸습니다. 손과 가면 가장자리의 연속성도 검토해야 합니다.",
  },
  ...veo31ExampleObservations,
  "veo-3-1-motion": {
    en: "The camera visibly moves forward through a pottery studio while hands shape a bowl and droplets catch light; verify motion continuity and room ambience.",
    "zh-CN": "镜头持续向陶艺工坊前进，手部塑形且水滴接住光线；仍需复核运动连续性和环境声。",
    ja: "陶芸工房を前進するカメラと、器を整える手、水滴の光が観察できる；動きの連続性と環境音は要確認。",
    ko: "카메라가 도예 공방을 전진하고 손이 그릇을 다듬으며 물방울이 빛난다; 동작 연속성과 공간음은 확인해야 한다.",
  },
  ...kling30ExampleObservations,
  "seedance-1-5-pro-motion": {
    en: "Milk visibly spreads into a leaf latte pattern with steam and a steady pour in a continuous close-up; verify liquid continuity and the claimed cup sounds.",
    "zh-CN": "连续近景中牛奶流入并扩散成叶形拉花，蒸汽和稳定倾倒可见；仍需复核液体连续性与杯声。",
    ja: "連続クローズアップでミルクが葉形ラテ模様に広がり、蒸気と安定した注ぎが見える；液体の連続性とカップ音は要確認。",
    ko: "연속 근접 촬영에서 우유가 잎 모양 라테로 퍼지고 증기와 안정적인 붓기가 보인다; 액체 연속성과 컵 소리는 확인해야 한다.",
  },
  ...happyHorseExampleObservations,
  "happy-horse-motion": {
    en: "The camera orbits a peach as a single splash rises and settles in a pale studio pool; verify orbit smoothness and droplet continuity.",
    "zh-CN":
      "镜头环绕落入浅水的桃子，单次水花升起并回落于浅色棚拍背景；仍需复核环绕平滑度与水滴连续性。",
    ja: "淡いスタジオの水面に落ちた桃をカメラが回り込み、ひとつの水しぶきが上がって戻る；回転の滑らかさと滴の連続性は要確認。",
    ko: "카메라가 밝은 스튜디오 물에 떨어진 복숭아를 돌며 한 번의 물보라가 올라왔다 내려간다; 회전의 매끄러움과 물방울 연속성은 확인해야 한다.",
  },
  "veo-3-1-terrarium": {
    en: "The slow orbit keeps the glass bowl, moss mound and drifting fireflies readable as one miniature scene; verify the tiny lights and reflections do not flicker between frames.",
    "zh-CN":
      "缓慢环绕中，玻璃缸、苔藓和漂浮萤火虫始终组成一个清楚的微缩场景；仍需复核小光点与反射是否闪烁。",
    ja: "ゆっくりした周回でガラス器、苔、漂う蛍が一つの小景として読める；小さな光と反射のちらつきは要確認。",
    ko: "느린 오빗 동안 유리 용기, 이끼 언덕, 떠다니는 반딧불이가 하나의 미니어처 장면으로 유지된다; 작은 빛과 반사 깜빡임은 확인해야 한다.",
  },
  "veo-3-1-standard-citrus-soda": {
    en: "The amber bottle, orange slice and rising bubbles stay legible through a premium product push-in; verify condensation and liquid motion remain coherent.",
    "zh-CN":
      "琥珀色瓶身、橙片和上升气泡在高级产品推进镜头中保持清晰；仍需复核水珠与液体运动是否连贯。",
    ja: "琥珀色のボトル、オレンジ、上がる泡が商品撮影のプッシュインで読み取れる；水滴と液体の動きの整合性は要確認。",
    ko: "호박색 병, 오렌지 조각, 올라오는 기포가 프리미엄 제품 푸시인에서 선명하게 유지된다; 물방울과 액체 움직임의 일관성은 확인해야 한다.",
  },
  "seedance-1-5-pro-koi": {
    en: "A silver koi crosses luminous reeds during a smooth lateral move, making body shape and background parallax easy to inspect; verify fin continuity and the generated audio track.",
    "zh-CN":
      "银色锦鲤在平滑横移镜头中穿过发光水草，便于检查鱼体形状和背景视差；仍需复核鱼鳍连续性与生成音轨。",
    ja: "銀色の鯉が滑らかな横移動で光る水草を抜け、体形と背景視差を確認しやすい；ひれの連続性と生成音声は要確認。",
    ko: "은색 잉어가 부드러운 측면 이동 속에서 빛나는 수초를 지나 몸 형태와 배경 시차를 확인하기 쉽다; 지느러미 연속성과 생성 오디오를 확인해야 한다.",
  },
  "happy-horse-robot": {
    en: "The orange garden robot keeps its body and paired hands through the close tracking shot, but the sunflower changes between frames and a provider watermark is visible; both require review before delivery.",
    "zh-CN":
      "橙色园艺机器人在近距离跟拍中保持主体与双手，但向日葵在帧间发生变化，画面也带有供应商水印；交付前需要同时处理这两点。",
    ja: "オレンジ色の園芸ロボットは接近追跡で本体と両手を保つが、ひまわりがフレーム間で変化し、提供元の透かしも見える；納品前に要確認。",
    ko: "주황색 정원 로봇은 근접 추적 동안 몸체와 두 손을 유지하지만 해바라기가 프레임 사이에서 변하고 공급자 워터마크도 보인다; 전달 전 두 항목을 검토해야 한다.",
  },
};

// Original provider outputs; prompts and task provenance are recorded in docs/marketing/model-profile-examples.md.
const rawModelProfileExamples: Omit<ModelProfileExample, "observation">[] = [
  {
    id: "nano-banana-2-1-typography",
    slug: "nano-banana-2-1",
    modelId: "nano-banana-2.1",
    kind: "image",
    src: "/nano-banana-2-1/typography.webp",
    title: {
      en: "A botanical poster with specified copy",
      "zh-CN": "包含指定文案的植物海报",
      ja: "指定した文字を含む植物ポスター",
      ko: "지정 문구를 넣은 식물 포스터",
    },
    prompt:
      "Original editorial botanical exhibition poster, portrait composition. Warm ivory background, large exact headline FIELD NOTES at the top in deep forest green, exact smaller line OPEN STUDIO beneath, and exact small footer SATURDAY 10 OCTOBER. One abstract pink flower and sculptural cobalt blue leaf fill the center, generous margins, contemporary print design, precise clean typography, only those three lines of text. No watermark.",
    aspectRatio: "3:4",
    imageSize: "2K",
  },
  {
    id: "nano-banana-2-1-product-edit",
    slug: "nano-banana-2-1",
    modelId: "nano-banana-2.1",
    kind: "image",
    src: "/nano-banana-2-1/product-edit.webp",
    beforeSrc: "/nano-banana-2-1/product-source.webp",
    title: {
      en: "A product color edit from a reference",
      "zh-CN": "用参考图调整产品配色",
      ja: "参照画像から商品の色を変更",
      ko: "참조 이미지로 제품 색상 편집",
    },
    prompt:
      "Change only the matte teal body of the bottle to burnt orange. Preserve the exact white ORBIT label and lettering, brushed stainless steel cap, bottle silhouette, camera angle, position, sandstone plinth, background, lighting and shadow. Do not introduce other objects.",
    aspectRatio: "auto",
    imageSize: "1K",
  },
  {
    id: "ideogram-4-5-type-poster",
    slug: "ideogram-4-5",
    modelId: "ideogram-4.5",
    kind: "image",
    src: "/model-profiles/ideogram-4-5-type-poster.webp",
    title: {
      en: "Short title, clear hierarchy",
      "zh-CN": "短标题与清楚的视觉层次",
      ja: "短いタイトルと明確な階層",
      ko: "짧은 제목과 명확한 위계",
    },
    prompt:
      'Original editorial flower exhibition poster, portrait format. The ONLY text in the entire image is the exact three-word title "TYPE IN BLOOM" in large bold dark forest green letters, centered across the upper third. Spell each word exactly once. No subtitle, no small print, no additional letters or symbols. Warm ivory background. A single sculptural orange flower with a cobalt blue stem fills the lower half. Crisp flat screenprint shapes, generous margins, carefully spaced readable title. No logos, no watermark.',
    aspectRatio: "3:4",
  },
  {
    id: "ideogram-4-5-color-edit",
    slug: "ideogram-4-5",
    modelId: "ideogram-4.5",
    kind: "image",
    beforeSrc: "/model-profiles/ideogram-4-5-color-source.webp",
    src: "/model-profiles/ideogram-4-5-color-edit.webp",
    title: {
      en: "From a blue cup to a red cup",
      "zh-CN": "从蓝杯到红杯",
      ja: "青いカップから赤いカップへ",
      ko: "파란 컵에서 빨간 컵으로",
    },
    prompt:
      "Change only the blue ceramic mug to a red ceramic mug. Preserve the white BERRY label, handle shape, product position, shadow and neutral background.",
    aspectRatio: "1:1",
  },
  ...flux3LeadExamples,
  {
    id: "flux-3-material-still-life",
    slug: "flux-3",
    modelId: "flux-3-image",
    kind: "image",
    src: "/model-profiles/flux-3-material-still-life.webp",
    title: {
      en: "Glass, stone, silk and side light",
      "zh-CN": "玻璃、石材、丝绸与侧光",
      ja: "ガラス、石、シルクと横からの光",
      ko: "유리, 석재, 실크와 측면 조명",
    },
    prompt:
      "Photorealistic product campaign still life, landscape format. A single amber glass perfume bottle with a blank cream label on a low travertine pedestal. One folded cobalt blue silk ribbon rests beside it, with a curved brushed aluminum reflector in the background. Warm hard side light, distinct glass refraction, rough stone pores, smooth satin folds and metallic highlights. Quiet sand-colored studio, ample negative space at left, precise restrained composition. No text, no extra bottles, no logos.",
    aspectRatio: "4:3",
  },
  {
    id: "nano-banana-pro-trail-map",
    slug: "nano-banana-pro",
    modelId: "nano-banana-pro",
    kind: "image",
    src: "/model-profiles/nano-banana-pro-trail-map.webp",
    title: {
      en: "Trail map with labeled stages",
      "zh-CN": "带标注的山径图解",
      ja: "ラベル付きトレイルマップ",
      ko: "라벨이 있는 트레일 맵",
    },
    prompt:
      'Design a clean landscape editorial trail map titled exactly "RIDGE LOOP 12KM". Four numbered stages with exact short labels "1 TRAILHEAD", "2 CEDAR SWITCHBACK", "3 LOOKOUT RIDGE", "4 RETURN BRIDGE". Soft watercolor terrain under a precise line path, pine-green and warm sand palette on ivory paper, small isometric trees and a footbridge icon, crisp legible condensed type, careful spacing, magazine print quality. Tiny footer text exactly "berryon.ai" in the lower-right corner, no other brands, no logos, no serum bottles.',
    aspectRatio: "16:9",
  },
  {
    id: "nano-banana-pro-bilingual-tin",
    slug: "nano-banana-pro",
    modelId: "nano-banana-pro",
    kind: "image",
    src: "/model-profiles/nano-banana-pro-bilingual-tin.webp",
    title: {
      en: "Bilingual tea tin",
      "zh-CN": "双语茶罐",
      ja: "二言語ティー缶",
      ko: "이중언어 차 틴",
    },
    prompt:
      'Premium product photograph of a matte sage-green cylindrical tea tin on a pale oak table beside one dried citrus wheel. Front panel shows exact two-line bilingual copy: top line Simplified Chinese "静山白茶" and beneath it English "QUIET MOUNTAIN WHITE". Small secondary line "50g" near the base. Soft window light, shallow depth of field, photoreal packaging, clean typography, no other words, no logos besides the printed panel text, no skincare bottles, no droppers.',
    aspectRatio: "16:9",
  },
  {
    id: "nano-banana-pro-sneaker-board",
    slug: "nano-banana-pro",
    modelId: "nano-banana-pro",
    kind: "image",
    src: "/model-profiles/nano-banana-pro-sneaker-board.webp",
    title: {
      en: "Annotated sneaker board",
      "zh-CN": "球鞋标注板",
      ja: "注釈付きスニーカーボード",
      ko: "주석 스니커 보드",
    },
    prompt:
      'Editorial technical board on warm archival paper: a chunky trail sneaker shown in a clean three-quarter view with four short callout labels exactly "MESH UPPER", "FOAM MIDSOLE", "RUBBER LUG", "PULL TAB" connected by thin graphite leader lines. Soft graphite and charcoal illustration with a touch of clay-orange accent, generous margins, precise legible lettering, landscape composition. No brand logos, no extra words, no bottles.',
    aspectRatio: "16:9",
  },
  {
    id: "nano-banana-pro-berryon-desk",
    slug: "nano-banana-pro",
    modelId: "nano-banana-pro",
    kind: "image",
    src: "/model-profiles/nano-banana-pro-berryon-desk.webp",
    title: {
      en: "Desk with berryon.ai on screen",
      "zh-CN": "屏幕显示 berryon.ai 的桌面",
      ja: "画面に berryon.ai のデスク",
      ko: "화면에 berryon.ai가 보이는 책상",
    },
    prompt:
      'Photoreal desk still life: an open silver laptop on a pale oak desk showing a simple cream browser window whose address bar and large centered wordmark both read exactly "berryon.ai" in clear sans-serif type. Beside the laptop: a ceramic espresso cup, a folded kraft notebook, and a mechanical pencil. Soft afternoon side light, shallow depth of field, calm studio, no other brands, no logos, no serum bottles, landscape.',
    aspectRatio: "16:9",
  },
  {
    id: "nano-banana-pro-coffee",
    slug: "nano-banana-pro",
    modelId: "nano-banana-pro",
    kind: "image",
    src: "/model-profiles/nano-banana-pro-coffee.webp",
    title: {
      en: "From bean to cup: a visual process",
      "zh-CN": "从咖啡豆到杯中的流程图",
      ja: "豆から一杯までの図解",
      ko: "원두에서 한 잔까지의 과정",
    },
    prompt:
      'Design a beautiful landscape editorial infographic titled exactly "FROM BEAN TO CUP". Three clearly separated equal columns with exact short labels "1 ROAST", "2 GRIND", "3 BREW". Column one: an artistic copper roasting drum and a few roasted brown coffee beans; column two: a sculptural black hand grinder with a small pile of grounds; column three: a glass pour-over dripper above a simple cream cup. Fine curved arrows connect the three stages left to right. Warm ivory paper background, deep espresso-brown typography, burnt orange accents, elegant crisp isometric illustrations, careful spacing, legible text, premium magazine design. No extra words or diagrams.',
    aspectRatio: "16:9",
  },
  {
    id: "nano-banana-pro-still-life",
    slug: "nano-banana-pro",
    modelId: "nano-banana-pro",
    kind: "image",
    src: "/model-profiles/nano-banana-pro-still-life.webp",
    title: {
      en: "Glass, light and caustics",
      "zh-CN": "玻璃、光线与焦散",
      ja: "ガラスと光の集光模様",
      ko: "유리와 빛의 굴절",
    },
    prompt:
      "A high-end studio photograph of three translucent amber glass espresso cups arranged diagonally on a pale sage plinth. A single orange slice in the foreground, hard afternoon sunlight through blinds from upper left, realistic caustics through glass, natural small imperfections, editorial still life with clear material separation. Landscape, no text or brands.",
    aspectRatio: "16:9",
  },
  ...flux2LeadExamples,
  {
    id: "flux-2-studio",
    slug: "flux-2",
    modelId: "flux-2-pro",
    kind: "image",
    src: "/model-profiles/flux-2-studio.webp",
    title: {
      en: "An interior built from a brief",
      "zh-CN": "按空间描述构建室内",
      ja: "指示から組み立てる空間",
      ko: "설명으로 구성한 실내",
    },
    prompt:
      "Architectural interior photograph of a tiny coastal bookshop with curving blonde plywood shelves, a large round window on the right revealing a stormy blue sea, one red reading chair on the left, and a low table with three books. Diffuse afternoon light, realistic joinery and paper textures, eye-level wide lens, calm restrained composition. Landscape, no readable text, no people.",
    aspectRatio: "16:9",
  },
  {
    id: "flux-2-poster-contrast",
    slug: "flux-2",
    modelId: "flux-2-pro",
    kind: "image",
    src: "/model-profiles/flux-2-poster-contrast.webp",
    title: {
      en: "Editorial type meets still life",
      "zh-CN": "排版与静物结合",
      ja: "文字と静物のエディトリアル",
      ko: "타이포그래피와 정물",
    },
    prompt:
      'Original editorial poster, landscape format. The entire background is a solid very dark oxblood burgundy. On the left half, exact headline "SLOW SUNDAY" in huge bright ivory serif typography with strong high contrast. Exact smaller bright ivory line "COFFEE & RECORDS" below it. On the right half, a polished chrome espresso portafilter and black vinyl record overlap on dark burgundy velvet, lit by a narrow studio spotlight. Keep all typography on dark burgundy only; no cream panels. Tactile printed paper grain, carefully aligned graphic design, generous left margin, only these two lines of text.',
    aspectRatio: "16:9",
  },
  {
    id: "gpt-image-1-5-ad",
    slug: "gpt-image-1-5",
    modelId: "gpt-image-1.5",
    kind: "image",
    src: "/model-profiles/gpt-image-1-5-ad.webp",
    title: {
      en: "A complete product advertisement",
      "zh-CN": "商品与文案同框",
      ja: "商品とコピーを一枚に",
      ko: "제품과 문구를 한 장에",
    },
    prompt:
      'Design a premium landscape advertisement for a fictional herbal sparkling drink. A single frosted mint-green can on a peach terrazzo block, a lime half at the lower right, condensation, crisp studio lighting. Exact large dark-green headline at left "A LITTLE FRESH AIR" and smaller text "MINT + LIME". Can label reads "BREEZE". Clean legible typography, spacious balanced composition, original brand concept.',
    aspectRatio: "3:2",
  },
  {
    id: "gpt-image-1-5-paper",
    slug: "gpt-image-1-5",
    modelId: "gpt-image-1.5",
    kind: "image",
    src: "/model-profiles/gpt-image-1-5-paper.webp",
    title: {
      en: "Follow a paper-cut composition",
      "zh-CN": "按要求组织剪纸构图",
      ja: "切り絵の構図を指定する",
      ko: "구도를 지정한 종이 공예",
    },
    prompt:
      "An original layered paper-cut illustration of a small orange fox curled around a blue ceramic teacup in an autumn forest. The fox is left of center, the teacup right of center; a crescent moon occupies the upper right, three oak leaves in foreground. Visible paper fibers, crisp cut edges, delicate cast shadows, warm cream background, flat graphic forms with real craft texture. Landscape, no text.",
    aspectRatio: "3:2",
  },
  {
    id: "seedream-4-5-fashion",
    slug: "seedream-4-5",
    modelId: "seedream-4.5",
    kind: "image",
    src: "/model-profiles/seedream-4-5-fashion.webp",
    title: {
      en: "Light and textile detail",
      "zh-CN": "光影与衣料细节",
      ja: "光と布地のディテール",
      ko: "빛과 옷감의 디테일",
    },
    prompt:
      "Fashion editorial photograph: a woman with short dark hair wearing a sculptural cobalt-blue pleated coat stands in a pale sandstone courtyard. Wind gently opens the pleats, warm morning light outlines the fabric, full body in three-quarter view, off-center composition with generous architectural negative space. Sharp textile detail, authentic skin texture, restrained luxury magazine art direction. Landscape, no text.",
    aspectRatio: "16:9",
  },
  {
    id: "seedream-4-5-product",
    slug: "seedream-4-5",
    modelId: "seedream-4.5",
    kind: "image",
    src: "/model-profiles/seedream-4-5-product.webp",
    title: {
      en: "Metal and glass in a product shot",
      "zh-CN": "商品摄影中的金属与玻璃",
      ja: "商品写真の金属とガラス",
      ko: "제품 사진의 금속과 유리",
    },
    prompt:
      "Premium studio still life of a brushed copper fountain pen resting diagonally across a cream notebook on dark green marble. A small clear glass ink bottle behind it, soft window reflection, close-focus commercial photography with precise metal edges and believable reflections. Landscape composition, blank notebook, no text or brands.",
    aspectRatio: "16:9",
  },
  {
    id: "seedream-5-lite-layout",
    slug: "seedream-5-lite",
    modelId: "seedream-5-lite",
    kind: "image",
    src: "/model-profiles/seedream-5-lite-layout.webp",
    title: {
      en: "Typography and botanical layout",
      "zh-CN": "文字与植物版式",
      ja: "文字と植物のレイアウト",
      ko: "글자와 식물의 레이아웃",
    },
    prompt:
      'Original landscape editorial poster for a fictional botanical exhibition. Exact large title "GROW SLOW" at top left, smaller text "BOTANICAL STUDIES" underneath. Arrange a giant sculptural fern leaf on the right, two tiny ceramic pots at bottom left. Cream paper, forest green typography, restrained halftone texture, elegant asymmetric layout, generous whitespace, no extra words.',
    aspectRatio: "16:9",
  },
  {
    id: "seedream-5-lite-room",
    slug: "seedream-5-lite",
    modelId: "seedream-5-lite",
    kind: "image",
    src: "/model-profiles/seedream-5-lite-room.webp",
    title: {
      en: "Several objects, one coherent room",
      "zh-CN": "多个物件组成一致空间",
      ja: "複数の物をひとつの空間に",
      ko: "여러 사물이 있는 일관된 공간",
    },
    prompt:
      "Photorealistic reading nook in a small urban apartment. Must include a saffron upholstered armchair at left, a narrow walnut bookshelf at rear center, a cylindrical paper floor lamp at right, and one large monstera leaf in foreground. Rain on the window, cool exterior light balanced with warm lamp glow, natural material textures. Landscape, no people or text.",
    aspectRatio: "16:9",
  },
  {
    id: "seedream-5-pro-material",
    slug: "seedream-5-pro",
    modelId: "seedream-5-pro",
    kind: "image",
    src: "/model-profiles/seedream-5-pro-material.webp",
    title: {
      en: "Three contrasting materials",
      "zh-CN": "三种不同材质的对照",
      ja: "三つの素材の対比",
      ko: "세 가지 소재의 대비",
    },
    prompt:
      "An elegant commercial still life of a folded iridescent silk scarf spilling over a rough charcoal basalt cube beside a polished silver sphere. One small dried orange flower on the silk. Directional softbox lighting, subtle reflections and shadows, tactile contrast among cloth stone and mirror metal, museum-quality composition. Landscape, no text.",
    aspectRatio: "16:9",
  },
  {
    id: "seedream-5-pro-type",
    slug: "seedream-5-pro",
    modelId: "seedream-5-pro",
    kind: "image",
    src: "/model-profiles/seedream-5-pro-type.webp",
    title: {
      en: "A sculptural editorial cover",
      "zh-CN": "雕塑感设计封面",
      ja: "彫刻的なデザイン表紙",
      ko: "조각적인 디자인 표지",
    },
    prompt:
      'Landscape editorial cover for a fictional design journal. Exact text "FORM / FIELD" in giant tightly set black letters at upper left, small text "OBJECTS IN BALANCE" at lower left. A sculptural crimson chair made from one folded steel sheet floats visually on a pale warm-grey background with a natural grounding shadow, clean industrial design photograph, crisp typography, no extra words.',
    aspectRatio: "16:9",
  },
  ...midjourneyLeadExamples,
  {
    id: "midjourney-8-2",
    slug: "midjourney",
    modelId: "midjourney-v8.2",
    kind: "image",
    src: "/model-profiles/midjourney-8-2-launch-new.webp",
    title: {
      en: "V8.2 · Cobalt watch launch",
      "zh-CN": "V8.2 · 钴蓝腕表发布主视觉",
      ja: "V8.2 · コバルトブルー腕時計のローンチ",
      ko: "V8.2 · 코발트 블루 시계 론칭",
    },
    prompt:
      "Original luxury launch key visual for a fictional independent watchmaker: a sculptural cobalt-blue timepiece hovering above a rippled mirror plinth inside a midnight-blue gallery, a single narrow beam of white light, abstract paper banners rising behind it, dramatic asymmetrical editorial composition, refined grain, premium campaign art direction, no readable text, no logos, no watermark.",
    aspectRatio: "16:9",
  },
  {
    id: "midjourney-8-1",
    slug: "midjourney",
    modelId: "midjourney-v8.1",
    kind: "image",
    src: "/model-profiles/midjourney-8-1-still-life-new.webp",
    title: {
      en: "V8.1 · NORTHFRAME 35 still life",
      "zh-CN": "V8.1 · NORTHFRAME 35 产品静物",
      ja: "V8.1 · NORTHFRAME 35 の静物",
      ko: "V8.1 · NORTHFRAME 35 정물",
    },
    prompt:
      "High-detail editorial product still life of an original compact field camera named NORTHFRAME 35: brushed aluminum body, tan stitched leather half-case, knurled steel dials, one loose 35mm film roll and a folded topographic map on warm limestone, low late-afternoon side light, crisp tactile metal and leather detail, restrained museum-catalog composition, no readable text, no logos, no watermark.",
    aspectRatio: "16:9",
  },
  {
    id: "midjourney-7",
    slug: "midjourney",
    modelId: "midjourney-v7",
    kind: "image",
    src: "/model-profiles/midjourney-7-material-study-new.webp",
    title: {
      en: "V7 · Mask-maker material study",
      "zh-CN": "V7 · 面具制作者材质研究",
      ja: "V7 · 仮面制作者の素材研究",
      ko: "V7 · 가면 제작자 소재 연구",
    },
    prompt:
      "A complex material study for an original fashion editorial: a seated ceramic-mask maker wearing a charcoal velvet coat with oxidized copper clasps, translucent resin mask, raw linen gloves and a weathered walnut workbench in a dim atelier; soft window light catches velvet pile, ceramic crackle, resin edges, copper patina and wood grain; cinematic full-body composition, no readable text, no logos, no watermark.",
    aspectRatio: "16:9",
  },
  ...veo31LeadExamples,
  {
    id: "veo-3-1-motion",
    slug: "veo-3-1",
    modelId: "veo-3.1-fast-generate-preview",
    kind: "video",
    src: "/model-profiles/veo-3-1-motion.mp4",
    title: {
      en: "A slow move through a pottery studio",
      "zh-CN": "缓慢推进的陶艺工坊镜头",
      ja: "陶芸工房へのゆっくりした移動",
      ko: "도예 공방을 천천히 이동하는 카메라",
    },
    prompt:
      "One continuous cinematic shot, slow dolly forward through a sunlit ceramic workshop. A potter turns a small clay bowl on a wheel, hands gently shaping the rim while fine water droplets catch the window light. Natural hand movement, realistic wet clay, shallow depth of field. Soft wheel hum and quiet room ambience. No speech, no text, no cuts.",
    aspectRatio: "16:9",
    poster: "/model-profiles/veo-3-1-motion-poster.webp",
    duration: 4,
    hasAudio: false,
    resolution: "720p",
  },
  {
    id: "veo-3-1-standard-citrus-soda",
    slug: "veo-3-1",
    modelId: "veo-3.1-generate-preview",
    kind: "video",
    src: "/model-profiles/veo-3-1-standard-citrus-soda.mp4",
    title: {
      en: "A premium citrus soda product shot",
      "zh-CN": "高级柑橘汽水产品广告镜头",
      ja: "プレミアムなシトラスソーダの商品撮影",
      ko: "프리미엄 시트러스 소다 제품 영상",
    },
    prompt:
      "A polished commercial for a fictional artisan citrus soda: a chilled amber glass bottle stands on a sunlit marble counter as sparkling droplets form, a bright orange slice arcs into the frame, bubbles rise in slow motion, smooth premium product camera push-in, no text, no logos, no brand names.",
    aspectRatio: "16:9",
    poster: "/model-profiles/veo-3-1-standard-citrus-soda-poster.png",
    duration: 4,
    hasAudio: false,
    resolution: "720p",
  },
  ...kling30LeadExamples,
  {
    id: "seedance-1-5-pro-motion",
    slug: "seedance-1-5-pro",
    modelId: "seedance-v1.5-pro",
    kind: "video",
    src: "/model-profiles/seedance-1-5-pro-motion.mp4",
    title: {
      en: "Latte art, movement and ambient sound",
      "zh-CN": "拉花动作与环境声音",
      ja: "ラテアートの動きと環境音",
      ko: "라테 아트의 움직임과 현장음",
    },
    prompt:
      "A continuous medium close-up of a barista pouring silky steamed milk into a dark blue cup of espresso, creating a simple leaf-shaped latte art pattern. Soft morning light, visible steam, steady hands, realistic liquid motion. Sound of milk pouring and a soft ceramic cup tap. No talking, no text, no cuts, restrained commercial cinematography.",
    aspectRatio: "16:9",
    poster: "/model-profiles/seedance-1-5-pro-motion-poster.webp",
    duration: 5,
    hasAudio: true,
    resolution: "720p",
  },
  ...happyHorseLeadExamples,
  {
    id: "happy-horse-motion",
    slug: "happy-horse",
    modelId: "happy-horse",
    kind: "video",
    src: "/model-profiles/happy-horse-motion.mp4",
    title: {
      en: "An orbit around a studio splash",
      "zh-CN": "环绕水花的棚拍镜头",
      ja: "水しぶきを回り込む撮影",
      ko: "물보라를 둘러보는 스튜디오 촬영",
    },
    prompt:
      "A continuous smooth orbit around a single ripe peach dropping into a shallow pool of clear water, an elegant splash rises and falls around it, natural droplets and ripples, pale ivory seamless studio background, crisp high-speed commercial photography aesthetic. No text, no people, no cuts.",
    aspectRatio: "16:9",
    poster: "/model-profiles/happy-horse-motion-poster.webp",
    duration: 5,
    hasAudio: true,
    resolution: "720p",
  },
  {
    id: "veo-3-1-terrarium",
    slug: "veo-3-1",
    modelId: "veo-3.1-fast-generate-preview",
    kind: "video",
    src: "/model-profiles/veo-3-1-fast-terrarium-new.mp4",
    poster: "/model-profiles/veo-3-1-fast-terrarium-new-poster.png",
    title: {
      en: "Orbit a living terrarium",
      "zh-CN": "环绕发光生态缸",
      ja: "光るテラリウムを周回",
      ko: "빛나는 테라리움 오빗",
    },
    prompt:
      "A cinematic macro shot of a tiny glass terrarium on a moonlit desk, fireflies drifting through moss while the camera makes a slow gentle orbit, no text, no logos.",
    aspectRatio: "16:9",
    duration: 4,
    hasAudio: false,
    resolution: "720p",
  },
  ...kling30KiteExamples,
  {
    id: "seedance-1-5-pro-koi",
    slug: "seedance-1-5-pro",
    modelId: "seedance-v1.5-pro",
    kind: "video",
    src: "/model-profiles/seedance-1-5-pro-koi-new.mp4",
    poster: "/model-profiles/seedance-1-5-pro-koi-new-poster.png",
    title: {
      en: "Follow a silver koi underwater",
      "zh-CN": "跟随水下银色锦鲤",
      ja: "水中の銀色の鯉を追う",
      ko: "물속 은빛 잉어 따라가기",
    },
    prompt:
      "An elegant underwater ballet of a silver koi weaving through luminous blue reeds in a quiet pond, smooth lateral camera move, refined cinematic lighting, no text, no logos.",
    aspectRatio: "16:9",
    duration: 4,
    hasAudio: true,
    resolution: "720p",
  },
  {
    id: "happy-horse-robot",
    slug: "happy-horse",
    modelId: "happy-horse",
    kind: "video",
    src: "/model-profiles/happy-horse-robot-new.mp4",
    poster: "/model-profiles/happy-horse-robot-new-poster.png",
    title: {
      en: "A garden robot plants a seed",
      "zh-CN": "园艺机器人种下种子",
      ja: "園芸ロボットが種を植える",
      ko: "정원 로봇이 씨앗 심기",
    },
    prompt:
      "A tiny orange field robot gently plants a sunflower seed in a raised garden bed at sunrise, then pats the soil flat with two small metal hands. One continuous close tracking shot from wheel height, realistic soil movement, warm natural light, quiet garden ambience, no text, no logos.",
    aspectRatio: "16:9",
    duration: 4,
    hasAudio: true,
    resolution: "720p",
  },
];

export const modelProfileExamples: ModelProfileExample[] = rawModelProfileExamples.map(
  (example) => ({
    ...example,
    observation: modelProfileObservations[example.id],
  }),
);
