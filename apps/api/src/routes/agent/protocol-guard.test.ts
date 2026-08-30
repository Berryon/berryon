import { describe, expect, it, vi } from "vitest";
import { containsKnownCanvasMetadata, requestsExactCanvasCoordinates } from "./agent-visible-text";
import {
  buildAgentProtocolCorrectionText,
  buildMastraProtocolProcessor,
  buildProtocolCorrectionContent,
  containsInternalCanvasMetadata,
  detectAgentProtocolViolation,
  detectDefinitionArtifactViolation,
  detectGenerationArtifactIntentViolation,
  detectGenerationProvenanceViolation,
  detectMastraProtocolViolation,
  getAgentProtocolCorrectionLimit,
  stripServerGenerationTaskClaims,
} from "./protocol-guard";

describe("agent protocol guard", () => {
  it("rejects server-owned task claims without a real generation tool", () => {
    expect(
      detectAgentProtocolViolation({
        rawText: "[Generation task old-id] image status=queued",
        stopReason: "end_turn",
        toolNames: [],
      }),
    ).toBe("SERVER_TASK_MARKER_WITHOUT_TOOL");
  });

  it("accepts normal text and real generation tool calls", () => {
    expect(
      detectAgentProtocolViolation({
        rawText: "<message>建议先确定版式与色彩方向。</message>",
        stopReason: "end_turn",
        toolNames: [],
      }),
    ).toBeNull();
    expect(
      detectAgentProtocolViolation({
        rawText: "[Generation task ignored] image status=queued",
        stopReason: "tool_use",
        toolNames: ["generate_image"],
      }),
    ).toBeNull();
    expect(
      detectAgentProtocolViolation({
        rawText: "<message>现在画面里需要人吗？确认后我再按选定方向生成图像。</message>",
        stopReason: "end_turn",
        toolNames: [],
      }),
    ).toBeNull();
  });

  it("rejects action promises that contain no tool call", () => {
    expect(
      detectAgentProtocolViolation({
        rawText: "<message>好的，我来创建验收脚本卡片。</message>",
        stopReason: "end_turn",
        toolNames: [],
      }),
    ).toBe("ACTION_CLAIM_WITHOUT_TOOL");
    expect(
      detectAgentProtocolViolation({
        rawText: "I'll arrange the selected images.",
        stopReason: "end_turn",
        toolNames: [],
      }),
    ).toBe("ACTION_CLAIM_WITHOUT_TOOL");
    expect(
      detectAgentProtocolViolation({
        rawText: "我来把产品图、包装图和产品定义排成一行。",
        stopReason: "end_turn",
        toolNames: [],
      }),
    ).toBe("ACTION_CLAIM_WITHOUT_TOOL");
  });

  it("allows a future action that is explicitly conditional on the user's choice", () => {
    const offers = [
      "<message>Choose the poster or packaging direction, and then I'll generate the selected one.</message>",
      "<message>请先选择海报或包装方向，确认后我再生成你选定的一个。</message>",
      "<message>需要我把旧备选图隐藏或删除吗？</message>",
    ];
    for (const rawText of offers) {
      expect(
        detectAgentProtocolViolation({ rawText, stopReason: "end_turn", toolNames: [] }),
      ).toBeNull();
    }
  });

  it("rejects textual tool calls and unverified completion claims", () => {
    expect(
      detectAgentProtocolViolation({
        rawText: '<message>我来更新。</message><tool> call update_script shapeId="shape:1"',
        stopReason: "end_turn",
        toolNames: [],
      }),
    ).toBe("TEXTUAL_TOOL_CALL");
    expect(
      detectAgentProtocolViolation({
        rawText: "产品图和包装图已重新排列。",
        stopReason: "end_turn",
        toolNames: [],
      }),
    ).toBe("COMPLETION_CLAIM_WITHOUT_TOOL");
    expect(
      detectAgentProtocolViolation({
        rawText: "<message>脚本已经更新。</message>",
        stopReason: "end_turn",
        toolNames: [],
        hasSuccessfulToolResult: true,
      }),
    ).toBeNull();
  });

  it("does not turn a negated completion warning into an action claim", () => {
    expect(
      detectAgentProtocolViolation({
        rawText:
          "<message>包装图缺失，所以我不能声称提案已完成。你可以选择重试或只排现有内容。</message>",
        stopReason: "end_turn",
        toolNames: [],
      }),
    ).toBeNull();
    expect(
      detectAgentProtocolViolation({
        rawText:
          "<message>The packaging is missing, so I cannot claim it has been completed.</message>",
        stopReason: "end_turn",
        toolNames: [],
      }),
    ).toBeNull();
    expect(
      detectAgentProtocolViolation({
        rawText: "<message>No image has been generated.</message>",
        stopReason: "end_turn",
        toolNames: [],
      }),
    ).toBeNull();
  });

  it("removes internal shape ids from assistant text", () => {
    expect(stripServerGenerationTaskClaims("清单已放在 shape:internal-123 右侧。")).toBe(
      "清单已放在 该元素 右侧。",
    );
    expect(
      stripServerGenerationTaskClaims(
        "产品定义脚本卡（左侧，shape:10d3c3…b12d）的核心定义用于礼赠（primaryArtifact）。",
      ),
    ).toBe("产品定义文字卡片（左侧，该元素）的核心定义用于礼赠。");
    expect(stripServerGenerationTaskClaims("我用 arrange_shapes 完成排列。")).toBe("我完成排列。");
    expect(stripServerGenerationTaskClaims("这个问题只靠移动 `move_shape` 就能解决。")).toBe(
      "这个问题只靠移动就能解决。",
    );
    expect(
      stripServerGenerationTaskClaims(
        "正在修正。\nError: Superseded canvas shapes are not allowed for tool arrange_shapes",
      ),
    ).toBe("正在修正。");
  });

  it("removes tool-only canvas coordinates from assistant text", () => {
    expect(stripServerGenerationTaskClaims("创意说明已落到画布左侧（位置0,0），按六块组织。")).toBe(
      "创意说明已落到画布左侧，按六块组织。",
    );
    expect(stripServerGenerationTaskClaims("卡片已移动到 (-50, 410)。")).toBe("卡片已移动完成。");
    expect(stripServerGenerationTaskClaims("文字从 x=340 的产品图左缘开始排。")).toBe(
      "文字从产品图左缘开始排。",
    );
    expect(containsInternalCanvasMetadata("位置 x=0, y=320")).toBe(true);
    expect(stripServerGenerationTaskClaims("参数格式错了，我修正一下重新创建。")).toBe("");
    expect(containsInternalCanvasMetadata("Invalid tool input, retrying.")).toBe(true);
  });

  it("removes exact canvas handles while preserving unrelated user data", () => {
    const boundary = {
      internalShapeIds: ["shape:AgH-private", "shape:FGwmAQ4UCuZsL3bNJ913t"],
      internalPositions: [{ x: 480, y: 100 }],
    };
    expect(
      stripServerGenerationTaskClaims(
        "包装图 `AgH-private` 目前略靠左（480, 100），建议保留 1920×1080 导出。",
        boundary,
      ),
    ).toBe("包装图 该元素 目前略靠左，建议保留 1920×1080 导出。");
    expect(stripServerGenerationTaskClaims("产品图（左侧，480, 100）", boundary)).toBe(
      "产品图（左侧）",
    );
    expect(containsKnownCanvasMetadata("产品图（左侧，480, 100）", boundary)).toBe(true);
    expect(containsKnownCanvasMetadata("左边 `FGwm...` 是产品图", boundary)).toBe(true);
    expect(stripServerGenerationTaskClaims("左边 `FGwm...` 是产品图", boundary)).toBe(
      "左边 `该元素` 是产品图",
    );
    expect(containsKnownCanvasMetadata("产品图在左上（x≈340），卡片 x=950", boundary)).toBe(true);
    expect(stripServerGenerationTaskClaims("产品图在左上（x≈340），卡片 x=950", boundary)).toBe(
      "产品图在左上",
    );
    expect(
      stripServerGenerationTaskClaims("文字说明锚定在最左列（x=340，与产品图左缘对齐）", {
        internalPositions: [{ x: 340, y: 640 }],
      }),
    ).toBe("文字说明锚定在最左列（与产品图左缘对齐）");
    expect(
      stripServerGenerationTaskClaims("坐标是（480, 100）。", {
        ...boundary,
        allowExactCoordinates: true,
      }),
    ).toBe("坐标是（480, 100）。");
    expect(requestsExactCanvasCoordinates("请告诉我精确坐标")).toBe(true);
    expect(requestsExactCanvasCoordinates("不要告诉我内部坐标，只说构图问题")).toBe(false);
    expect(requestsExactCanvasCoordinates("不要改画布，只告诉我坐标")).toBe(true);
    expect(requestsExactCanvasCoordinates("告诉我画面有什么问题")).toBe(false);
  });

  it("rejects an unclosed message envelope", () => {
    expect(
      detectAgentProtocolViolation({
        rawText: "<message>Incomplete response",
        stopReason: "end_turn",
        toolNames: [],
      }),
    ).toBe("MALFORMED_MESSAGE_ENVELOPE");
  });

  it("accepts unwrapped conversational text without weakening tool guards", () => {
    expect(
      detectMastraProtocolViolation({
        rawText: "Which product direction should I use?",
        stopReason: "end_turn",
        toolNames: [],
      }),
    ).toBeNull();
    expect(
      detectAgentProtocolViolation({
        rawText: "Which product direction should I use?",
        stopReason: "end_turn",
        toolNames: [],
      }),
    ).toBeNull();
    expect(
      detectAgentProtocolViolation({
        rawText: "",
        stopReason: "tool_use",
        toolNames: ["generate_image"],
      }),
    ).toBeNull();
  });

  it("requires one concrete artifact intent before paid image generation", () => {
    expect(
      detectGenerationArtifactIntentViolation([
        { toolName: "generate_image", args: { prompt: "Product", artifactIntent: "" } },
      ]),
    ).toBe("MISSING_ARTIFACT_INTENT");
    expect(
      detectGenerationArtifactIntentViolation([
        {
          toolName: "generate_image",
          args: {
            prompt: "Product",
            artifactIntent: "miniature camera model/paperweight product render",
          },
        },
      ]),
    ).toBe("AMBIGUOUS_ARTIFACT_INTENT");
    expect(
      detectGenerationArtifactIntentViolation([
        {
          toolName: "generate_image",
          args: {
            prompt: "Product",
            artifactIntent: "cast-metal desk paperweight product render",
          },
        },
      ]),
    ).toBeNull();
  });

  it("rejects unsupported historical markers before paid generation", () => {
    const call = (prompt: string) => [
      { toolName: "generate_image", args: { prompt, artifactIntent: "desk object render" } },
    ];

    expect(
      detectGenerationProvenanceViolation(
        call("Add fine engraved text such as a small date near the bottom."),
        "Make the edges more realistic.",
      ),
    ).toBe("UNSUPPORTED_FACTUAL_MARKER");
    expect(
      detectGenerationProvenanceViolation(
        call("Keep the visible 1964 mark on the front."),
        "Keep the current colors.",
      ),
    ).toBe("UNSUPPORTED_FACTUAL_MARKER");
    expect(
      detectGenerationProvenanceViolation(
        call("Keep the visible 1964 mark on the front."),
        "Use the supplied 1964 exhibition date.",
      ),
    ).toBeNull();
    expect(
      detectGenerationProvenanceViolation(
        call("No dates or years anywhere on the product."),
        "Keep the current colors.",
      ),
    ).toBeNull();
  });

  it("requires one primary deliverable for definition documents only", () => {
    expect(
      detectDefinitionArtifactViolation([
        {
          toolName: "create_script",
          args: { title: "产品定义", content: "桌面摆件、镇纸或收纳物。" },
        },
      ]),
    ).toBe("MISSING_PRIMARY_ARTIFACT");
    expect(
      detectDefinitionArtifactViolation([
        {
          toolName: "create_script",
          args: {
            title: "Product design brief",
            content: "A compact desk object.",
            primaryArtifact: "收藏级桌面器物（摆件/冰箱贴/迷你计时器）",
          },
        },
      ]),
    ).toBe("AMBIGUOUS_PRIMARY_ARTIFACT");
    expect(
      detectDefinitionArtifactViolation([
        {
          toolName: "create_script",
          args: {
            title: "产品定义",
            content: "一款铸金属桌面镇纸。",
            primaryArtifact: "铸金属桌面镇纸",
          },
        },
      ]),
    ).toBeNull();
    expect(
      detectDefinitionArtifactViolation([
        {
          toolName: "create_script",
          args: { title: "分镜脚本", content: "第一幕" },
        },
      ]),
    ).toBeNull();
  });

  it("uses the Mastra output processor to stop ambiguous paid generation", () => {
    let requiredToolName: string | undefined = "generate_image";
    const abort = vi.fn();
    const state: Record<string, unknown> = {};
    const processor = buildMastraProtocolProcessor({
      getRequiredToolName: () => requiredToolName,
      clearRequiredTool: () => {
        requiredToolName = undefined;
      },
      violations: [],
    });

    processor.processOutputStep?.({
      toolCalls: [
        {
          toolName: "generate_image",
          toolCallId: "call-1",
          args: { artifactIntent: "miniature model / paperweight product render" },
        },
      ],
      state,
      abort,
      retryCount: 0,
      messageList: {},
    } as never);

    expect(requiredToolName).toBeUndefined();
    expect(abort).toHaveBeenCalledWith(expect.stringContaining("Do not choose for the user"), {
      retry: true,
    });
  });

  it("keeps a sound answer and strips canvas metadata deterministically", () => {
    const abort = vi.fn();
    const violations: string[] = [];
    const processor = buildMastraProtocolProcessor({
      getRequiredToolName: () => undefined,
      violations,
    });

    processor.processOutputStep?.({
      text: "标题在底部（y=640），所以阅读顺序倒置。",
      toolCalls: [],
      state: {},
      abort,
      retryCount: 0,
      messageList: {},
    } as never);

    expect(violations).toEqual([]);
    expect(abort).not.toHaveBeenCalled();
    expect(
      stripServerGenerationTaskClaims("标题在底部（y=640），所以阅读顺序倒置。", {
        internalPositions: [{ x: 340, y: 640 }],
      }),
    ).toBe("标题在底部，所以阅读顺序倒置。");
  });

  it("allows a completion claim after a successful tool result", () => {
    const abort = vi.fn();
    const processor = buildMastraProtocolProcessor({
      getRequiredToolName: () => undefined,
      hasSuccessfulToolResult: () => true,
      violations: [],
    });

    processor.processOutputStep?.({
      text: "已整理完成。",
      toolCalls: [],
      state: {},
      abort,
      retryCount: 0,
      messageList: {},
    } as never);

    expect(abort).not.toHaveBeenCalled();
  });

  it("rejects tool_use stops without a parsed tool and strips task claim lines", () => {
    for (const stopReason of ["tool_use", "tool-calls", "tool_calls"]) {
      expect(
        detectAgentProtocolViolation({
          rawText: "<message>Working.</message>",
          stopReason,
          toolNames: [],
        }),
      ).toBe("TOOL_USE_STOP_BUT_NO_TOOLS");
    }
    expect(
      stripServerGenerationTaskClaims(
        'Keep this.\n[Generation task old-id] image status=queued prompt="old"\nKeep that.',
      ),
    ).toBe("Keep this.\nKeep that.");
  });

  it("gives ignored required tools more bounded retries with schema-specific guidance", () => {
    expect(getAgentProtocolCorrectionLimit("REQUIRED_TOOL_MISSING")).toBe(5);
    expect(getAgentProtocolCorrectionLimit("TEXTUAL_TOOL_CALL")).toBe(2);
    expect(buildAgentProtocolCorrectionText("REQUIRED_TOOL_MISSING", "create_script")).toContain(
      "string values for title and content",
    );
    expect(buildAgentProtocolCorrectionText("REQUIRED_TOOL_MISSING", "arrange_shapes")).toContain(
      'layout "free"',
    );
    expect(
      detectAgentProtocolViolation({
        rawText: "我调用 arrange_shapes 工具来重新排布画布。",
        stopReason: "end_turn",
        toolNames: [],
        requiredToolName: "arrange_shapes",
      }),
    ).toBe("REQUIRED_TOOL_MISSING");
  });

  it("returns matching error results when a rejected turn contained tools", () => {
    expect(
      buildProtocolCorrectionContent(
        "TOOL_USE_STOP_BUT_NO_TOOLS",
        [],
        [{ type: "tool_use", id: "toolu_canonical" }],
      ),
    ).toEqual([
      expect.objectContaining({
        type: "tool_result",
        tool_use_id: "toolu_canonical",
        is_error: true,
      }),
    ]);
  });

  it("does not infer paid generation intent from conversational text", () => {
    expect(
      detectAgentProtocolViolation({
        rawText: "<message>生成图片一般会先排队，再由供应商处理。</message>",
        stopReason: "end_turn",
        toolNames: [],
      }),
    ).toBeNull();
  });
});
