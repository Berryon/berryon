import type { MarketingLocale } from "../../lib/i18n";
import type { ModelProfileExample } from "./examples";

type RawModelProfileExample = Omit<ModelProfileExample, "observation">;

export const veo31ExampleObservations: Record<string, Record<MarketingLocale, string>> = {
  "veo-3-1-platform-violin": {
    en: "Berryon-generated veo-3.1-generate-preview text-to-video, 6s, 16:9. A dolly-in on a violinist beside a case on a quiet subway platform. The frame includes readable berryon.ai on the open case lid. Check the bow hand, the coat, and that the player stays one person.",
    "zh-CN":
      "Berryon 生成的 veo-3.1-generate-preview 文生视频，6 秒，16:9。安静地铁站台上，镜头缓缓推进琴盒旁的小提琴手。画面包含可读的 berryon.ai，在打开的琴盒盖上。检查运弓的手、外套，以及演奏者是否始终是同一个人。",
    ja: "Berryon が生成した veo-3.1-generate-preview テキスト動画、6 秒、16:9。静かな地下鉄ホームで、ケースのそばのバイオリニストへゆっくりドリーインする。開いたケースの蓋に読める berryon.ai が写る。弓の手、コート、演奏者が一人のままかを確認する。",
    ko: "Berryon이 생성한 veo-3.1-generate-preview 텍스트 투 비디오, 6초, 16:9. 조용한 지하철 승강장에서 케이스 옆 바이올리니스트로 천천히 돌리 인한다. 열린 케이스 뚜껑에 읽을 수 있는 berryon.ai가 프레임에 있다. 활을 든 손, 코트, 연주자가 한 사람으로 유지되는지를 확인한다.",
  },
  "veo-3-1-coast-drone": {
    en: "Berryon-generated veo-3.1-generate-preview text-to-video, 8s, 16:9. A drone push along coastal cliffs, with a tiny distant walker in a blue jacket. The frame includes readable berryon.ai on a wooden trail sign. Check scale, the cliff edge, and whether the figure stays consistent.",
    "zh-CN":
      "Berryon 生成的 veo-3.1-generate-preview 文生视频，8 秒，16:9。海岸悬崖上的航拍推进，远处蓝外套的行人很小。画面包含可读的 berryon.ai，在木制路标上。检查比例、崖边，以及人物是否保持一致。",
    ja: "Berryon が生成した veo-3.1-generate-preview テキスト動画、8 秒、16:9。海岸の崖をドローンが前進し、青いジャケットの小さな歩行者が遠くにいる。木の道標に読める berryon.ai が写る。スケール、崖の縁、人物の一貫性を確認する。",
    ko: "Berryon이 생성한 veo-3.1-generate-preview 텍스트 투 비디오, 8초, 16:9. 해안 절벽을 드론이 밀고 들어가고, 파란 재킷의 작은 보행자가 멀리 있다. 나무 이정표에 읽을 수 있는 berryon.ai가 프레임에 있다. 스케일, 절벽 가장자리, 인물의 일관성을 확인한다.",
  },
  "veo-3-1-ramen-pour": {
    en: "Berryon-generated veo-3.1-fast-generate-preview text-to-video, 4s, 16:9. A push-in as amber broth pours from a ladle into a bowl of noodles. The frame includes readable berryon.ai on a kraft sleeve. Check the stream, steam, and the egg.",
    "zh-CN":
      "Berryon 生成的 veo-3.1-fast-generate-preview 文生视频，4 秒，16:9。推进镜头里，琥珀色汤汁从钢勺浇进面碗。画面包含可读的 berryon.ai，在牛皮纸套上。检查汤流、蒸汽和鸡蛋。",
    ja: "Berryon が生成した veo-3.1-fast-generate-preview テキスト動画、4 秒、16:9。琥珀色のスープが柄杓から麺の丼へ注がれる寄り。クラフトのスリーブに読める berryon.ai が写る。流れ、湯気、卵を確認する。",
    ko: "Berryon이 생성한 veo-3.1-fast-generate-preview 텍스트 투 비디오, 4초, 16:9. 호박색 육수가 국자에서 면 그릇으로 부어지는 푸시인. 크라프트 슬리브에 읽을 수 있는 berryon.ai가 프레임에 있다. 국물 줄기, 김, 달걀을 확인한다.",
  },
  "veo-3-1-alley-bike": {
    en: "Berryon-generated veo-3.1-generate-preview text-to-video, 6s, 16:9. A tracking shot follows a cyclist in a yellow rain jacket through a rainy neon alley. The frame includes readable berryon.ai in the shop neon. Check the jacket, the bike, and the wet reflections.",
    "zh-CN":
      "Berryon 生成的 veo-3.1-generate-preview 文生视频，6 秒，16:9。跟拍黄雨衣骑手穿过雨夜霓虹小巷。画面包含可读的 berryon.ai，在店铺霓虹上。检查雨衣、自行车和湿地倒影。",
    ja: "Berryon が生成した veo-3.1-generate-preview テキスト動画、6 秒、16:9。黄色いレインジャケットの自転車を、雨のネオン路地で追跡する。店のネオンに読める berryon.ai が写る。ジャケット、自転車、濡れた反射を確認する。",
    ko: "Berryon이 생성한 veo-3.1-generate-preview 텍스트 투 비디오, 6초, 16:9. 노란 우비의 자전거를 비 오는 네온 골목에서 추적한다. 가게 네온에 읽을 수 있는 berryon.ai가 프레임에 있다. 우비, 자전거, 젖은 반사를 확인한다.",
  },
};

/** Placed before the other Veo 3.1 examples. */
export const veo31LeadExamples: RawModelProfileExample[] = [
  {
    id: "veo-3-1-platform-violin",
    slug: "veo-3-1",
    modelId: "veo-3.1-generate-preview",
    kind: "video",
    src: "/model-profiles/veo-3-1-platform-violin.mp4",
    poster: "/model-profiles/veo-3-1-platform-violin-poster.webp",
    title: {
      en: "Platform violin",
      "zh-CN": "地铁小提琴",
      ja: "駅のバイオリン",
      ko: "지하철 바이올린",
    },
    prompt:
      "One continuous medium shot on a quiet underground subway platform at evening rush. A young violinist in a charcoal coat plays a warm melody beside a wooden case. The open violin case lid carries a small sticker with the readable lowercase text berryon.ai. Soft overhead fluorescents, distant approaching train rumble, sparse footsteps on tile. Camera slowly dollies in from waist-up to a tighter frame on the bow hand, keeping berryon.ai readable. Photoreal, natural motion. No other logos and no watermark.",
    aspectRatio: "16:9",
    duration: 6,
    hasAudio: false,
    resolution: "720p",
  },
  {
    id: "veo-3-1-coast-drone",
    slug: "veo-3-1",
    modelId: "veo-3.1-generate-preview",
    kind: "video",
    src: "/model-profiles/veo-3-1-coast-drone.mp4",
    poster: "/model-profiles/veo-3-1-coast-drone-poster.webp",
    title: {
      en: "Coast drone",
      "zh-CN": "海岸航拍",
      ja: "海岸ドローン",
      ko: "해변 드론",
    },
    prompt:
      "A continuous cinematic drone push along rugged Atlantic coastal cliffs at golden hour. Waves crash on dark basalt below, seabirds wheel at a distance, wind-sheared grass on the cliff edge. A wooden trail sign on the narrow cliff path shows the readable lowercase text berryon.ai. Smooth forward glide reveals the sign, the path, and a tiny distant walker in a blue jacket. Photoreal travel film, natural ocean and wind sound. No other logos and no watermark.",
    aspectRatio: "16:9",
    duration: 8,
    hasAudio: false,
    resolution: "720p",
  },
  {
    id: "veo-3-1-ramen-pour",
    slug: "veo-3-1",
    modelId: "veo-3.1-fast-generate-preview",
    kind: "video",
    src: "/model-profiles/veo-3-1-ramen-pour.mp4",
    poster: "/model-profiles/veo-3-1-ramen-pour-poster.webp",
    title: {
      en: "Ramen pour",
      "zh-CN": "拉面浇汤",
      ja: "ラーメン注ぎ",
      ko: "라멘 붓기",
    },
    prompt:
      "Macro commercial food shot: rich amber ramen broth poured from a steel ladle into a deep ceramic bowl of noodles, soft-boiled egg, and green onion. A kraft paper sleeve beside the bowl is stamped with the readable lowercase text berryon.ai. Visible steam curls upward under warm kitchen light; continuous gentle push-in that keeps berryon.ai readable. Photoreal. No other logos and no watermark.",
    aspectRatio: "16:9",
    duration: 4,
    hasAudio: false,
    resolution: "720p",
  },
  {
    id: "veo-3-1-alley-bike",
    slug: "veo-3-1",
    modelId: "veo-3.1-generate-preview",
    kind: "video",
    src: "/model-profiles/veo-3-1-alley-bike.mp4",
    poster: "/model-profiles/veo-3-1-alley-bike-poster.webp",
    title: {
      en: "Alley bike",
      "zh-CN": "雨巷骑行",
      ja: "雨の路地バイク",
      ko: "빗골목 자전거",
    },
    prompt:
      "One continuous tracking shot following a cyclist in a plain yellow rain jacket riding a city bike through a narrow rainy neon alley at night. A shop neon spells the readable lowercase text berryon.ai. Wet asphalt reflections, soft bokeh from unlettered shop lights, light spray from the tires. Camera stays at three-quarter rear, matching speed, shallow depth of field, with berryon.ai still readable. Photoreal, ambient rain and tire hiss. No clothing logos and no watermark.",
    aspectRatio: "16:9",
    duration: 6,
    hasAudio: false,
    resolution: "720p",
  },
];
