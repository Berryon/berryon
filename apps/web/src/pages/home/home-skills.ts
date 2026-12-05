import { isAgentEffectSkillId } from "@repo/shared";
import { styleCollection } from "../../../marketing/data/style-cards";

const gameCameraHomeSkill = {
  id: "game-camera",
  route: "/game-camera",
  beforeSrc: "/game-camera/mountain-hiker-before.webp",
  afterSrc: "/game-camera/mountain-hiker-after.webp",
  position: "50% 50%",
  requiresPhoto: true,
  copy: {
    en: [
      "Game Camera",
      "Turn a real-world photo into an open-world adventure game photo-mode screenshot with cel-shaded lighting and subtle HUD.",
    ],
    "zh-CN": [
      "游戏相机",
      "把实拍风景或人物照重绘成开放世界冒险游戏拍照模式截图，带赛璐璐光影与游戏内 HUD。",
    ],
    ja: [
      "ゲームカメラ",
      "実写の風景や人物写真を、オープンワールドゲームのフォトモード風スクリーンショットに変換。",
    ],
    ko: [
      "게임 카메라",
      "실사 풍경이나 인물 사진을 오픈월드 어드벤처 게임 포토 모드 스크린샷으로 변환합니다.",
    ],
  },
} as const;

export const homeSkills = [
  ...styleCollection.filter((style) => isAgentEffectSkillId(style.route.slice(1))),
  gameCameraHomeSkill,
];
