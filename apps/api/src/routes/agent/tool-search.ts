import { createTool } from "@mastra/core/tools";
import { z } from "zod";

export const SEARCH_TOOLS_NAME = "search_tools";
export const SEARCH_TOOLS_LABEL_KEY = "canvas.agent.tools.searchTools";
export const MIN_DEFERRED_TOOLS_FOR_LAZY_LOAD = 4;
const MAX_QUERY_UNLOCKED_TOOLS = 6;

export const CORE_EAGER_TOOL_NAMES = new Set([
  "generate_image",
  "inspect_image",
  "read_canvas",
  "web_search",
  "ask_user",
  SEARCH_TOOLS_NAME,
  "skill",
  "skill_search",
  "skill_read",
]);

type DeferredManualKey = "video" | "decompose" | "web_fetch" | "canvas_layout" | "canvas_scripts";

interface DeferredToolEntry {
  name: string;
  summary: string;
  keywords: readonly string[];
  group?: "canvas_scripts" | "canvas_layout" | "project_files";
  manualKey?: DeferredManualKey;
}

const DEFERRED_TOOL_CATALOG: readonly DeferredToolEntry[] = [
  {
    name: "web_fetch",
    summary:
      "Read bounded Markdown text from a specific public HTTP(S) webpage URL (max 2 pages/turn).",
    keywords: [
      "fetch",
      "url",
      "webpage",
      "website",
      "page",
      "link",
      "article",
      "http",
      "https",
      "site",
      "网页",
      "网址",
      "链接",
      "官网",
      "读取网页",
      "抓取",
    ],
    manualKey: "web_fetch",
  },
  {
    name: "decompose_image",
    summary:
      "Split an existing image into semantic layers or Bria AD Delayer editable text layers.",
    keywords: [
      "decompose",
      "layer",
      "layers",
      "layerize",
      "split",
      "separate",
      "bria",
      "delayer",
      "editable_text",
      "editable",
      "拆图层",
      "分层",
      "图层",
      "拆分",
      "可编辑文字",
    ],
    manualKey: "decompose",
  },
  {
    name: "generate_video",
    summary: "Generate AI video clips or animate reference images with camera/motion direction.",
    keywords: [
      "video",
      "videos",
      "animate",
      "animation",
      "motion",
      "clip",
      "film",
      "reel",
      "camera",
      "kling",
      "seedance",
      "wan",
      "happywan",
      "magi",
      "veo",
      "sora",
      "视频",
      "动画",
      "动效",
      "运镜",
      "短片",
    ],
    manualKey: "video",
  },
  {
    name: "create_script",
    group: "canvas_scripts",
    summary:
      "Create a standalone editable text note, brief, specification, or checklist card on the canvas.",
    keywords: [
      "script",
      "note",
      "notes",
      "document",
      "brief",
      "specification",
      "spec",
      "checklist",
      "markdown",
      "definition",
      "card",
      "text",
      "脚本",
      "笔记",
      "便签",
      "文档",
      "简报",
      "规格",
      "清单",
      "文案卡",
    ],
    manualKey: "canvas_scripts",
  },
  {
    name: "update_script",
    group: "canvas_scripts",
    summary:
      "Replace or append content/title on an existing standalone canvas text note or script shape.",
    keywords: [
      "update",
      "edit",
      "append",
      "rewrite",
      "script",
      "note",
      "document",
      "brief",
      "checklist",
      "更新脚本",
      "修改笔记",
      "编辑文档",
      "追加",
    ],
    manualKey: "canvas_scripts",
  },
  {
    name: "move_shape",
    group: "canvas_layout",
    summary: "Move one existing canvas shape to an absolute (x, y) or relative position.",
    keywords: [
      "move",
      "reposition",
      "shift",
      "place",
      "offset",
      "nudge",
      "relative",
      "position",
      "移动",
      "挪动",
      "位置",
      "摆放",
    ],
    manualKey: "canvas_layout",
  },
  {
    name: "select_shape",
    summary: "Highlight one or more existing canvas shapes as the user's current selection.",
    keywords: ["select", "highlight", "focus", "selection", "选中", "高亮", "选择元素"],
  },
  {
    name: "arrange_shapes",
    group: "canvas_layout",
    summary:
      "Arrange or resize multiple existing canvas shapes together into a grid, row, column, or free layout.",
    keywords: [
      "arrange",
      "align",
      "grid",
      "row",
      "column",
      "layout",
      "distribute",
      "organize",
      "tidy",
      "presentation",
      "board",
      "resize",
      "排版",
      "排列",
      "对齐",
      "整理",
      "网格",
      "布局",
      "画板",
    ],
    manualKey: "canvas_layout",
  },
  {
    name: "save_reference_card",
    summary:
      "Save structured role/usage instructions for how a reference image should be used across turns.",
    keywords: [
      "reference",
      "card",
      "role",
      "bookmark",
      "save_reference_card",
      "usage",
      "参考卡",
      "记录参考",
      "参考用途",
    ],
  },
  {
    name: "fs_list",
    group: "project_files",
    summary:
      "List saved project directories and virtual files (/references, /history, /tasks, etc.).",
    keywords: [
      "fs",
      "file",
      "files",
      "directory",
      "folder",
      "list",
      "project",
      "history",
      "charge",
      "billing",
      "price",
      "ledger",
      "version",
      "项目文件",
      "目录",
      "历史",
      "账单",
      "扣费",
      "价格",
      "版本",
    ],
  },
  {
    name: "fs_read",
    group: "project_files",
    summary:
      "Read saved project data files before comparing versions, quoting copy, or explaining charges.",
    keywords: [
      "fs",
      "file",
      "files",
      "read",
      "project",
      "history",
      "charge",
      "billing",
      "price",
      "ledger",
      "version",
      "copy",
      "项目文件",
      "读取资料",
      "历史",
      "账单",
      "扣费",
      "价格",
      "版本",
    ],
  },
  {
    name: "fs_grep",
    group: "project_files",
    summary: "Search saved project virtual files for a case-sensitive literal substring.",
    keywords: [
      "fs",
      "grep",
      "search",
      "substring",
      "file",
      "files",
      "project",
      "搜索资料",
      "项目文件",
    ],
  },
];

const CATALOG_BY_NAME = new Map(DEFERRED_TOOL_CATALOG.map((entry) => [entry.name, entry]));

const DEFERRED_TOOL_MANUALS: Record<DeferredManualKey, string> = {
  video: [
    "## Video Prompt Best Practices",
    "- Keep motion physically grounded and unhurried: 1 clear action per 2-3 seconds, with brief breathing room at the opening and closing frames.",
    "- Structure: environment & lighting -> subject state -> single physical action -> camera movement -> mood.",
    '- Choose referenceIds explicitly from relevant images; refer to inputs positionally ("the first reference image"), describe only motion or camera change, and never re-describe locked static appearance.',
    "- Specify one deliberate camera behavior (locked tripod, slow dolly push-in, lateral track, subtle handheld drift) instead of stacking competing moves.",
  ].join("\n"),
  decompose: [
    "## Layer Decomposition",
    "- `decompose_image` separates an existing image into semantic layers on the canvas while preserving the source.",
    "- Independently editable lettering requires Bria AD Delayer (`editable_text`); redrawing or listing text in a note cannot deliver editable lettering.",
    "- For a rerun, identify the prior task in project history. Ask the user when the source, deliverable, or permission to spend is unclear.",
    "- Grid cuts are available under More -> Quick Split in Node Flow.",
  ].join("\n"),
  web_fetch: [
    "## Webpage Fetch",
    "- Use `web_fetch` for a user-supplied public URL or a relevant search result whose excerpt is insufficient. Read at most two distinct pages per user turn; never crawl links automatically.",
    "- Never fetch local/private addresses, login-only pages, credential-bearing URLs, or signed URLs.",
    "- `web_fetch` returns bounded Markdown text without screenshots or image assets; say plainly when a fetch fails or its content is truncated.",
  ].join("\n"),
  canvas_layout: [
    "## Canvas Layout & Critique",
    "- Arrange, align, and move requests are layout-only: use only arrangement or movement tools and never create unrequested navigation cards, summaries, or overview sheets.",
    '- Make canvas critiques actionable with existing shapes and the smallest reversible position or size change that causally resolves the named issue while preserving every invariant. If the user later approves "this issue" or "that correction", target the immediately preceding critique. Optional resize fields require user permission; if no valid fix satisfies all constraints, say so plainly.',
    "- After moving or arranging shapes, report only spatial relations requested by the user and verified by the post-action canvas bounds.",
    "- The tldraw canvas is unbounded; viewport bounds show only the camera view. Compute and apply clear reversible multi-shape arrangements in one complete batch instead of splitting at viewport edges.",
  ].join("\n"),
  canvas_scripts: [
    "## Canvas Scripts & Notes",
    "- Use `create_script` or `update_script` only when the user explicitly asks to place or edit a standalone text note, brief, specification, or checklist on the canvas.",
    "- Never use script tools for chat-only advice, brainstorming, critique, visual direction lists, or text embedded inside image pixels.",
  ].join("\n"),
};

export const ALL_DEFERRED_TOOL_MANUALS = Object.values(DEFERRED_TOOL_MANUALS).join("\n\n");

const searchToolsInputSchema = z.object({
  query: z
    .string()
    .max(200)
    .optional()
    .describe(
      "Keywords or capability needed (English or Chinese); unlocks up to 6 matching tools including sibling group tools.",
    ),
  tools: z
    .array(z.string().min(1).max(64))
    .max(DEFERRED_TOOL_CATALOG.length)
    .optional()
    .describe(
      "Optional exact deferred tool names to unlock directly (unlocks all specified valid tools without group expansion).",
    ),
});

const CJK_PATTERN = /[\u3400-\u9fff]/;

function tokenizeQuery(query: string): string[] {
  const normalized = query.trim().toLowerCase();
  if (!normalized) return [];
  return normalized.split(/[\s\-_.,;:!?/\\|()[\]{}'"，。、；：！？]+/).filter(Boolean);
}

function scoreEntry(entry: DeferredToolEntry, query: string, tokens: string[]): number {
  const normalizedQuery = query.trim().toLowerCase();
  const nameLower = entry.name.toLowerCase();
  const summaryLower = entry.summary.toLowerCase();
  let score = 0;

  if (normalizedQuery === nameLower) score += 20;
  else if (nameLower.includes(normalizedQuery) && normalizedQuery.length >= 2) score += 8;

  for (const keyword of entry.keywords) {
    const kw = keyword.toLowerCase();
    if (kw === normalizedQuery) {
      score += 12;
      continue;
    }
    if (CJK_PATTERN.test(kw)) {
      if (
        normalizedQuery.includes(kw) ||
        (kw.includes(normalizedQuery) && normalizedQuery.length >= 2)
      ) {
        score += 8;
      }
      continue;
    }
    if (tokens.includes(kw)) score += 6;
    else if (normalizedQuery.length >= 3 && kw.includes(normalizedQuery)) score += 3;
  }

  const summaryWords = new Set(tokenizeQuery(summaryLower));
  const nameSegments = new Set(nameLower.split("_"));
  for (const token of tokens) {
    if (token.length < 2) continue;
    if (nameLower === token) score += 10;
    else if (nameSegments.has(token) || (token.length >= 3 && nameLower.includes(token)))
      score += 4;
    else if (!CJK_PATTERN.test(token) && token.length >= 3 && summaryWords.has(token)) score += 2;
  }

  return score;
}

export interface AgentToolSearchState {
  readonly enabled: boolean;
  readonly deferredAvailable: readonly string[];
  unlock(names: Iterable<string>): string[];
  getLoadedToolNames(): string[];
  getActiveToolNames(): string[];
  buildTool(): ReturnType<typeof createTool>;
}

export function createAgentToolSearchState(input: {
  requestToolNames: readonly string[];
  includeAskUser: boolean;
  includeNativeSkills: boolean;
  initialLoadedTools?: Iterable<string>;
  requiredToolName?: string;
}): AgentToolSearchState {
  const deferredAvailable = input.requestToolNames.filter(
    (name) => !CORE_EAGER_TOOL_NAMES.has(name),
  );
  const deferredSet = new Set(deferredAvailable);
  const enabled = deferredAvailable.length >= MIN_DEFERRED_TOOLS_FOR_LAZY_LOAD;
  const loadedTools = new Set<string>();
  const emittedManuals = new Set<DeferredManualKey>();

  const unlock = (names: Iterable<string>): string[] => {
    const added: string[] = [];
    for (const raw of names) {
      const name = raw.trim();
      if (!deferredSet.has(name) || loadedTools.has(name)) continue;
      loadedTools.add(name);
      added.push(name);
    }
    return added;
  };

  if (input.initialLoadedTools) {
    for (const name of unlock(input.initialLoadedTools)) {
      const manualKey = CATALOG_BY_NAME.get(name)?.manualKey;
      if (manualKey) emittedManuals.add(manualKey);
    }
  }
  if (input.requiredToolName) unlock([input.requiredToolName]);

  const summaryFor = (name: string) => CATALOG_BY_NAME.get(name)?.summary ?? name;

  const matchTools = (query?: string, requestedTools?: string[]): string[] => {
    const ordered: string[] = [];
    const seen = new Set<string>();
    const addExplicit = (name: string) => {
      if (!deferredSet.has(name) || seen.has(name)) return;
      seen.add(name);
      ordered.push(name);
    };
    let queryAddedCount = 0;
    const addFromQuery = (name: string) => {
      if (!deferredSet.has(name) || seen.has(name) || queryAddedCount >= MAX_QUERY_UNLOCKED_TOOLS)
        return;
      seen.add(name);
      ordered.push(name);
      queryAddedCount += 1;
    };
    const addWithGroup = (name: string) => {
      addFromQuery(name);
      const group = CATALOG_BY_NAME.get(name)?.group;
      if (!group) return;
      for (const candidate of deferredAvailable) {
        if (CATALOG_BY_NAME.get(candidate)?.group === group) addFromQuery(candidate);
      }
    };

    if (requestedTools?.length) {
      for (const raw of requestedTools) {
        const needle = raw.trim().toLowerCase();
        if (!needle) continue;
        if (deferredSet.has(raw.trim())) {
          addExplicit(raw.trim());
          continue;
        }
        for (const candidate of deferredAvailable) {
          if (candidate.toLowerCase().includes(needle)) addExplicit(candidate);
        }
      }
    }

    if (query?.trim()) {
      const tokens = tokenizeQuery(query);
      const ranked = deferredAvailable
        .map((name) => {
          const entry = CATALOG_BY_NAME.get(name);
          return { name, score: entry ? scoreEntry(entry, query, tokens) : 0 };
        })
        .filter((item) => item.score > 0)
        .sort((a, b) => b.score - a.score);
      for (const item of ranked) {
        addWithGroup(item.name);
        if (queryAddedCount >= MAX_QUERY_UNLOCKED_TOOLS) break;
      }
    }

    return ordered;
  };

  return {
    enabled,
    deferredAvailable,
    unlock,
    getLoadedToolNames: () => deferredAvailable.filter((name) => loadedTools.has(name)),
    getActiveToolNames: () => {
      const skillTools = input.includeNativeSkills ? ["skill", "skill_search", "skill_read"] : [];
      if (!enabled) {
        return [
          ...input.requestToolNames,
          ...(input.includeAskUser ? ["ask_user"] : []),
          ...skillTools,
        ];
      }
      return [
        ...input.requestToolNames.filter(
          (name) => CORE_EAGER_TOOL_NAMES.has(name) || loadedTools.has(name),
        ),
        ...(input.includeAskUser ? ["ask_user"] : []),
        SEARCH_TOOLS_NAME,
        ...skillTools,
      ];
    },
    buildTool: () =>
      createTool({
        id: SEARCH_TOOLS_NAME,
        description:
          "Discover and immediately activate deferred canvas, video, layer-decomposition, webpage-fetch, script, reference-card, or project-file tools. Activated tools become callable on the very next step.",
        inputSchema: searchToolsInputSchema,
        execute: async ({ query, tools }) => {
          const matchedNames = matchTools(query, tools);
          if (matchedNames.length === 0) {
            return {
              loaded: [],
              available: deferredAvailable.map((name) => ({ name, summary: summaryFor(name) })),
              message:
                "No exact match; pick from available tool names and call search_tools with tools: [...].",
            };
          }
          unlock(matchedNames);
          const manuals: string[] = [];
          for (const name of matchedNames) {
            const manualKey = CATALOG_BY_NAME.get(name)?.manualKey;
            if (!manualKey || emittedManuals.has(manualKey)) continue;
            emittedManuals.add(manualKey);
            manuals.push(DEFERRED_TOOL_MANUALS[manualKey]);
          }
          return {
            loaded: matchedNames.map((name) => ({ name, summary: summaryFor(name) })),
            ...(manuals.length > 0 ? { guidance: manuals.join("\n\n") } : {}),
            message: "Tools activated. Call the needed tool directly in your next step.",
          };
        },
      }),
  };
}
