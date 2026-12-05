import type { MarketingLocale } from "../../lib/i18n";
import type { ModelProfileExample } from "./examples";

type RawModelProfileExample = Omit<ModelProfileExample, "observation">;

export const kling30ExampleObservations: Record<string, Record<MarketingLocale, string>> = {
  "kling-3-0-court-crossover": {
    en: "Berryon kling-v3-pro text-to-video, 6s, 16:9. A handheld follow of an indoor crossover and drive. Check footwork, the ball bounce, and that the player stays one person.",
    "zh-CN":
      "Berryon kling-v3-pro 文生视频，6 秒，16:9。室内球场手持跟拍交叉步后突破。检查脚步、球的弹跳，以及球员是否始终是同一个人。",
    ja: "Berryon の kling-v3-pro テキスト動画、6 秒、16:9。室内コートを手持ちで追い、クロスオーバーからドライブする。足さばき、ボールの弾み、選手が一人のままかを確認する。",
    ko: "Berryon kling-v3-pro 텍스트 투 비디오, 6초, 16:9. 실내 코트를 핸드헬드로 따라가며 크로스오버 후 돌파한다. 발놀림, 공 바운스, 선수가 한 사람으로 유지되는지를 확인한다.",
  },
  "kling-3-0-scooter-orbit": {
    en: "Berryon kling-v3-pro text-to-video, 7s, 16:9. The camera arcs around a parked scooter at a rainy night market, with no rider. Check the orbit, wet asphalt, and mirror highlights.",
    "zh-CN":
      "Berryon kling-v3-pro 文生视频，7 秒，16:9。雨夜市集里镜头环绕停着的滑板车，没有骑手。检查环绕、湿地沥青和后视镜高光。",
    ja: "Berryon の kling-v3-pro テキスト動画、7 秒、16:9。雨の夜市で止めたスクーターをカメラが回り、ライダーはいない。周回、濡れた路面、ミラーのハイライトを確認する。",
    ko: "Berryon kling-v3-pro 텍스트 투 비디오, 7초, 16:9. 비 오는 야시장에 세워 둔 스쿠터를 카메라가 돌고, 탑승자는 없다. 오빗, 젖은 아스팔트, 거울 하이라이트를 확인한다.",
  },
  "kling-3-0-citrus-spray": {
    en: "Berryon kling-v3-pro text-to-video, 5s, 16:9. A push-in on orange juice spraying from a squeezed half into a chilled glass. Check droplets, pulp, and condensation on the glass.",
    "zh-CN":
      "Berryon kling-v3-pro 文生视频，5 秒，16:9。推进镜头里，切开的橙子把汁液喷进冰镇玻璃杯。检查液滴、果肉和杯壁水珠。",
    ja: "Berryon の kling-v3-pro テキスト動画、5 秒、16:9。半分のオレンジを絞り、果汁が冷えたグラスへ飛ぶ寄り。飛沫、果肉、グラスの結露を確認する。",
    ko: "Berryon kling-v3-pro 텍스트 투 비디오, 5초, 16:9. 반으로 자른 오렌지를 짜 주스가 차가운 잔으로 튀는 푸시인. 방울, 과육, 잔의 결로를 확인한다.",
  },
  "kling-3-0-ridge-hiker": {
    en: "Berryon kling-v3-pro text-to-video, 6s, 16:9. A slow crane-up over a misty ridge as a distant red-jacket hiker walks the path. Check scale and whether the figure stays consistent.",
    "zh-CN":
      "Berryon kling-v3-pro 文生视频，6 秒，16:9。雾气山脊缓缓升起，远处红外套徒步者沿路走来。检查比例，以及人物是否保持一致。",
    ja: "Berryon の kling-v3-pro テキスト動画、6 秒、16:9。霧の尾根をゆっくりクレーンアップし、赤いジャケットの小さなハイカーが道を歩く。スケールと人物の一貫性を確認する。",
    ko: "Berryon kling-v3-pro 텍스트 투 비디오, 6초, 16:9. 안개 낀 능선을 천천히 크레인 업하고, 빨간 재킷의 작은 하이커가 길을 걷는다. 스케일과 인물의 일관성을 확인한다.",
  },
  "kling-3-0-motion": {
    en: "A low tracking view follows a red paper boat as rainwater turns it past cobblestones and window reflections ripple; verify boat identity and water physics.",
    "zh-CN": "低机位跟随红纸船在雨水和鹅卵石间转弯，商店倒影随水波动；仍需复核纸船身份与水体物理。",
    ja: "低い追跡視点で赤い紙船が雨水と石畳を進み、店の反射が揺れる；船の同一性と水の物理は要確認。",
    ko: "낮은 추적 시점에서 빨간 종이배가 빗물과 자갈을 지나고 상점 반사가 흔들린다; 배의 동일성과 물리 효과는 확인해야 한다.",
  },
  "kling-3-0-kite": {
    en: "The red paper kite and ribbon remain visible against the cracked salt flat while the camera tracks laterally; verify the ribbon geometry and ground shadows stay continuous.",
    "zh-CN":
      "红色纸鸢与飘带在龟裂盐湖上保持清楚，镜头同步横向跟拍；仍需复核飘带形状和地面阴影的连续性。",
    ja: "赤い紙凧と尾がひび割れた塩原で見え続け、カメラが横に追う；尾の形と地面の影の連続性は要確認。",
    ko: "붉은 종이연과 꼬리가 갈라진 소금 평원 위에서 유지되고 카메라가 옆으로 추적한다; 꼬리 형태와 지면 그림자의 연속성을 확인해야 한다.",
  },
};

/** Placed before the Seedance latte example. */
export const kling30LeadExamples: RawModelProfileExample[] = [
  {
    id: "kling-3-0-court-crossover",
    slug: "kling-3-0",
    modelId: "kling-v3-pro",
    kind: "video",
    src: "/model-profiles/kling-3-0-court-crossover.mp4",
    poster: "/model-profiles/kling-3-0-court-crossover-poster.webp",
    title: {
      en: "Indoor court crossover",
      "zh-CN": "室内球场交叉步",
      ja: "室内コートのクロスオーバー",
      ko: "실내 코트 크로스오버",
    },
    prompt:
      "One continuous medium-wide shot inside a brightly lit indoor basketball court. A young athlete in a cobalt practice jersey dribbles a orange basketball, then executes a sharp crossover and drives past a cone. Readable footwork, ball bounce physics, sneakers squeaking lightly on polished wood. Steady handheld follow-cam at chest height, natural gym fluorescent plus high windows, no cuts, no text, no logos, no brand marks on clothing or ball.",
    aspectRatio: "16:9",
    duration: 6,
    hasAudio: false,
    resolution: "1080p",
  },
  {
    id: "kling-3-0-scooter-orbit",
    slug: "kling-3-0",
    modelId: "kling-v3-pro",
    kind: "video",
    src: "/model-profiles/kling-3-0-scooter-orbit.mp4",
    poster: "/model-profiles/kling-3-0-scooter-orbit-poster.webp",
    title: {
      en: "Night-market scooter orbit",
      "zh-CN": "夜市滑板车环绕",
      ja: "夜市のスクーター周回",
      ko: "야시장 스쿠터 오빗",
    },
    prompt:
      "A cinematic orbiting camera move around a matte black motor scooter parked at a rainy night market. Neon signs blur in the background, wet asphalt reflections, steam from a food stall. The camera slowly arcs from three-quarter rear to three-quarter front while raindrops bead on the chrome mirrors. Photoreal, continuous single take, shallow depth of field, no rider in frame, no paper objects, no text, no logos, no skincare bottles.",
    aspectRatio: "16:9",
    duration: 7,
    hasAudio: false,
    resolution: "1080p",
  },
  {
    id: "kling-3-0-citrus-spray",
    slug: "kling-3-0",
    modelId: "kling-v3-pro",
    kind: "video",
    src: "/model-profiles/kling-3-0-citrus-spray.mp4",
    poster: "/model-profiles/kling-3-0-citrus-spray-poster.webp",
    title: {
      en: "Citrus juice spray",
      "zh-CN": "柑橘汁喷溅",
      ja: "柑橘ジュースの飛沫",
      ko: "시트러스 주스 분사",
    },
    prompt:
      "Macro commercial product shot: a chilled clear glass of fresh orange juice on a sunlit marble counter. A bright orange half is squeezed just above the rim so juice sprays and droplets hang in slow motion, pulp visible, condensation on the glass. Smooth premium beauty-light push-in, continuous take, photoreal food photography, no bottles of serum, no droppers, no text, no logos, no brand names.",
    aspectRatio: "16:9",
    duration: 5,
    hasAudio: false,
    resolution: "1080p",
  },
  {
    id: "kling-3-0-ridge-hiker",
    slug: "kling-3-0",
    modelId: "kling-v3-pro",
    kind: "video",
    src: "/model-profiles/kling-3-0-ridge-hiker.mp4",
    poster: "/model-profiles/kling-3-0-ridge-hiker-poster.webp",
    title: {
      en: "Alpine ridge with a distant hiker",
      "zh-CN": "高山山脊上的远处徒步者",
      ja: "高山の尾根と遠くのハイカー",
      ko: "고산 능선의 먼 하이커",
    },
    prompt:
      "Wide landscape shot of a misty alpine ridge at golden hour. A small distant hiker in a red jacket walks along the rocky path toward camera, tiny against vast peaks and low clouds. Slow gentle crane-up revealing more valley below. Natural wind in grass, continuous cinematic take, photoreal travel film, no logos, no text overlays, no paper crafts, no product bottles.",
    aspectRatio: "16:9",
    duration: 6,
    hasAudio: false,
    resolution: "1080p",
  },
  {
    id: "kling-3-0-motion",
    slug: "kling-3-0",
    modelId: "kling-v3-pro",
    kind: "video",
    src: "/model-profiles/kling-3-0-motion.mp4",
    title: {
      en: "Track a paper boat through rainwater",
      "zh-CN": "跟拍雨水中的纸船",
      ja: "雨水を進む紙の船を追う",
      ko: "빗물 위 종이배 따라가기",
    },
    prompt:
      "One continuous low-angle tracking shot following a small red origami paper boat drifting along a shallow rain-filled cobblestone gutter. The boat turns gently as water flows around stones, reflections of warm shop windows ripple on the water. Believable water physics and paper folds, cinematic dusk lighting. Quiet rain ambience, no speech, no text, no cuts.",
    aspectRatio: "16:9",
    poster: "/model-profiles/kling-3-0-motion-poster.webp",
    duration: 5,
    hasAudio: false,
    resolution: "1080p",
  },
];

/** Placed after the terrarium example. */
export const kling30KiteExamples: RawModelProfileExample[] = [
  {
    id: "kling-3-0-kite",
    slug: "kling-3-0",
    modelId: "kling-v3-pro",
    kind: "video",
    src: "/model-profiles/kling-3-0-pro-kite-new.mp4",
    poster: "/model-profiles/kling-3-0-pro-kite-new-poster.png",
    title: {
      en: "Track a kite across a salt flat",
      "zh-CN": "跟拍盐湖上的纸鸢",
      ja: "塩原を走る凧を追う",
      ko: "소금 평원의 연 추적",
    },
    prompt:
      "A dramatic wide shot of a red paper kite racing above a windswept salt flat at golden hour, graceful camera tracking, crisp shadows, no text, no logos.",
    aspectRatio: "16:9",
    duration: 4,
    hasAudio: false,
    resolution: "1080p",
  },
];
