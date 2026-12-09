import type { RawExampleSection } from "./tool-page-examples";

/**
 * 80s style example copy lives in its own module so the shared example registry stays under the
 * file-size limit. Type-only import keeps the dependency one-way at runtime.
 */
export const eightiesExampleSection: RawExampleSection = {
  eyebrow: {
    en: "PHOTO TO 1980s STUDIO",
    "zh-CN": "照片转 1980 年代影楼",
    ja: "写真から1980年代スタジオへ",
    ko: "사진을 1980년대 스튜디오로",
  },
  title: {
    en: "The same faces, styled for the 1980s.",
    "zh-CN": "同一张脸，换一个年代。",
    ja: "同じ顔のまま、時代だけを変える。",
    ko: "같은 얼굴, 다른 시대.",
  },
  body: {
    en: "Each pair keeps the source photo visible, then shows the generated 1980s studio portrait beside it. Solo, friends, couple and family show how far the styling can go without losing the people.",
    "zh-CN":
      "每一组都保留源照片，再并排展示生成后的 1980 年代影楼写真。单人、朋友、情侣和全家福说明造型可以走多远，而人还是那些人。",
    ja: "各例で元写真を残し、生成した1980年代のスタジオポートレートを並べます。1人、友人、カップル、家族で、人物を失わずにどこまでスタイリングできるかが分かります。",
    ko: "각 사례는 원본 사진을 유지하고 생성된 1980년대 스튜디오 인물사진을 나란히 보여줍니다. 1인, 친구, 커플, 가족으로 인물을 잃지 않고 어디까지 스타일링되는지 확인할 수 있습니다.",
  },
  beforeLabel: { en: "PHOTO", "zh-CN": "原始照片", ja: "元の写真", ko: "원본 사진" },
  afterLabel: {
    en: "1980s STUDIO",
    "zh-CN": "1980 年代影楼",
    ja: "1980年代スタジオ",
    ko: "1980년대 스튜디오",
  },
  examples: [
    {
      title: {
        en: "Portrait to mall glamour",
        "zh-CN": "人像转影楼写真",
        ja: "ポートレートをモールのグラマー写真に",
        ko: "인물 사진을 몰 글래머 스튜디오로",
      },
      note: {
        en: "The long hair, steady gaze and dark studio wall stay recognizable; the hair lifts into a feathered blow-dry and the wall becomes a dusty rose backdrop.",
        "zh-CN":
          "长发、直视镜头的目光和深色影棚墙都还认得出；头发变成蓬松的羽毛剪，墙换成藕粉色背景。",
        ja: "長い髪、まっすぐな視線、暗いスタジオの壁はそのまま。髪は羽のようなブローに、壁はダスティローズの背景に変わります。",
        ko: "긴 머리와 정면 시선, 어두운 스튜디오 벽은 그대로 알아볼 수 있습니다. 머리는 풍성한 블로우 드라이로, 벽은 더스티 로즈 배경으로 바뀝니다.",
      },
      beforeSrc: "/80s-style/portrait-original.webp",
      beforeAlt: "Studio portrait of a young woman with long dark hair",
      afterSrc: "/80s-style/portrait-after.webp",
      afterAlt: "The same woman as a 1980s studio portrait with feathered hair",
    },
    {
      title: {
        en: "Friends to group portrait",
        "zh-CN": "朋友合照转影楼合影",
        ja: "友人の写真をグループポートレートに",
        ko: "친구 사진을 단체 인물사진으로",
      },
      note: {
        en: "All five faces and their closeness survive the move indoors; the outdoor sky becomes a peach backdrop with satin jackets.",
        "zh-CN": "五张脸和彼此的贴近都保留下来，户外天空换成蜜桃色背景和缎面外套。",
        ja: "5人の顔と寄り添い方はそのまま。屋外の空はピーチ色の背景とサテンのジャケットに置き換わります。",
        ko: "다섯 사람의 얼굴과 다정한 거리감은 유지되고, 야외 하늘은 피치색 배경과 새틴 재킷으로 바뀝니다.",
      },
      beforeSrc: "/80s-style/friends-original.webp",
      beforeAlt: "Five friends posing together outdoors",
      afterSrc: "/80s-style/friends-after.webp",
      afterAlt: "The same five friends in a 1980s peach studio portrait",
    },
    {
      title: {
        en: "Couple to studio formal",
        "zh-CN": "情侣转影楼正装",
        ja: "カップルをスタジオのフォーマルに",
        ko: "커플을 스튜디오 정장으로",
      },
      note: {
        en: "Both faces and the seated, standing arrangement stay; the dark green wall becomes a teal backdrop and the clothes move to 1980s formalwear.",
        "zh-CN": "两张脸和一坐一站的构图都保留，墨绿墙换成蓝绿背景，衣服换成 1980 年代正装。",
        ja: "二人の顔と、座る・立つの構図はそのまま。濃緑の壁はティールの背景に、服は1980年代のフォーマルに変わります。",
        ko: "두 사람의 얼굴과 앉고 서 있는 구도는 유지되고, 짙은 초록 벽은 틸 배경으로, 옷은 1980년대 정장으로 바뀝니다.",
      },
      beforeSrc: "/80s-style/couple-original.webp",
      beforeAlt: "A seated man with a woman standing behind him against a dark wall",
      afterSrc: "/80s-style/couple-after.webp",
      afterAlt: "The same couple in 1980s formalwear against a teal backdrop",
    },
    {
      title: {
        en: "Family to studio portrait",
        "zh-CN": "全家福转影楼合影",
        ja: "家族写真をスタジオ全家福に",
        ko: "가족 사진을 스튜디오 가족사진으로",
      },
      note: {
        en: "Two parents and three small children keep their faces and arrangement; the poppy field becomes a warm 1980s family studio with soft flash and pastel paper.",
        "zh-CN":
          "两位家长和三个孩子的脸与站位都保留，虞美人花田换成暖调 1980 年代影楼，柔光闪光配粉彩背景纸。",
        ja: "両親と3人の子どもの顔と並びはそのまま。ポピーの畑は、柔らかなフラッシュとパステル背景の温かな1980年代スタジオになります。",
        ko: "부모 두 명과 아이 세 명의 얼굴과 배치는 유지되고, 양귀비 들판은 부드러운 플래시와 파스텔 배경의 따뜻한 1980년대 스튜디오가 됩니다.",
      },
      beforeSrc: "/80s-style/family-original.webp",
      beforeAlt: "Two parents with three young children sitting in a flower field",
      afterSrc: "/80s-style/family-after.webp",
      afterAlt: "The same family in a warm 1980s family studio portrait",
    },
  ],
};
