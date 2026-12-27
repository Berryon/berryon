import { describe, expect, it, vi } from "vitest";
import { imageOutputCountProcessor } from "./deliverables/image-output-count";
import { guardQuestionStep } from "./mastra-question";
import { ProcessorRetryTracker } from "./processor-retry-tracker";
import {
  buildAgentProtocolCorrectionText,
  buildMastraProtocolProcessor,
  buildProtocolCorrectionContent,
  canDeliverTextAfterExhaustedCorrections,
  containsInternalCanvasMetadata,
  detectAgentProtocolViolation,
  detectMastraProtocolViolation,
  getAgentProtocolCorrectionLimit,
  stripServerGenerationTaskClaims,
  withResponseLanguage,
} from "./protocol-guard";

vi.mock("../../db", () => ({ db: {} }));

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

  it("recognizes literal tool envelopes and permits discussion of native names", () => {
    const detect = (rawText: string) =>
      detectAgentProtocolViolation({ rawText, stopReason: "stop", toolNames: [] });
    expect(detect("<tool> call update_script")).toBe("TEXTUAL_TOOL_CALL");
    expect(detect("Do I need to call update_script?")).toBeNull();
    expect(detect("讨论调用 update_script")).toBeNull();
    expect(detect("</message><message>")).toBe("MALFORMED_MESSAGE_ENVELOPE");
    expect(detect("<message>正文<message>nested</message></message>")).toBe(
      "MALFORMED_MESSAGE_ENVELOPE",
    );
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

  it("keeps placeholders in the language of the reply", () => {
    const boundary = { internalShapeIds: ["shape:AgH-private"] };
    const clean = (text: string) => stripServerGenerationTaskClaims(text, boundary);
    expect(clean("The poster sits left of shape:internal-123.")).toBe(
      "The poster sits left of this element.",
    );
    expect(clean("The packshot `AgH-private` is superseded.")).toBe(
      "The packshot this element is replaced.",
    );
    expect(clean("The poster (image, AgH-private) looks good.")).toBe("The poster looks good.");
    expect(clean("Next, move_shape fixes the gap.")).toBe("Next, this action fixes the gap.");
    expect(clean("移动 shape:internal-123")).toBe("移动 该元素");
  });

  it("names the resolved language in corrections", () => {
    const german = { tag: "de", name: "German", source: "explicit" as const };
    expect(
      buildAgentProtocolCorrectionText("RESPONSE_LANGUAGE_MISMATCH", undefined, german),
    ).toContain("The response language for this conversation is German");
    expect(withResponseLanguage("Retry.", german)).toContain("[Response language: German.");
    expect(withResponseLanguage("Retry.")).toBe("Retry.");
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
  const reviewOutput = vi
    .fn()
    .mockResolvedValueOnce({ claims: [], inventory: true, wrongLanguage: false, documents: [] })
    .mockResolvedValueOnce({ claims: [], inventory: false, wrongLanguage: false, documents: [] });
  const guard = buildMastraProtocolProcessor({
    getRequiredToolName: () => undefined,
    deliverableLedger: [],
    reviewOutput,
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
  expect(reviewOutput).toHaveBeenCalledTimes(2);
});

describe("response language guard", () => {
  const english = { tag: "en", name: "English", source: "current" } as const;
  const step = async (text: string, wrongLanguage: boolean, retryCount = 0) => {
    const abort = vi.fn();
    const violations: string[] = [];
    const processor = buildMastraProtocolProcessor({
      getRequiredToolName: () => undefined,
      getResponseLanguage: () => english,
      reviewOutput: async () => ({ claims: [], inventory: false, wrongLanguage, documents: [] }),
      violations,
    });
    await processor.processOutputStep?.({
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

  it("retries a Chinese reply to an English conversation in English", async () => {
    const { abort, violations } = await step(
      "<message>可爱的宠物肖像，我来做——3:2 横构图，下午晚些时候的低角度阳光，一只乱毛的幼犬在草地上。</message>",
      true,
    );
    expect(violations).toEqual(["RESPONSE_LANGUAGE_MISMATCH"]);
    const [correction, options] = abort.mock.calls[0];
    expect(correction).toContain("response language for this conversation is English");
    expect(correction).toContain("[Response language: English.");
    expect(options).toEqual({ retry: true });
  });

  it("accepts the Chinese reply once retries are exhausted instead of failing the run", async () => {
    const { abort, violations } = await step(
      "<message>我来做一张可爱的小狗照片，低角度逆光。</message>",
      true,
      2,
    );
    expect(violations).toEqual([]);
    expect(abort).not.toHaveBeenCalled();
  });

  it("accepts English replies", async () => {
    const { abort } = await step(
      "<message>A cute puppy portrait, low golden sun, eye-level lens.</message>",
      false,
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

describe("text-only steps", () => {
  it("never asks for a different image count when the step proposes no images", async () => {
    const abort = vi.fn();
    const readCounts = vi.fn(async () => [3]);
    const processor = imageOutputCountProcessor({
      context: {},
      currentMessage: () => "Make three poster variants.",
      enabled: () => true,
      readCounts,
    });
    await processor.processOutputStep?.({
      text: "<message>Which size should the posters be? Tell me and I'll make them.</message>",
      toolCalls: [],
      finishReason: "stop",
      state: {},
      abort,
      retryCount: 0,
      messageList: {},
    } as never);
    expect(abort).not.toHaveBeenCalled();
    expect(readCounts).not.toHaveBeenCalled();
    await processor.processOutputStep?.({
      text: "",
      toolCalls: [{ toolName: "generate_image", toolCallId: "g", args: { prompt: "poster" } }],
      state: {},
      abort,
      retryCount: 0,
      messageList: {},
    } as never);
    expect(abort).toHaveBeenCalledTimes(1);
  });

  it("delivers a final text reply after exhausted corrections only when its text was not disputed", () => {
    const base = { text: "<message>Which size do you want?</message>", toolCallCount: 0 };
    expect(
      canDeliverTextAfterExhaustedCorrections({
        ...base,
        corrections: ["TOOL_USE_STOP_BUT_NO_TOOLS"],
      }),
    ).toBe(true);
    for (const corrections of [
      ["COMPLETION_CLAIM_WITHOUT_TOOL"],
      ["UNVERIFIED_TASK_STATE"],
      ["OUTPUT_REVIEW_UNAVAILABLE"],
      ["TOOL_USE_STOP_BUT_NO_TOOLS", "SERVER_TASK_MARKER_WITHOUT_TOOL"],
      [],
    ])
      expect(canDeliverTextAfterExhaustedCorrections({ ...base, corrections })).toBe(false);
    const safe = { ...base, corrections: ["TOOL_USE_STOP_BUT_NO_TOOLS"] };
    expect(canDeliverTextAfterExhaustedCorrections({ ...safe, toolCallCount: 1 })).toBe(false);
    expect(
      canDeliverTextAfterExhaustedCorrections({ ...safe, requiredToolName: "update_script" }),
    ).toBe(false);
    expect(canDeliverTextAfterExhaustedCorrections({ ...safe, text: "  " })).toBe(false);
    expect(
      canDeliverTextAfterExhaustedCorrections({ ...safe, text: '<tool name="generate_image">' }),
    ).toBe(false);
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
      text: "<message>incomplete",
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
      "MALFORMED_MESSAGE_ENVELOPE",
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
