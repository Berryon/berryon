import type { MarketingLocale } from "../../lib/i18n";

const en = {
  title: "Seedance 2.5 vs 2.0: same prompts, real video results | Berryon",
  description:
    "Watch two real production briefs generated with Seedance 2.0 and 2.5. Compare action timing, camera continuity and a final facial expression at matching timestamps.",
  eyebrow: "SAME BRIEF. TWO MODELS.",
  heading: "What changes when you switch to 2.5?",
  intro:
    "A volleyball rally and a working potter. Each brief asks for a sequence of timed actions, not just an attractive picture. Here are the first outputs from both models, with the moments worth checking.",
  meta: "15 seconds · 720p · 16:9 · audio on · no reference media · generated September 16, 2026",
  cta: "Try Seedance 2.5 →",
  play: "Play both from start",
  pause: "Pause both",
  jump: "Compare at",
  prompt: "Read the exact shared prompt",
  source: "Prompt inspiration: LumiYing’s public comparison ↗",
  provenance:
    "We adapted the public volleyball and pottery briefs into the English prompts below, then generated these videos ourselves through APIMart. Each pair used identical prompt text and settings, including seed 42. A matching seed does not guarantee matching compositions across models. One output per model per brief, no best-of selection, no retiming or visual edits. Muted by default; use either player to hear its audio.",
  tableTitle: "The practical differences",
  tableHead: ["What matters", "Seedance 2.0", "Seedance 2.5"],
  tableRows: [
    ["Maximum output length", "15 seconds", "30 seconds"],
    [
      "Multimodal reference limits (official)",
      "9 images + 3 videos + 3 audio files",
      "30 images + 10 videos + 10 audio files",
    ],
    ["Native sound", "Supported", "Supported — not exclusive to 2.5"],
    [
      "Rally timing in this test",
      "Moves into extra exchanges early",
      "Closer to the requested receive → set → jump schedule",
    ],
    [
      "Final performance in this test",
      "Still lowering the wiping arm at 14.5s",
      "Wipe completed; smile visible at 14.5s",
    ],
  ],
  limits:
    "The reference limits describe the full models, not this page’s text-to-video tool. These two single-sample tests support observations about these clips, not a universal model ranking. Dialogue and lip-sync have not been compared here.",
  official: "Sources: ByteDance’s 2.5 release and 2.0 release.",
  cases: {
    volleyball: {
      title: "01 / A rally that has to obey the clock",
      brief:
        "A sports club needs a 15-second training teaser: serve, diving reception, overhead set, then a jump. Watch the order and timing, the same ball, and whether the camera respects the no-cut brief.",
      verdict:
        "2.5 follows the action schedule more closely. It still breaks the one-take instruction.",
      checks: [
        {
          time: 6,
          label: "06.0s · the reception",
          text: "2.5 is still showing the diving player on the floor, within the requested 4–8s reception window. 2.0 has already moved on to standing players and the next exchange. The newer model gives this key action more of the requested screen time.",
        },
        {
          time: 10,
          label: "10.0s · the overhead set",
          text: "2.5 frames the setter underneath the ball, hands raised, close to the 8–12s instruction. 2.0 is already following a later part of the rally. But 2.5 visibly changes shot size and viewpoint: the timing gain comes with a failed no-cuts constraint.",
        },
        {
          time: 14,
          label: "14.0s · the finish",
          text: "2.5 ends on the attacking player’s jump; 2.0 continues a wider rally. Inspect the entire flight of the ball before using either as coaching footage: reaching a pose is not proof of correct sports physics.",
        },
      ],
    },
    pottery: {
      title: "02 / Hands, clay, and a human ending",
      brief:
        "A studio portrait for a ceramicist: shape wet clay, tilt up to her face, then wipe her forehead and give a tired smile. The challenge is connecting hand work, camera movement and a small performance in one shot.",
      verdict:
        "2.5 lands the closing expression earlier. Both still need checking against the craft brief.",
      checks: [
        {
          time: 3,
          label: "03.0s · the clay",
          text: "2.0 keeps one hand inside the vessel and one outside. 2.5 shows both hands supporting the outside of a taller vessel. These are visibly different interpretations; neither frame alone proves physically correct bowl shaping.",
        },
        {
          time: 10,
          label: "10.0s · the tilt",
          text: "Both versions have moved from the clay to the artist’s face while retaining part of the hand work in frame. There is no clear win here: both broadly follow the requested camera progression.",
        },
        {
          time: 14.5,
          label: "14.5s · the expression",
          text: "2.5 has lowered the wiping arm enough to reveal a small smile. 2.0 is still lowering its arm across the face. For a 15-second portrait that needs a readable closing expression, this 2.5 take offers the cleaner ending.",
        },
      ],
    },
  },
};
const zh: typeof en = {
  title: "Seedance 2.5 vs 2.0：同提示词视频实测 | Berryon",
  description:
    "排球接发球、陶艺师工作纪实：同一套提示词分别生成 Seedance 2.0 和 2.5 视频，按时间点对照动作、镜头连续性和人物表情。",
  eyebrow: "同一份拍摄需求，两个模型。",
  heading: "换成 2.5，画面到底哪里变了？",
  intro:
    "一段排球攻防、一位工作的陶艺师。每份需求都规定动作顺序和发生时间，不能只交一张好看的动图。这里放出两个模型的首轮结果，并标出值得停下来比较的位置。",
  meta: "15 秒 · 720p · 16:9 · 开启声音 · 无参考素材 · 2026 年 9 月 16 日生成",
  cta: "试用 Seedance 2.5 →",
  play: "同时从头播放",
  pause: "同时暂停",
  jump: "对照时间点",
  prompt: "展开完整共用提示词",
  source: "提示词灵感：LumiYing 公开对比案例 ↗",
  provenance:
    "我们参考公开案例中的排球和陶艺场景，改写为下方英文提示词，再通过 APIMart 分别生成。每组使用完全相同的文字和参数，seed 均为 42；跨模型同 seed 不保证构图一致。每个场景每个模型只生成一次，没有挑选最好的一条，没有变速或画面修改。默认静音，可单独打开任一播放器的声音。",
  tableTitle: "真正影响使用的区别",
  tableHead: ["比较维度", "Seedance 2.0", "Seedance 2.5"],
  tableRows: [
    ["最长输出", "15 秒", "30 秒"],
    [
      "多模态参考上限（官方）",
      "9 张图片 + 3 段视频 + 3 段音频",
      "30 张图片 + 10 段视频 + 10 段音频",
    ],
    ["原生声音", "支持", "支持，并非 2.5 独有"],
    ["本次排球的动作时间", "提前进入后续回合", "更贴近接球 → 传球 → 起跳的指定节奏"],
    ["本次陶艺的结尾表情", "14.5 秒仍在收回擦汗的手臂", "14.5 秒已完成擦汗，露出笑容"],
  ],
  limits:
    "参考素材上限是完整模型的官方能力，本页生成工具目前只提供文生视频。这两组单次样本能说明片段里的差异，不能代表模型在所有场景下的胜率。本页尚未完成对白和口型的成对实测。",
  official: "资料来源：字节跳动 2.5 与 2.0 发布介绍。",
  cases: {
    volleyball: {
      title: "01 / 一段必须按时发生的排球攻防",
      brief:
        "俱乐部要做 15 秒训练宣传片：发球、飞身救球、双手传球，最后起跳。要看动作顺序、球的连续性，也要看模型是否遵守不切镜的要求。",
      verdict: "2.5 更贴近动作时间表，但也违反了一镜到底。",
      checks: [
        {
          time: 6,
          label: "06.0 秒 · 接球",
          text: "2.5 还在表现飞身后落地的球员，符合 4–8 秒接球的安排；2.0 已经进入站位调整和后续回合。对于需要让观众看清救球动作的短片，2.5 给了这个动作更接近要求的时长。",
        },
        {
          time: 10,
          label: "10.0 秒 · 双手传球",
          text: "2.5 把传球队员放在球下方、双手举起，贴近 8–12 秒的指令；2.0 已在追踪更后面的回合。但 2.5 明显改变了景别和机位：时间安排更好，不等于整份指令都完成了。",
        },
        {
          time: 14,
          label: "14.0 秒 · 结尾起跳",
          text: "2.5 将结尾落在进攻队员的起跳上；2.0 仍是更宽的比赛画面。两条都应进一步检查整段球路，才能用于教学：做到一个姿势，并不代表运动物理正确。",
        },
      ],
    },
    pottery: {
      title: "02 / 手、泥土，以及一个有情绪的结尾",
      brief:
        "为陶艺工作室拍一段人物纪实：拉坯、镜头抬到脸部、擦汗，再露出疲惫的微笑。难点是让手部操作、镜头移动和细微表演连成同一个镜头。",
      verdict: "2.5 更早完成结尾的表情；工艺动作仍需逐项核对。",
      checks: [
        {
          time: 3,
          label: "03.0 秒 · 看手和泥坯",
          text: "2.0 一只手在器皿里面、一只在外面；2.5 双手扶住更高的器皿外壁。两种动作解释明显不同，不能只凭某一帧更好看，就断言拉碗的工艺正确。",
        },
        {
          time: 10,
          label: "10.0 秒 · 看镜头抬升",
          text: "两条都已经从泥坯移到陶艺师的脸部，并保留部分手部工作。这一项没有明显胜负：两个模型都大致完成了镜头推进。",
        },
        {
          time: 14.5,
          label: "14.5 秒 · 看最后的表情",
          text: "2.5 已放下擦汗的手臂，露出小幅微笑；2.0 的手臂还在脸前收回。如果这是一条需要在 15 秒内用人物表情收尾的工作室短片，2.5 这次的结尾更完整、更容易读懂。",
        },
      ],
    },
  },
};
export function getSeedanceComparisonCopy(locale: MarketingLocale) {
  return { en, "zh-CN": zh }[locale as "en" | "zh-CN"] ?? en;
}
