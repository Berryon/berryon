import type { MarketingLocale } from "../lib/i18n";

type SceneCopy = { title: string; note: string };

type DreamcoreExample = {
  beforeSrc: string;
  afterSrc: string;
  aspectRatio: string;
  copy: Record<MarketingLocale, SceneCopy>;
};

/**
 * Retro-film dreamcore pairs: an ordinary photo, a faded 35mm pastel grade, and one impossible
 * element treated as normal. Sources and provenance: docs/marketing/2026-11-27-dreamcore-film-examples.md.
 */
export const dreamcoreExamples: readonly DreamcoreExample[] = [
  {
    beforeSrc: "/design-tools/dreamcore-film-flower-field-source.webp",
    afterSrc: "/design-tools/dreamcore-film-flower-field-result.webp",
    aspectRatio: "5 / 3",
    copy: {
      en: {
        title: "A bed left in the flower field",
        note: "The same girl and pose; a made bed now stands in the field behind her, graded like an old film print.",
      },
      "zh-CN": {
        title: "花田里多了一张床",
        note: "人物和姿态不变，身后的花田里摆着一张铺好的床，整体是褪色胶片的色调。",
      },
      ja: {
        title: "花畑に置かれたベッド",
        note: "同じ人物とポーズのまま、背後の花畑に整えられたベッドがあり、古いフィルム写真の色になります。",
      },
      ko: {
        title: "꽃밭에 놓인 침대",
        note: "같은 인물과 자세는 그대로, 뒤쪽 꽃밭에 정돈된 침대가 놓이고 오래된 필름 사진 색감이 됩니다.",
      },
    },
  },
  {
    beforeSrc: "/design-tools/dreamcore-film-classroom-source.webp",
    afterSrc: "/design-tools/dreamcore-film-classroom-result.webp",
    aspectRatio: "3 / 2",
    copy: {
      en: {
        title: "A classroom filled with still water",
        note: "Desks, blackboard, and windows stay in place while calm water fills the room up to the desk legs.",
      },
      "zh-CN": {
        title: "被水漫过的教室",
        note: "课桌、黑板和窗户都在原处，平静的清水漫到桌腿，倒映着窗光。",
      },
      ja: {
        title: "水に満たされた教室",
        note: "机、黒板、窓はそのままに、静かな水が机の脚まで満ちて窓を映します。",
      },
      ko: {
        title: "물이 차오른 교실",
        note: "책상과 칠판, 창문은 그대로 두고 잔잔한 물이 책상 다리까지 차올라 창을 비춥니다.",
      },
    },
  },
  {
    beforeSrc: "/design-tools/dreamcore-film-wheat-field-source.webp",
    afterSrc: "/design-tools/dreamcore-film-wheat-field-result.webp",
    aspectRatio: "3 / 2",
    copy: {
      en: {
        title: "A moon too close to the wheat",
        note: "The walking figure and the field stay; a huge pale moon hangs low in a pink evening sky.",
      },
      "zh-CN": {
        title: "离麦田太近的月亮",
        note: "人物和麦田保持不变，粉色傍晚的天空里低低挂着一轮巨大的月亮。",
      },
      ja: {
        title: "麦畑に近すぎる月",
        note: "歩く人物と麦畑はそのまま、ピンクの夕空に大きな月が低く浮かびます。",
      },
      ko: {
        title: "밀밭에 너무 가까운 달",
        note: "걷는 인물과 밀밭은 그대로, 분홍빛 저녁 하늘에 커다란 달이 낮게 떠 있습니다.",
      },
    },
  },
  {
    beforeSrc: "/design-tools/dreamcore-pool-source.webp",
    afterSrc: "/design-tools/dreamcore-film-pool-result.webp",
    aspectRatio: "3 / 2",
    copy: {
      en: {
        title: "A pool filled with clouds",
        note: "The slides and tiles keep their shape; soft pink clouds fill the basin instead of water.",
      },
      "zh-CN": {
        title: "装满云的泳池",
        note: "滑梯和瓷砖保持原样，池子里盛的不是水，而是柔软的粉色云朵。",
      },
      ja: {
        title: "雲で満たされたプール",
        note: "滑り台とタイルはそのまま、水の代わりに柔らかなピンクの雲がプールを満たします。",
      },
      ko: {
        title: "구름으로 채운 수영장",
        note: "미끄럼틀과 타일은 그대로, 물 대신 부드러운 분홍 구름이 수영장을 채웁니다.",
      },
    },
  },
  {
    beforeSrc: "/design-tools/dreamcore-playground-source.webp",
    afterSrc: "/design-tools/dreamcore-film-playground-result.webp",
    aspectRatio: "3 / 2",
    copy: {
      en: {
        title: "A ladder out of the playground",
        note: "Swings, sand, and the apartment blocks stay readable; a tall ladder rises from the sandbox into the sky.",
      },
      "zh-CN": {
        title: "通向天空的梯子",
        note: "秋千、沙地和住宅楼都还认得出来，一架高梯从沙坑直直伸进天空。",
      },
      ja: {
        title: "遊び場から空へ続くはしご",
        note: "ブランコ、砂場、団地は見分けられたまま、砂場から高いはしごが空へ伸びます。",
      },
      ko: {
        title: "놀이터에서 하늘로 이어진 사다리",
        note: "그네와 모래, 아파트는 알아볼 수 있고, 모래밭에서 높은 사다리가 하늘로 뻗어 있습니다.",
      },
    },
  },
  {
    beforeSrc: "/design-tools/dreamcore-film-kitchen-source.webp",
    afterSrc: "/design-tools/dreamcore-film-kitchen-result.webp",
    aspectRatio: "3 / 2",
    copy: {
      en: {
        title: "A cloud resting in the kitchen",
        note: "The cabinets, fridge, and flowers stay; a soft cloud floats above the counter in warm afternoon light.",
      },
      "zh-CN": {
        title: "停在厨房里的云",
        note: "橱柜、冰箱和花都在，一朵柔软的云浮在台面上方，光线是温暖的午后。",
      },
      ja: {
        title: "台所に浮かぶ雲",
        note: "戸棚、冷蔵庫、花はそのまま、柔らかな雲が午後の光の中でカウンターの上に浮かびます。",
      },
      ko: {
        title: "부엌에 머문 구름",
        note: "찬장과 냉장고, 꽃은 그대로, 따뜻한 오후 빛 속에 부드러운 구름이 조리대 위에 떠 있습니다.",
      },
    },
  },
  {
    beforeSrc: "/design-tools/dreamcore-film-blossom-street-source.webp",
    afterSrc: "/design-tools/dreamcore-film-blossom-street-result.webp",
    aspectRatio: "3 / 2",
    copy: {
      en: {
        title: "A street that keeps going up",
        note: "Blossoms, poles, and parked cars stay; far down the road, the street curves up into the sky.",
      },
      "zh-CN": {
        title: "一直往天上延伸的街道",
        note: "樱花、电线杆和停着的车都在，街道远处慢慢弯起，延伸进天空。",
      },
      ja: {
        title: "空へ続いていく道",
        note: "桜、電柱、止まった車はそのまま、道の先がゆるやかに空へ曲がっていきます。",
      },
      ko: {
        title: "하늘로 이어지는 거리",
        note: "벚꽃과 전봇대, 주차된 차는 그대로, 길 끝이 천천히 하늘로 휘어 올라갑니다.",
      },
    },
  },
  {
    beforeSrc: "/design-tools/dreamcore-film-laundromat-source.webp",
    afterSrc: "/design-tools/dreamcore-film-laundromat-result.webp",
    aspectRatio: "3 / 4",
    copy: {
      en: {
        title: "Clouds on the laundromat floor",
        note: "The washers and white tiles stay; low clouds drift across the floor under a pink fluorescent glow.",
      },
      "zh-CN": {
        title: "洗衣店地上的云",
        note: "洗衣机和白瓷砖保持原样，低低的云漫过地面，日光灯变成粉色的光。",
      },
      ja: {
        title: "コインランドリーの床の雲",
        note: "洗濯機と白いタイルはそのまま、ピンクがかった光の下で低い雲が床を漂います。",
      },
      ko: {
        title: "빨래방 바닥의 구름",
        note: "세탁기와 흰 타일은 그대로, 분홍빛 조명 아래 낮은 구름이 바닥을 떠다닙니다.",
      },
    },
  },
  {
    beforeSrc: "/design-tools/dreamcore-residential-source.webp",
    afterSrc: "/design-tools/dreamcore-film-residential-result.webp",
    aspectRatio: "3 / 2",
    copy: {
      en: {
        title: "Stairs from a balcony to the sky",
        note: "Window cages, laundry, and the blue stripe stay; a white staircase climbs from one balcony into the clouds.",
      },
      "zh-CN": {
        title: "从阳台通向天空的楼梯",
        note: "窗栏、晾晒的衣服和蓝色条纹都在，一道白色楼梯从阳台爬进云里。",
      },
      ja: {
        title: "ベランダから空への階段",
        note: "窓の柵、洗濯物、青い線はそのまま、白い階段がベランダから雲へ上っていきます。",
      },
      ko: {
        title: "베란다에서 하늘로 오르는 계단",
        note: "창문 난간과 빨래, 파란 줄은 그대로, 하얀 계단이 베란다에서 구름 속으로 이어집니다.",
      },
    },
  },
  {
    beforeSrc: "/design-tools/dreamcore-corridor-source.webp",
    afterSrc: "/design-tools/dreamcore-film-corridor-result.webp",
    aspectRatio: "3 / 2",
    copy: {
      en: {
        title: "A corridor that became a pool",
        note: "The glass, rails, and vanishing point stay; still water covers the floor and reflects pink clouds.",
      },
      "zh-CN": {
        title: "变成水面的走廊",
        note: "玻璃、栏杆和消失点都在原处，地面被静水覆盖，倒映着粉色的云。",
      },
      ja: {
        title: "水面になった通路",
        note: "ガラス、手すり、消失点はそのまま、床を静かな水が覆いピンクの雲を映します。",
      },
      ko: {
        title: "물이 된 복도",
        note: "유리와 난간, 소실점은 그대로, 잔잔한 물이 바닥을 덮고 분홍 구름을 비춥니다.",
      },
    },
  },
  {
    beforeSrc: "/design-tools/dreamcore-source.webp",
    afterSrc: "/design-tools/dreamcore-film-lily-result.webp",
    aspectRatio: "3 / 2",
    copy: {
      en: {
        title: "The moon in a lily pond",
        note: "The lilies and pads stay where they were; a pale moon rests in the water under a pastel sky reflection.",
      },
      "zh-CN": {
        title: "落进睡莲池的月亮",
        note: "睡莲和叶片都在原处，一轮淡色的月亮静静浮在倒映粉色天空的水面上。",
      },
      ja: {
        title: "睡蓮の池に降りた月",
        note: "睡蓮と葉はそのまま、パステルの空を映す水面に淡い月が浮かびます。",
      },
      ko: {
        title: "수련 연못에 내려앉은 달",
        note: "수련과 잎은 그대로, 파스텔 하늘이 비친 수면 위에 옅은 달이 떠 있습니다.",
      },
    },
  },
  {
    beforeSrc: "/design-tools/dreamcore-hallway-source.webp",
    afterSrc: "/design-tools/dreamcore-film-hallway-result.webp",
    aspectRatio: "1 / 2",
    copy: {
      en: {
        title: "A hallway that ends in sky",
        note: "Carpet and ceiling lights stay; the far door opens onto a bright, cloud-filled sky.",
      },
      "zh-CN": {
        title: "尽头是天空的走廊",
        note: "地毯和顶灯都在，走廊尽头的门外是一片明亮的云天。",
      },
      ja: {
        title: "突き当たりが空の廊下",
        note: "絨毯と天井の灯りはそのまま、奥の扉の先に明るい雲の空が開けます。",
      },
      ko: {
        title: "끝이 하늘인 복도",
        note: "카펫과 천장 조명은 그대로, 끝의 문 너머로 밝은 구름 하늘이 열립니다.",
      },
    },
  },
];

type DreamcoreVideo = {
  id: string;
  src: string;
  poster: string;
  width: number;
  height: number;
  title: Record<MarketingLocale, string>;
};

/** Silent 5s Seedance 2.0 clips animated from the published stills above (first frame, 720p). */
export const dreamcoreVideoExamples: readonly DreamcoreVideo[] = (
  [
    ["flower-field", 0],
    ["pool", 3],
    ["classroom", 1],
    ["wheat-field", 2],
  ] as const
).map(([id, exampleIndex]) => {
  const example = dreamcoreExamples[exampleIndex];
  if (!example?.afterSrc.includes(id)) throw new Error(`Dreamcore video ${id} has no still`);
  return {
    id,
    src: `/design-tools/dreamcore-film-${id}.mp4`,
    poster: `/design-tools/dreamcore-film-${id}-poster.webp`,
    width: 1280,
    height: 720,
    title: {
      en: example.copy.en.title,
      "zh-CN": example.copy["zh-CN"].title,
      ja: example.copy.ja.title,
      ko: example.copy.ko.title,
    },
  };
});

export const dreamcoreVideoCopy: Record<
  MarketingLocale,
  { title: string; body: string; spec: string; link: string }
> = {
  en: {
    title: "Dreamcore in motion",
    body: "These clips start from the results above and were animated with Seedance 2.0 in Berryon's AI video generator. This page makes images; take a result into the video generator to animate it.",
    spec: "Seedance 2.0 · 5s · 16:9 · silent",
    link: "Open the AI video generator",
  },
  "zh-CN": {
    title: "会动的梦核",
    body: "这些短片以上面的生成结果为首帧，用 Berryon AI 视频生成器里的 Seedance 2.0 制作。本页生成的是图片；想让结果动起来，可以把它带到视频生成器里。",
    spec: "Seedance 2.0 · 5 秒 · 16:9 · 无声",
    link: "打开 AI 视频生成器",
  },
  ja: {
    title: "動くドリームコア",
    body: "上の生成結果を最初のフレームにして、BerryonのAI動画生成でSeedance 2.0を使って動かしたクリップです。このページで作れるのは画像です。動かしたいときは結果を動画生成へ持っていってください。",
    spec: "Seedance 2.0 · 5秒 · 16:9 · 音声なし",
    link: "AI動画生成を開く",
  },
  ko: {
    title: "움직이는 드림코어",
    body: "위 결과를 첫 프레임으로 삼아 Berryon AI 영상 생성기의 Seedance 2.0으로 움직인 클립입니다. 이 페이지는 이미지를 만듭니다. 결과를 움직이려면 영상 생성기로 가져가세요.",
    spec: "Seedance 2.0 · 5초 · 16:9 · 무음",
    link: "AI 영상 생성기 열기",
  },
};

/** VideoObject entries for the tool page JSON-LD (one script per page). */
export function createDreamcoreVideoJsonLd(
  locale: MarketingLocale,
  assetUrl: (src: string) => string,
) {
  const copy = dreamcoreVideoCopy[locale];
  return dreamcoreVideoExamples.map((video) => ({
    "@context": "https://schema.org",
    "@type": "VideoObject",
    name: video.title[locale],
    description: `${video.title[locale]} — ${copy.spec}`,
    thumbnailUrl: assetUrl(video.poster),
    contentUrl: assetUrl(video.src),
    uploadDate: "2026-11-27",
    duration: "PT5S",
    width: video.width,
    height: video.height,
  }));
}
