import type { MarketingLocale } from "../../lib/i18n";
import type { ModelProfileExample } from "./examples";

type RawModelProfileExample = Omit<ModelProfileExample, "observation">;

export const happyHorseExampleObservations: Record<string, Record<MarketingLocale, string>> = {
  "happy-horse-market-lanterns": {
    en: "Berryon-generated happy-horse text-to-video, 6s, 16:9. A handheld push through a rainy night wet-market of paper lanterns. The frame includes readable berryon.ai painted on a hanging red lantern. Check the lantern lettering, steam, and puddle reflections.",
    "zh-CN":
      "Berryon 生成的 happy-horse 文生视频，6 秒，16:9。雨夜灯笼夜市的手持推进。画面包含可读的 berryon.ai，写在悬挂的红灯笼上。检查灯笼文字、蒸汽和水坑倒影。",
    ja: "Berryon が生成した happy-horse テキスト動画、6 秒、16:9。雨の夜市を提灯の間で手持ち前進する。吊るした赤い提灯に読める berryon.ai が写る。提灯の文字、湯気、水たまりの反射を確認する。",
    ko: "Berryon이 생성한 happy-horse 텍스트 투 비디오, 6초, 16:9. 비 오는 야시장 등롱 사이를 핸드헬드로 밀고 들어간다. 매달린 빨간 등롱에 읽을 수 있는 berryon.ai가 프레임에 있다. 등롱 글자, 김, 물웅덩이 반사를 확인한다.",
  },
  "happy-horse-skate-park": {
    en: "Berryon-generated happy-horse text-to-video, 7s, 16:9. A low tracking shot of a skater at a golden-hour skate park. The frame includes readable berryon.ai as a grip-tape stencil on a parked board. Check the ollie, the board, and the stencil.",
    "zh-CN":
      "Berryon 生成的 happy-horse 文生视频，7 秒，16:9。黄金时段滑板场的低机位跟拍。画面包含可读的 berryon.ai，印在停放滑板的防滑贴上。检查起跳、板身和贴字。",
    ja: "Berryon が生成した happy-horse テキスト動画、7 秒、16:9。ゴールデンアワーのスケートパークを低い追跡で撮る。止めたボードのグリップテープに読める berryon.ai が写る。オーリー、ボード、ステンシルを確認する。",
    ko: "Berryon이 생성한 happy-horse 텍스트 투 비디오, 7초, 16:9. 골든아워 스케이트장을 낮은 추적 샷으로 따라간다. 세워 둔 보드의 그립테이프에 읽을 수 있는 berryon.ai가 프레임에 있다. 올리, 보드, 스텐실을 확인한다.",
  },
  "happy-horse-espresso-crema": {
    en: "Berryon-generated happy-horse text-to-video, 5s, 16:9. A macro push-in as steamed milk forms a heart in espresso crema. The frame includes readable berryon.ai stamped on a kraft cup sleeve. Check the pour, the crema, and the sleeve.",
    "zh-CN":
      "Berryon 生成的 happy-horse 文生视频，5 秒，16:9。微距推进里，蒸汽牛奶在意式奶泡上拉出心形。画面包含可读的 berryon.ai，盖在牛皮纸杯套上。检查倾倒、奶泡和杯套。",
    ja: "Berryon が生成した happy-horse テキスト動画、5 秒、16:9。エスプレッソのクレマにスチームミルクでハートを描くマクロの寄り。クラフトのカップスリーブに読める berryon.ai が写る。注ぎ、クレマ、スリーブを確認する。",
    ko: "Berryon이 생성한 happy-horse 텍스트 투 비디오, 5초, 16:9. 에스프레소 크레마 위에 스팀 밀크로 하트를 그리는 매크로 푸시인. 크라프트 컵 슬리브에 읽을 수 있는 berryon.ai가 프레임에 있다. 붓기, 크레마, 슬리브를 확인한다.",
  },
  "happy-horse-ferry-deck": {
    en: "Berryon-generated happy-horse text-to-video, 8s, 16:9. A slow pan across an open ferry deck in a harbor breeze. The frame includes readable berryon.ai stenciled on an orange life ring. Check the stencil, the wind on the jacket, and the wake.",
    "zh-CN":
      "Berryon 生成的 happy-horse 文生视频，8 秒，16:9。港口微风里，镜头缓缓扫过轮渡甲板。画面包含可读的 berryon.ai，镂印在橙色救生圈上。检查镂字、风吹外套和尾浪。",
    ja: "Berryon が生成した happy-horse テキスト動画、8 秒、16:9。港の風の中、フェリー甲板をゆっくりパンする。オレンジの救命浮輪に読める berryon.ai が写る。ステンシル、ジャケットの風、航跡を確認する。",
    ko: "Berryon이 생성한 happy-horse 텍스트 투 비디오, 8초, 16:9. 항구 바람 속에서 페리 갑판을 천천히 팬한다. 주황 구명환에 읽을 수 있는 berryon.ai가 프레임에 있다. 스텐실, 재킷의 바람, 물결을 확인한다.",
  },
};

/** Placed before the peach orbit and garden robot. */
export const happyHorseLeadExamples: RawModelProfileExample[] = [
  {
    id: "happy-horse-market-lanterns",
    slug: "happy-horse",
    modelId: "happy-horse",
    kind: "video",
    src: "/model-profiles/happy-horse-market-lanterns.mp4",
    poster: "/model-profiles/happy-horse-market-lanterns-poster.webp",
    title: {
      en: "Market lanterns",
      "zh-CN": "夜市灯笼",
      ja: "夜市の提灯",
      ko: "야시장 등롱",
    },
    prompt:
      "One continuous handheld push through a rainy night wet-market street lined with warm paper lanterns and busy food stalls. Steam rises from a noodle cart, puddles reflect lantern light, vendors move naturally in soft focus. A hanging red paper lantern in the mid-ground clearly shows the readable lowercase text berryon.ai painted in dark ink. Camera slowly advances at chest height between stalls, keeping berryon.ai readable. Photoreal night market, ambient chatter and rain. No serum bottles, no other logos, no watermark.",
    aspectRatio: "16:9",
    duration: 6,
    hasAudio: true,
    resolution: "720p",
  },
  {
    id: "happy-horse-skate-park",
    slug: "happy-horse",
    modelId: "happy-horse",
    kind: "video",
    src: "/model-profiles/happy-horse-skate-park.mp4",
    poster: "/model-profiles/happy-horse-skate-park-poster.webp",
    title: {
      en: "Skate park",
      "zh-CN": "滑板场",
      ja: "スケートパーク",
      ko: "스케이트장",
    },
    prompt:
      "One continuous tracking shot at a concrete skatepark in golden hour. A young skater in a plain charcoal hoodie ollies a low ledge then rolls toward camera, readable footwork and board physics. The underside of a parked skateboard on the coping shows a clear grip-tape stencil with the readable lowercase text berryon.ai. Warm low sun, long shadows, light dust in the air. Camera stays low and follows smoothly, keeping berryon.ai readable when the parked board is in frame. Photoreal. No clothing logos, no serum bottles, no watermark.",
    aspectRatio: "16:9",
    duration: 7,
    hasAudio: true,
    resolution: "720p",
  },
  {
    id: "happy-horse-espresso-crema",
    slug: "happy-horse",
    modelId: "happy-horse",
    kind: "video",
    src: "/model-profiles/happy-horse-espresso-crema.mp4",
    poster: "/model-profiles/happy-horse-espresso-crema-poster.webp",
    title: {
      en: "Espresso crema",
      "zh-CN": "意式奶泡",
      ja: "エスプレッソのクレマ",
      ko: "에스프레소 크레마",
    },
    prompt:
      "Macro commercial food shot in a bright cafe: a barista pours steamed milk into a double espresso, forming a clean heart latte art with thick golden crema. A kraft paper cup sleeve beside the cup is stamped with the readable lowercase text berryon.ai. Continuous gentle push-in under warm side light, steam curls, milk microfoam texture visible, berryon.ai stays readable. Photoreal. No skincare bottles, no serum, no other logos, no watermark.",
    aspectRatio: "16:9",
    duration: 5,
    hasAudio: true,
    resolution: "720p",
  },
  {
    id: "happy-horse-ferry-deck",
    slug: "happy-horse",
    modelId: "happy-horse",
    kind: "video",
    src: "/model-profiles/happy-horse-ferry-deck.mp4",
    poster: "/model-profiles/happy-horse-ferry-deck-poster.webp",
    title: {
      en: "Ferry deck",
      "zh-CN": "轮渡甲板",
      ja: "フェリー甲板",
      ko: "페리 갑판",
    },
    prompt:
      "One continuous medium-wide shot on an open ferry deck crossing a harbor at late afternoon. Wind moves hair and jacket fabric of a passenger leaning on the rail; distant skyline and other boats soft in the haze. An orange life ring mounted on a white bulkhead is stenciled with the readable lowercase text berryon.ai. Camera slowly pans from the life ring across the rail to the water wake, keeping berryon.ai readable early in the move. Photoreal travel film, natural wind and water sound. No other logos, no serum bottles, no watermark.",
    aspectRatio: "16:9",
    duration: 8,
    hasAudio: true,
    resolution: "720p",
  },
];
