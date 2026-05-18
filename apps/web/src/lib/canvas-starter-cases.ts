import { getCanvasRoute } from "./routes";

export type CanvasStarterCaseId =
  | "aurel-leaf-serum"
  | "boutique-coffee-launch"
  | "designer-toy-launch"
  | "home-interior-placement"
  | "exhibition-key-visual"
  | "smart-speaker-campaign";

export type CanvasStarterBlockKind = "brief" | "reference" | "task" | "result" | "note";

export interface CanvasStarterBlock {
  id: string;
  kind: CanvasStarterBlockKind;
  titleKey: string;
  bodyKey: string;
  x: number;
  y: number;
  w: number;
  h: number;
  surface: "panel" | "note";
  color?: "white" | "lightYellow" | "lightGreen" | "cyan" | "lightPink" | "black";
}

export interface CanvasStarterCase {
  id: CanvasStarterCaseId;
  key: string;
  featured?: boolean;
  titleKey: string;
  descriptionKey: string;
  projectNameKey: string;
  tagKeys: string[];
  blocks: CanvasStarterBlock[];
}

const STARTER_BASE_KEY = "items";

function blockKey(caseKey: string, blockId: string, field: "title" | "body") {
  return `${STARTER_BASE_KEY}.${caseKey}.blocks.${blockId}.${field}`;
}

function createStarterBlocks(caseKey: string): CanvasStarterBlock[] {
  return [
    {
      id: "brief",
      kind: "brief",
      titleKey: blockKey(caseKey, "brief", "title"),
      bodyKey: blockKey(caseKey, "brief", "body"),
      x: -920,
      y: -360,
      w: 360,
      h: 250,
      surface: "panel",
    },
    {
      id: "references",
      kind: "reference",
      titleKey: blockKey(caseKey, "references", "title"),
      bodyKey: blockKey(caseKey, "references", "body"),
      x: -920,
      y: -70,
      w: 360,
      h: 300,
      surface: "panel",
    },
    {
      id: "upload",
      kind: "reference",
      titleKey: blockKey(caseKey, "upload", "title"),
      bodyKey: blockKey(caseKey, "upload", "body"),
      x: -900,
      y: 270,
      w: 300,
      h: 150,
      surface: "note",
      color: "lightGreen",
    },
    {
      id: "direction-a",
      kind: "task",
      titleKey: blockKey(caseKey, "directionA", "title"),
      bodyKey: blockKey(caseKey, "directionA", "body"),
      x: -500,
      y: -360,
      w: 310,
      h: 210,
      surface: "note",
      color: "white",
    },
    {
      id: "direction-b",
      kind: "task",
      titleKey: blockKey(caseKey, "directionB", "title"),
      bodyKey: blockKey(caseKey, "directionB", "body"),
      x: -150,
      y: -360,
      w: 310,
      h: 210,
      surface: "note",
      color: "lightYellow",
    },
    {
      id: "direction-c",
      kind: "task",
      titleKey: blockKey(caseKey, "directionC", "title"),
      bodyKey: blockKey(caseKey, "directionC", "body"),
      x: -500,
      y: -110,
      w: 310,
      h: 210,
      surface: "note",
      color: "cyan",
    },
    {
      id: "direction-d",
      kind: "task",
      titleKey: blockKey(caseKey, "directionD", "title"),
      bodyKey: blockKey(caseKey, "directionD", "body"),
      x: -150,
      y: -110,
      w: 310,
      h: 210,
      surface: "note",
      color: "lightPink",
    },
    {
      id: "refinement",
      kind: "note",
      titleKey: blockKey(caseKey, "refinement", "title"),
      bodyKey: blockKey(caseKey, "refinement", "body"),
      x: -500,
      y: 150,
      w: 660,
      h: 270,
      surface: "panel",
    },
    {
      id: "hero-result",
      kind: "result",
      titleKey: blockKey(caseKey, "heroResult", "title"),
      bodyKey: blockKey(caseKey, "heroResult", "body"),
      x: 260,
      y: -360,
      w: 520,
      h: 360,
      surface: "panel",
    },
    {
      id: "asset-set",
      kind: "result",
      titleKey: blockKey(caseKey, "assetSet", "title"),
      bodyKey: blockKey(caseKey, "assetSet", "body"),
      x: 820,
      y: -360,
      w: 350,
      h: 360,
      surface: "panel",
    },
    {
      id: "next-actions",
      kind: "task",
      titleKey: blockKey(caseKey, "nextActions", "title"),
      bodyKey: blockKey(caseKey, "nextActions", "body"),
      x: 260,
      y: 40,
      w: 910,
      h: 250,
      surface: "panel",
    },
  ];
}

function createStarterCase(
  id: CanvasStarterCaseId,
  key: string,
  tagKeys: string[],
  featured = false,
): CanvasStarterCase {
  return {
    id,
    key,
    featured,
    titleKey: `${STARTER_BASE_KEY}.${key}.title`,
    descriptionKey: `${STARTER_BASE_KEY}.${key}.description`,
    projectNameKey: `${STARTER_BASE_KEY}.${key}.projectName`,
    tagKeys,
    blocks: createStarterBlocks(key),
  };
}

export const CANVAS_STARTER_CASES: CanvasStarterCase[] = [
  createStarterCase("aurel-leaf-serum", "aurelLeaf", ["beauty", "campaign", "reference"], true),
  createStarterCase("boutique-coffee-launch", "coffeeLaunch", ["food", "social", "campaign"]),
  createStarterCase("designer-toy-launch", "designerToy", ["character", "packaging", "social"]),
  createStarterCase("home-interior-placement", "interiorPlacement", [
    "interior",
    "product",
    "campaign",
  ]),
  createStarterCase("exhibition-key-visual", "exhibitionKv", ["event", "poster", "campaign"]),
  createStarterCase("smart-speaker-campaign", "smartSpeaker", ["product", "tech", "campaign"]),
];

export function getCanvasStarterCase(id: string | null | undefined) {
  if (!id) return undefined;
  return CANVAS_STARTER_CASES.find((starterCase) => starterCase.id === id);
}

export function buildCanvasStarterRoute(projectId: string, starterCaseId: CanvasStarterCaseId) {
  return `${getCanvasRoute(projectId)}?starterCase=${encodeURIComponent(starterCaseId)}`;
}
