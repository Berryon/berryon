import { createSkill, resolveAgentSkills } from "@mastra/core/skills";
import { createSkillTools, createWorkspaceTools } from "@mastra/core/workspace";
import { zodSchema } from "ai";
import { describe, expect, it, vi } from "vitest";
import { buildAskUserTool } from "./mastra-question";
import { buildStaticSystemBlock } from "./prompt";
import {
  buildAgentSkillsWorkspace,
  getEagerNativeSkills,
  getNativeSkills,
  productSkillRegistry,
  styleSkillRegistry,
  toNativeSkill,
} from "./skill-registry";
import { createAgentToolSearchState, SEARCH_TOOLS_NAME } from "./tool-search";
import { buildAgentTools } from "./tools";

vi.mock("../../db", () => ({ db: {} }));

function buildAllRequestTools() {
  return buildAgentTools({
    includeV2CanvasTools: true,
    includeWebResearch: true,
    allowPaidTools: true,
  });
}

describe("agent tool search and lazy skill loading", () => {
  it("withholds deferred tools on Step 0 and keeps core plus native skill tools active", async () => {
    const tools = await buildAllRequestTools();
    const state = createAgentToolSearchState({
      requestToolNames: tools.map((tool) => tool.name),
      includeAskUser: true,
      includeNativeSkills: true,
    });

    expect(state.enabled).toBe(true);
    expect(state.deferredAvailable).toHaveLength(12);
    expect(state.getActiveToolNames()).toEqual([
      "web_search",
      "generate_image",
      "inspect_image",
      "read_canvas",
      "ask_user",
      SEARCH_TOOLS_NAME,
      "skill",
      "skill_search",
      "skill_read",
    ]);
  });

  it("stays disabled when fewer than 4 deferred tools are present", () => {
    const state = createAgentToolSearchState({
      requestToolNames: ["generate_image", "create_script", "move_shape", "arrange_shapes"],
      includeAskUser: false,
      includeNativeSkills: false,
    });

    expect(state.enabled).toBe(false);
    expect(state.getActiveToolNames()).toEqual([
      "generate_image",
      "create_script",
      "move_shape",
      "arrange_shapes",
    ]);
  });

  it("unlocks deferred tools via English and Chinese queries and deduplicates manuals", async () => {
    const tools = await buildAllRequestTools();
    const state = createAgentToolSearchState({
      requestToolNames: tools.map((tool) => tool.name),
      includeAskUser: true,
      includeNativeSkills: true,
    });
    const searchTool = state.buildTool();
    const runSearch = async (args: { query?: string; tools?: string[] }) =>
      (await searchTool.execute?.(args, {} as never)) as {
        loaded: Array<{ name: string; summary: string }>;
        available?: Array<{ name: string; summary: string }>;
        guidance?: string;
        message: string;
      };

    const video = await runSearch({ query: "视频" });
    expect(video.loaded.map((item) => item.name)).toContain("generate_video");
    expect(video.guidance).toContain("Video Prompt Best Practices");
    expect(state.getActiveToolNames()).toContain("generate_video");

    const videoAgain = await runSearch({ tools: ["generate_video"] });
    expect(videoAgain.loaded.map((item) => item.name)).toEqual(["generate_video"]);
    expect(videoAgain.guidance).toBeUndefined();

    const decompose = await runSearch({ query: "拆图层" });
    expect(decompose.loaded.map((item) => item.name)).toContain("decompose_image");
    expect(decompose.guidance).toContain("Bria AD Delayer");

    const layout = await runSearch({ query: "排版" });
    expect(layout.loaded.map((item) => item.name)).toEqual(
      expect.arrayContaining(["arrange_shapes", "move_shape"]),
    );
    expect(layout.guidance).toContain("Canvas Layout & Critique");

    const fetchPage = await runSearch({ query: "网页" });
    expect(fetchPage.loaded.map((item) => item.name)).toContain("web_fetch");
    expect(fetchPage.guidance).toContain("Webpage Fetch");

    const billing = await runSearch({ query: "扣费" });
    expect(billing.loaded.map((item) => item.name)).toEqual(
      expect.arrayContaining(["fs_list", "fs_read", "fs_grep"]),
    );

    const miss = await runSearch({ query: "zzzz-no-such-capability" });
    expect(miss.loaded).toEqual([]);
    expect(miss.available?.length).toBe(12);
  });

  it("keeps legacy prompt free of lazy-discovery tools and includes full manuals", () => {
    const legacyText = buildStaticSystemBlock({ lazyToolDiscovery: false }).text;
    expect(legacyText).not.toContain("search_tools");
    expect(legacyText).not.toContain("skill_search");
    expect(legacyText).toContain("Video Prompt Best Practices");
    expect(legacyText).toContain("Layer Decomposition");
  });

  it("tokenizes Chinese queries and titles so skill_search finds style effects", async () => {
    const workspace = buildAgentSkillsWorkspace();
    expect(workspace).toBeDefined();
    expect(await createWorkspaceTools(workspace!)).toEqual({});
    const skillTools = createSkillTools(workspace!.skills!);
    const result = await skillTools.skill_search.execute?.({ query: "蜡笔" }, {} as never);
    expect(String(result)).toContain("photo-to-crayon");

    const cloudCrayonSkill = createSkill({
      name: "photo-to-crayon",
      description: "Transform a scene into pastel crayon illustration artwork.",
      instructions: "# Crayon\n\nChinese style name: 粉彩蜡笔",
    });
    const cloudWorkspace = buildAgentSkillsWorkspace(undefined, [cloudCrayonSkill]);
    const cloudTools = createSkillTools(cloudWorkspace!.skills!);
    const crayonQuery = await cloudTools.skill_search.execute?.({ query: "蜡笔画" }, {} as never);
    expect(String(crayonQuery)).toContain("photo-to-crayon");
    const fullQuery = await cloudTools.skill_search.execute?.(
      { query: "粉彩蜡笔画风" },
      {} as never,
    );
    expect(String(fullQuery)).toContain("photo-to-crayon");
  });

  it("suppresses duplicate guidance after resume and unlocks all explicit tool requests", async () => {
    const tools = await buildAllRequestTools();
    const resumedState = createAgentToolSearchState({
      requestToolNames: tools.map((tool) => tool.name),
      includeAskUser: true,
      includeNativeSkills: true,
      initialLoadedTools: ["generate_video"],
    });
    const resumedSearch = resumedState.buildTool();
    const videoResumed = (await resumedSearch.execute?.({ query: "video" }, {} as never)) as {
      loaded: Array<{ name: string }>;
      guidance?: string;
    };
    expect(videoResumed.loaded.map((item) => item.name)).toContain("generate_video");
    expect(videoResumed.guidance).toBeUndefined();

    const explicitState = createAgentToolSearchState({
      requestToolNames: tools.map((tool) => tool.name),
      includeAskUser: true,
      includeNativeSkills: true,
    });
    const explicitSearch = explicitState.buildTool();
    const eightTools = [
      "web_fetch",
      "decompose_image",
      "generate_video",
      "create_script",
      "move_shape",
      "select_shape",
      "save_reference_card",
      "fs_list",
    ];
    const unlockedAll = (await explicitSearch.execute?.({ tools: eightTools }, {} as never)) as {
      loaded: Array<{ name: string }>;
    };
    expect(unlockedAll.loaded.map((item) => item.name)).toEqual(eightTools);

    const singleExplicitState = createAgentToolSearchState({
      requestToolNames: tools.map((tool) => tool.name),
      includeAskUser: true,
      includeNativeSkills: true,
    });
    const singleSearch = singleExplicitState.buildTool();
    const partialResult = (await singleSearch.execute?.({ tools: ["script"] }, {} as never)) as {
      loaded: Array<{ name: string }>;
    };
    expect(partialResult.loaded).toEqual([]);

    const singleResult = (await singleSearch.execute?.(
      { tools: ["create_script"] },
      {} as never,
    )) as {
      loaded: Array<{ name: string }>;
    };
    expect(singleResult.loaded.map((item) => item.name)).toEqual(["create_script"]);
  });

  it("never hands the wording of a style recipe to the Agent", () => {
    for (const skill of styleSkillRegistry) {
      const native = JSON.stringify(toNativeSkill(skill));
      const recipe = JSON.stringify(skill.recipe.prompt).slice(1, -1);
      expect(native, skill.id).not.toContain(recipe);
      expect(native, skill.id).not.toContain("recipe.md");
      expect(native, skill.id).toContain("effectSkillId");
    }
  });

  it("keeps style skills out of eager <available_skills> unless explicitly selected", () => {
    const allNames = getNativeSkills().map((skill) => skill.name);
    const eagerDefaultNames = getEagerNativeSkills().map((skill) => skill.name);
    const styleNames = new Set(styleSkillRegistry.map((skill) => skill.id));

    for (const styleName of styleNames) {
      expect(allNames).toContain(styleName);
      expect(eagerDefaultNames).not.toContain(styleName);
    }

    const firstDeliverable = productSkillRegistry.find((skill) => skill.category !== "style");
    if (firstDeliverable) {
      expect(eagerDefaultNames).toContain(firstDeliverable.id);
    }

    const firstStyle = styleSkillRegistry[0];
    if (firstStyle) {
      const eagerSelectedNames = getEagerNativeSkills(firstStyle).map((skill) => skill.name);
      expect(eagerSelectedNames).toContain(firstStyle.id);
    }
  });

  it("keeps Turn-1 static prompt, active tool schemas, and eager skills within budget", async () => {
    const staticSystemText = buildStaticSystemBlock().text;
    expect(staticSystemText.length).toBeLessThanOrEqual(11_500);

    const allTools = await buildAllRequestTools();
    const state = createAgentToolSearchState({
      requestToolNames: allTools.map((tool) => tool.name),
      includeAskUser: true,
      includeNativeSkills: true,
    });
    const activeNames = new Set(state.getActiveToolNames());
    const askUser = buildAskUserTool({ toolResultTexts: [] } as never);
    const searchTool = state.buildTool();

    const activeToolDefs = [
      ...allTools.filter((tool) => activeNames.has(tool.name)),
      {
        name: "ask_user",
        description: askUser.description ?? "",
        inputSchema: await zodSchema(askUser.inputSchema as never).jsonSchema,
      },
      {
        name: SEARCH_TOOLS_NAME,
        description: searchTool.description ?? "",
        inputSchema: await zodSchema(searchTool.inputSchema as never).jsonSchema,
      },
    ];

    const generateImageTool = activeToolDefs.find((tool) => tool.name === "generate_image");
    const generateImageChars = JSON.stringify({
      type: "function",
      name: generateImageTool?.name,
      description: generateImageTool?.description,
      parameters: generateImageTool?.inputSchema,
    }).length;
    expect(generateImageChars).toBeLessThanOrEqual(6_200);

    const nativeSkillTools = createSkillTools(resolveAgentSkills(getNativeSkills()));
    const skillToolDefs = await Promise.all(
      Object.entries(nativeSkillTools).map(async ([name, tool]) => ({
        name,
        description: tool.description ?? "",
        inputSchema: await zodSchema(tool.inputSchema as never).jsonSchema,
      })),
    );
    const activeToolsChars = [...activeToolDefs, ...skillToolDefs].reduce(
      (sum, tool) =>
        sum +
        JSON.stringify({
          type: "function",
          name: tool.name,
          description: tool.description,
          parameters: tool.inputSchema,
        }).length,
      0,
    );
    const eagerSkillsXml = getEagerNativeSkills()
      .map(
        (skill) =>
          `  <skill>\n    <name>${skill.name}</name>\n    <description>${skill.description}</description>\n    <location>${skill.path}/SKILL.md</location>\n    <source>agent</source>\n  </skill>`,
      )
      .join("\n");
    const eagerSkillsChars = eagerSkillsXml
      ? `<available_skills>\n${eagerSkillsXml}\n</available_skills>`.length
      : 0;

    const totalTurn1Chars = staticSystemText.length + activeToolsChars + eagerSkillsChars;
    expect(totalTurn1Chars).toBeLessThan(26_000);
  });
});
