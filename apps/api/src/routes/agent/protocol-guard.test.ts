import { describe, expect, it, vi } from "vitest";
import { imageOutputCountProcessor } from "./deliverables/image-output-count";
import { guardQuestionStep } from "./mastra-question";
import { ProcessorRetryTracker } from "./processor-retry-tracker";
import {
  buildAgentProtocolCorrectionText,
  buildMastraProtocolProcessor,
  buildProtocolCorrectionContent,
  containsInternalCanvasMetadata,
  detectAgentProtocolViolation,
  detectDefinitionArtifactViolation,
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
      "文字从 x=340 的产品图左缘开始排。",
    );
    expect(containsInternalCanvasMetadata("位置 x=0, y=320")).toBe(true);
    expect(stripServerGenerationTaskClaims("参数格式错了，我修正一下重新创建。")).toBe("");
    expect(containsInternalCanvasMetadata("Invalid tool input, retrying.")).toBe(true);
  });

  it("removes exact canvas ids without rewriting ordinary geometry", () => {
    const boundary = {
      internalShapeIds: ["shape:AgH-private", "shape:FGwmAQ4UCuZsL3bNJ913t"],
    };
    expect(
      stripServerGenerationTaskClaims(
        "包装图 `AgH-private` 目前略靠左（480, 100），建议保留 1920×1080 导出。",
        boundary,
      ),
    ).toBe("包装图 该元素 目前略靠左（480, 100），建议保留 1920×1080 导出。");
    expect(stripServerGenerationTaskClaims("产品图（左侧，480, 100）", boundary)).toBe(
      "产品图（左侧，480, 100）",
    );
    expect(stripServerGenerationTaskClaims("左边 `FGwm...` 是产品图", boundary)).toBe(
      "左边 `该元素` 是产品图",
    );
    expect(stripServerGenerationTaskClaims("产品图在左上（x≈340），卡片 x=950", boundary)).toBe(
      "产品图在左上（x≈340），卡片 x=950",
    );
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
    expect(
      detectGenerationProvenanceViolation(call("Render at 1920 × 1080 pixels."), "Edit the photo."),
    ).toBeNull();
    expect(
      detectGenerationProvenanceViolation(
        call("Render at 1920 × 1080 pixels and add a 1920 inscription."),
        "Export at 1920px x 1080px.",
      ),
    ).toBe("UNSUPPORTED_FACTUAL_MARKER");
  });

  it("names unsupported copy in every affected generation call before retry", () => {
    const abort = vi.fn();
    const violations: string[] = [];
    const processor = buildMastraProtocolProcessor({
      getRequiredToolName: () => undefined,
      trustedUserText: "Print ￥28",
      violations,
    });
    processor.processOutputStep?.({
      toolCalls: [
        { toolName: "generate_image", args: { prompt: "Menu card: 28元." } },
        { toolName: "generate_video", args: { prompt: 'End card: "OPEN 9:00-17:00".' } },
        {
          toolName: "create_character",
          args: { imagePrompt: 'Shirt lettering: "FREE SHIPPING".' },
        },
        { toolName: "read_canvas", args: { prompt: "$123" } },
      ],
      retryCount: 0,
      abort,
      messageList: {},
      state: {},
    } as never);
    expect(violations).toEqual(["UNSUPPORTED_FACTUAL_MARKER"]);
    const [correction, options] = abort.mock.calls[0];
    expect(correction).toContain("generate_video #2");
    expect(correction).toContain("9:00-17:00");
    expect(correction).toContain("create_character #3");
    expect(correction).toContain("FREE SHIPPING");
    expect(correction).not.toMatch(/28元|123/);
    expect(options).toEqual({ retry: true });
  });

  it("separates palette values from printed years in a generation brief", () => {
    const call = (prompt: string) => [{ toolName: "generate_image", args: { prompt } }];
    for (const palette of ["#BA1826", "#CD1826FF", "fill: #1826", "色号 #1826"]) {
      expect(
        detectGenerationProvenanceViolation(call(`Use ${palette} on the cover.`), ""),
      ).toBeNull();
      expect(
        detectGenerationProvenanceViolation(call("Print 1826 below the title."), palette),
      ).toBe("UNSUPPORTED_FACTUAL_MARKER");
    }
    expect(
      detectGenerationProvenanceViolation(call("Use #BA1826 and print #1826 below it."), ""),
    ).toBe("UNSUPPORTED_FACTUAL_MARKER");
    expect(
      detectGenerationProvenanceViolation(
        call("Use #BA1826 and print 1826 below it."),
        "Print 1826.",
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

  it.each([
    undefined,
    "miniature model / paperweight product render",
    "before or after portrait",
    "海报或电商主视觉",
  ])("allows descriptive artifact metadata without a processor latch: %s", (artifactIntent) => {
    const abort = vi.fn();
    const clearRequiredTool = vi.fn();
    const violations: string[] = [];
    const state: Record<string, unknown> = {};
    const processor = buildMastraProtocolProcessor({
      getRequiredToolName: () => "generate_image",
      clearRequiredTool,
      violations,
    });
    const messageList = {};

    for (const retryCount of [0, 1]) {
      const result = processor.processOutputStep?.({
        toolCalls: [
          {
            toolName: "generate_image",
            toolCallId: `call-${retryCount}`,
            args: {
              prompt: "Create the requested product render.",
              ...(artifactIntent === undefined ? {} : { artifactIntent }),
            },
          },
        ],
        state,
        abort,
        retryCount,
        messageList,
      } as never);
      expect(result).toBe(messageList);
    }

    expect(state).toEqual({});
    expect(violations).toEqual([]);
    expect(clearRequiredTool).not.toHaveBeenCalled();
    expect(abort).not.toHaveBeenCalled();
  });

  it("bounds corrections across intervening valid steps instead of resetting forever", () => {
    const abort = vi.fn();
    const violations: string[] = [];
    const processor = buildMastraProtocolProcessor({
      getRequiredToolName: () => undefined,
      violations,
    });
    for (let attempt = 0; attempt < 6; attempt++) {
      processor.processOutputStep?.({
        text: '<function_calls><invoke name="inspect_image" /></function_calls>',
        toolCalls: [],
        state: {},
        abort,
        retryCount: 0,
        messageList: {},
      } as never);
      processor.processOutputStep?.({
        text: "<message>继续处理。</message>",
        toolCalls: [],
        state: {},
        abort,
        retryCount: 0,
        messageList: {},
      } as never);
    }
    expect(violations).toHaveLength(6);
    expect(abort.mock.calls.slice(0, 5).every(([, options]) => options.retry)).toBe(true);
    expect(abort.mock.calls[5][1]).toEqual({ retry: false });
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
        internalShapeIds: ["shape:title"],
      }),
    ).toBe("标题在底部（y=640），所以阅读顺序倒置。");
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

it("asks for native correction of implicit pack claims while allowing ordinary design advice", async () => {
  const abort = vi.fn();
  const reviewNarration = vi.fn().mockResolvedValueOnce(true).mockResolvedValueOnce(false);
  const guard = buildMastraProtocolProcessor({
    getRequiredToolName: () => undefined,
    deliverableLedger: [],
    reviewNarration,
    violations: [],
  });
  const check = (text: string) =>
    guard.processOutputStep?.({
      text,
      toolCalls: [],
      messageList: {},
      retryCount: 0,
      abort,
    } as never);
  await check("<message>Tu emblema saldrá tal cual lo enviaste.</message>");
  expect(abort).toHaveBeenCalledWith(expect.stringContaining("ledger"), { retry: true });
  abort.mockClear();
  await check("<message>Try a pale background for the next draft.</message>");
  expect(abort).not.toHaveBeenCalled();
  await check("<message>[Deliverable inventory]</message>");
  expect(reviewNarration).toHaveBeenCalledTimes(2);
});

describe("response language guard", () => {
  const english = { tag: "en", name: "English", source: "current" } as const;
  const step = (text: string, retryCount = 0) => {
    const abort = vi.fn();
    const violations: string[] = [];
    const processor = buildMastraProtocolProcessor({
      getRequiredToolName: () => undefined,
      getResponseLanguage: () => english,
      violations,
    });
    processor.processOutputStep?.({
      text,
      toolCalls: [{ toolName: "generate_image", toolCallId: "call-1", args: { prompt: "puppy" } }],
      finishReason: "tool-calls",
      state: {},
      abort,
      retryCount,
      messageList: {},
    } as never);
    return { abort, violations };
  };

  it("retries a Chinese reply to an English conversation in English", () => {
    const { abort, violations } = step(
      "<message>可爱的宠物肖像，我来做——3:2 横构图，下午晚些时候的低角度阳光，一只乱毛的幼犬在草地上。</message>",
    );
    expect(violations).toEqual(["RESPONSE_LANGUAGE_MISMATCH"]);
    const [correction, options] = abort.mock.calls[0];
    expect(correction).toContain("response language for this conversation is English");
    expect(correction).toContain("[Response language: English.");
    expect(options).toEqual({ retry: true });
  });

  it("accepts the Chinese reply once retries are exhausted instead of failing the run", () => {
    const { abort, violations } = step(
      "<message>我来做一张可爱的小狗照片，低角度逆光。</message>",
      2,
    );
    expect(violations).toEqual([]);
    expect(abort).not.toHaveBeenCalled();
  });

  it("accepts English replies", () => {
    const { abort } = step(
      "<message>A cute puppy portrait, low golden sun, eye-level lens.</message>",
    );
    expect(abort).not.toHaveBeenCalled();
  });

  it("restates the response language in other protocol corrections", () => {
    const abort = vi.fn();
    buildMastraProtocolProcessor({
      getRequiredToolName: () => undefined,
      getResponseLanguage: () => english,
      violations: [],
    }).processOutputStep?.({
      text: '<function_calls><invoke name="inspect_image" /></function_calls>',
      toolCalls: [],
      state: {},
      abort,
      retryCount: 0,
      messageList: {},
    } as never);
    expect(abort.mock.calls[0]?.[0]).toContain("[Response language: English.");
  });
});

describe("shared processor retry tracker and run budget", () => {
  it("records typed codes for question and image-output-count processors and enforces shared run budget", async () => {
    let stepIndex = 0;
    const tracker = new ProcessorRetryTracker(() => stepIndex);
    const violations: string[] = [];
    const abort = vi.fn();

    const protocol = buildMastraProtocolProcessor({
      getRequiredToolName: () => undefined,
      violations,
      tracker,
    });
    const guarded = guardQuestionStep(protocol, { questionStep: false }, tracker);
    const countProcessor = imageOutputCountProcessor({
      context: {},
      currentMessage: () => "Make two separate logos.",
      enabled: () => true,
      readCounts: async () => [1, 1],
      tracker,
    });

    guarded.processor.processOutputStep?.({
      text: "",
      toolCalls: [
        { toolName: "ask_user", toolCallId: "q1", args: { kind: "single", options: ["A", "B"] } },
      ],
      state: {},
      abort,
      retryCount: 0,
      messageList: {},
    } as never);
    stepIndex = 1;
    guarded.processor.processOutputStep?.({
      text: "",
      toolCalls: [
        { toolName: "ask_user", toolCallId: "dup", args: { kind: "text", prompt: "First?" } },
        { toolName: "ask_user", toolCallId: "dup", args: { kind: "text", prompt: "Second?" } },
      ],
      state: {},
      abort,
      retryCount: 0,
      messageList: {},
    } as never);
    stepIndex = 2;
    guarded.processor.processOutputStep?.({
      text: "",
      toolCalls: [
        {
          toolName: "ask_user",
          toolCallId: "multi",
          args: { kind: "text", prompt: "1. Which palette?\n2. Which ratio?" },
        },
      ],
      state: {},
      abort,
      retryCount: 0,
      messageList: {},
    } as never);
    stepIndex = 3;
    await countProcessor.processOutputStep?.({
      text: "",
      toolCalls: [
        {
          toolName: "generate_image",
          toolCallId: "g1",
          args: { prompt: "logo", numberOfImages: 2 },
        },
      ],
      state: {},
      abort,
      retryCount: 0,
      messageList: {},
    } as never);
    stepIndex = 4;
    protocol.processOutputStep?.({
      text: "<message>I will generate it now.</message>",
      toolCalls: [],
      state: {},
      abort,
      retryCount: 0,
      messageList: {},
    } as never);
    stepIndex = 5;
    await countProcessor.processOutputStep?.({
      text: "",
      toolCalls: [
        {
          toolName: "generate_image",
          toolCallId: "g2",
          args: { prompt: "logo", numberOfImages: 2 },
        },
      ],
      state: {},
      abort,
      retryCount: 0,
      messageList: {},
    } as never);

    expect(tracker.allCodes()).toEqual([
      "ASK_USER_BATCH_INVALID",
      "ASK_USER_DUPLICATE_ID",
      "ASK_USER_MULTI_PROMPT",
      "IMAGE_OUTPUT_COUNT_MISMATCH",
      "ACTION_CLAIM_WITHOUT_TOOL",
      "IMAGE_OUTPUT_COUNT_MISMATCH",
    ]);
    expect(abort.mock.calls.slice(0, 5).map(([, opts]) => opts.retry)).toEqual([
      true,
      true,
      true,
      true,
      true,
    ]);
    expect(abort.mock.calls[5]?.[1]).toEqual({ retry: false });
  });
});
