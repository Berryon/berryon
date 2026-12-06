import { MastraLanguageModelV2Mock } from "@mastra/core/test-utils/llm-mock";
import { describe, expect, it, vi } from "vitest";
import { verifyCopyWithModel } from "./generation-copy-verifier";
import { unsupportedGenerationCopy } from "./generation-tool-guard";
import type { MastraModelConfig } from "./mastra-model";
import {
  buildMastraProtocolProcessor,
  detectCommittedConstraintViolation,
  detectDefinitionArtifactViolation,
  extractCommittedConstraintAnchors,
} from "./protocol-guard";
import type { EmitActionContext } from "./tool-execution";

describe("generation tool guard", () => {
  it("requires canonical identity state for a formal brand definition", () => {
    const definition = {
      toolName: "create_script",
      args: {
        title: "方向 B",
        content: "品牌、目标人群与视觉定义。",
        primaryArtifact: "即食烤鸡零售品牌定义，用于指导后续包装",
      },
    };
    const userRequest =
      "选第二个方向。请把品牌名、目标人群、核心卖点、颜色、字体气质和必须避免的表达整理成一张画布说明。";

    expect(detectDefinitionArtifactViolation([definition], userRequest)).toBe(
      "MISSING_DEFINITION_IDENTITY",
    );
    for (const committedIdentity of ["待定", "方向 B", "working title"]) {
      expect(
        detectDefinitionArtifactViolation(
          [{ ...definition, args: { ...definition.args, committedIdentity } }],
          userRequest,
        ),
      ).toBe("NON_COMMITTED_DEFINITION_IDENTITY");
    }
    expect(
      detectDefinitionArtifactViolation(
        [{ ...definition, args: { ...definition.args, committedIdentity: "开一只" } }],
        userRequest,
      ),
    ).toBe("MISSING_DEFINITION_CONSTRAINTS");
    expect(
      detectDefinitionArtifactViolation(
        [
          {
            ...definition,
            args: {
              ...definition.args,
              content: "品牌、目标人群与视觉定义。保留冷白。避免牛皮纸。",
              committedIdentity: "开一只",
              committedConstraints: { preserve: ["冷白"], avoid: ["牛皮纸"] },
            },
          },
        ],
        userRequest,
      ),
    ).toBeNull();
  });

  it("accepts concise semantic constraint labels without brittle lexical matching", () => {
    const request = "整理一份产品定义，包含颜色、字体和必须避免的表达。";
    const definition = {
      toolName: "create_script",
      args: {
        title: "产品定义",
        content: "颜色使用冷白和炭黑。必须避免牛皮纸。",
        primaryArtifact: "零售包装产品定义",
        committedConstraints: {
          preserve: ["冷白", "炭黑"],
          avoid: ["手写体"],
        },
      },
    };

    expect(detectDefinitionArtifactViolation([definition], request)).toBeNull();
    expect(
      detectDefinitionArtifactViolation(
        [
          {
            ...definition,
            args: {
              ...definition.args,
              committedConstraints: {
                preserve: ["冷白 + 炭黑"],
                avoid: ["牛皮纸"],
              },
            },
          },
        ],
        request,
      ),
    ).toBeNull();
  });

  it("blocks affirmative conflicts while allowing explicit exclusions and rule changes", () => {
    const anchors = extractCommittedConstraintAnchors({
      shapes: [
        {
          id: "shape:definition",
          type: "script",
          x: 0,
          y: 0,
          w: 400,
          h: 600,
          props: {
            committedConstraints: {
              preserve: ["冷白", "炭黑", "信号红"],
              avoid: ["牛皮纸", "手写体"],
            },
          },
        },
      ],
    });
    const append = (content: string, committedConstraints?: unknown) => [
      {
        toolName: "update_script",
        args: {
          shapeId: "shape:definition",
          mode: "append",
          content,
          ...(committedConstraints ? { committedConstraints } : {}),
        },
      },
    ];

    expect(
      detectCommittedConstraintViolation(
        append("包装印刷：使用哑光牛皮纸和烫金。"),
        "在品牌说明末尾追加交付清单。",
        anchors,
      ),
    ).toBe("COMMITTED_CONSTRAINT_CONFLICT");
    expect(
      detectCommittedConstraintViolation(
        append("包装印刷：继续避免牛皮纸和手写体。"),
        "在品牌说明末尾追加交付清单。",
        anchors,
      ),
    ).toBeNull();
    expect(
      detectCommittedConstraintViolation(
        append("包装印刷：允许使用牛皮纸。"),
        "修改品牌约束，允许使用牛皮纸。",
        anchors,
      ),
    ).toBeNull();
    expect(
      detectCommittedConstraintViolation(
        append("包装印刷：补充出血、刀版与色彩校准。", {
          preserve: ["冷白", "炭黑", "信号红"],
          avoid: ["牛皮纸", "手写体"],
        }),
        "前面的定义不要删，也不要更改已经定下来的设计规则。",
        anchors,
      ),
    ).toBe("UNAUTHORIZED_COMMITTED_CONSTRAINT_CHANGE");
    expect(
      detectCommittedConstraintViolation(
        append("总则：量产样必须与首件确认稿一致。"),
        "在交付清单末尾再追加一句总则：量产样必须与首件确认稿一致。只加这一句，前面的既定设计规则不要改。",
        anchors,
      ),
    ).toBeNull();
    expect(
      detectCommittedConstraintViolation(
        append("量产校验清单：灯杆连接公差、底座防滑测试、色温抽检。"),
        "在定义卡末尾追加量产校验清单。只加这三项。前面的既定设计规则不要更改，也不要生成图片。",
        anchors,
      ),
    ).toBeNull();
    expect(
      detectCommittedConstraintViolation(
        append("追加交付要求。", { preserve: ["冷白"], avoid: [] }),
        "在品牌说明末尾追加交付清单。",
        anchors,
      ),
    ).toBe("UNAUTHORIZED_COMMITTED_CONSTRAINT_CHANGE");
    expect(
      detectCommittedConstraintViolation(
        append("包装印刷：补充出血、刀版与色彩校准。"),
        "在品牌说明末尾追加交付清单。",
        anchors,
      ),
    ).toBeNull();
    expect(
      detectCommittedConstraintViolation(
        append("包装印刷：补充出血、刀版与色彩校准。"),
        "在品牌说明末尾追加交付清单。",
        anchors,
      ),
    ).toBeNull();
    expect(
      detectCommittedConstraintViolation(
        [
          {
            toolName: "update_script",
            args: {
              shapeId: "shape:definition",
              mode: "replace",
              content: "包装印刷：补充出血、刀版与色彩校准。",
            },
          },
        ],
        "更新品牌说明中的包装印刷交付要求。",
        anchors,
      ),
    ).toBeNull();
    expect(
      detectCommittedConstraintViolation(
        [
          {
            toolName: "create_script",
            args: {
              title: "另一个产品定义",
              content: "保留钴蓝，避免粉色。",
              primaryArtifact: "护肤品包装定义",
              committedConstraints: { preserve: ["钴蓝"], avoid: ["粉色"] },
            },
          },
        ],
        "另外创建一份护肤品包装定义。",
        anchors,
      ),
    ).toBeNull();
  });

  it("checks application-owned constraints directly without a model echo", () => {
    const abort = vi.fn();
    const violations: string[] = [];
    const processor = buildMastraProtocolProcessor({
      getRequiredToolName: () => "generate_image",
      getCommittedConstraintAnchors: () => [
        { shapeId: "shape:definition", preserve: ["冷白"], avoid: ["牛皮纸"] },
      ],
      trustedUserText: "沿用当前品牌定义做一张零售包装图。",
      violations,
    });

    processor.processOutputStep?.({
      toolCalls: [
        {
          toolName: "generate_image",
          toolCallId: "call-constraints",
          args: {
            prompt: "Create a cold-white retail package with clean sans-serif typography.",
            artifactIntent: "retail packaging hero",
          },
        },
      ],
      state: {},
      abort,
      retryCount: 0,
      messageList: {},
    } as never);

    expect(violations).toEqual([]);
    expect(abort).not.toHaveBeenCalled();
  });

  it("uses the Mastra processor to retry committed-constraint conflicts before execution", () => {
    const abort = vi.fn();
    const violations: string[] = [];
    const processor = buildMastraProtocolProcessor({
      getRequiredToolName: () => "update_script",
      getCommittedConstraintAnchors: () => [
        { shapeId: "shape:definition", preserve: ["冷白"], avoid: ["牛皮纸"] },
      ],
      trustedUserText: "在品牌说明最后追加交付清单。",
      violations,
    });

    processor.processOutputStep?.({
      toolCalls: [
        {
          toolName: "update_script",
          toolCallId: "call-constraints",
          args: {
            shapeId: "shape:definition",
            mode: "append",
            content: "包装印刷：采用哑光牛皮纸。",
          },
        },
      ],
      state: {},
      abort,
      retryCount: 0,
      messageList: {},
    } as never);

    expect(violations).toEqual(["COMMITTED_CONSTRAINT_CONFLICT"]);
    expect(abort).toHaveBeenCalledWith(expect.stringContaining("forbidden"), {
      retry: true,
    });
  });
});

describe("printed copy grounding", () => {
  function context(copySources: string[], verifyCopy = vi.fn()): EmitActionContext {
    return { copySources, verifyCopy } as unknown as EmitActionContext;
  }

  it.each([
    ["￥２８", "¥28"],
    ["€ 25", "EUR25"],
    ["May 12", "May   12"],
    ["5月12日", "５月１２日"],
    ["Buy one, get one", "Buy one, get one"],
    ["买一送一", "买一送一"],
  ])("accepts supplied copy %s without another model call", async (source, copy) => {
    const ctx = context([source]);
    const cards = vi.fn();
    expect(await unsupportedGenerationCopy([copy], ctx, cards)).toEqual([]);
    expect(ctx.verifyCopy).not.toHaveBeenCalled();
    expect(cards).not.toHaveBeenCalled();
  });

  it.each([
    ["May 12, 2026", "12 May 2026", "$19", "Sundays only", "Made in France"],
    ["2026年5月12日", "二〇二六年五月十二日", "19元", "仅限周日", "法国制造"],
  ])(
    "requires quoted support for each unresolved line around %s",
    async (source, equivalent, ...invented) => {
      const ctx = context(
        [source],
        vi
          .fn()
          .mockResolvedValue([
            { index: 0, supported: true, quote: source },
            ...invented.map((_, i) => ({ index: i + 1, supported: false, quote: "" })),
          ]),
      );
      const proposed = [equivalent, ...invented];
      expect(await unsupportedGenerationCopy([source, ...proposed], ctx, vi.fn())).toEqual(
        invented,
      );
      expect(ctx.verifyCopy).toHaveBeenCalledExactlyOnceWith(proposed, [source]);
    },
  );

  it("requires the whole amount or an evidence-backed verdict", async () => {
    const ctx = context(
      ["USD 120"],
      vi.fn().mockResolvedValue([{ index: 0, supported: true, quote: "USD 12 approved" }]),
    );
    expect(await unsupportedGenerationCopy(["USD 12"], ctx, vi.fn())).toEqual(["USD 12"]);
  });

  it.each([[], [{ index: 0, supported: true, quote: "" }], new Error("offline")])(
    "fails closed on unavailable evidence",
    async (value) => {
      const review = vi.fn();
      if (value instanceof Error) review.mockRejectedValue(value);
      else review.mockResolvedValue(value);
      expect(
        await unsupportedGenerationCopy(["Free shipping"], context(["Poster"], review), vi.fn()),
      ).toEqual(["Free shipping"]);
    },
  );

  it("uses selected asset text and user-stated reference cards without admitting unrelated canvas metadata", async () => {
    const ctx = context(
      ["poster"],
      vi.fn().mockResolvedValue([
        { index: 0, supported: true, quote: "USD 25" },
        { index: 1, supported: false, quote: "" },
        { index: 2, supported: false, quote: "" },
      ]),
    );
    ctx.canvasContext = {
      shapes: [
        { id: "a", props: { text: "主标题", src: "ignored-url" } },
        { id: "b", props: { text: "other poster" } },
      ],
      selectedShapeIds: ["a"],
    } as unknown as EmitActionContext["canvasContext"];
    const cards = vi.fn().mockResolvedValue(["USD 25"]);
    const missing = await unsupportedGenerationCopy(
      ["主标题", "USD 25", "other poster", "ignored-url"],
      ctx,
      cards,
    );
    expect(cards).toHaveBeenCalledExactlyOnceWith(["a"]);
    expect(missing).toEqual(["other poster", "ignored-url"]);
  });
});

it("uses one isolated verifier turn for a paraphrase before accepting its evidence", async () => {
  const source = "The doors open at noon.";
  const model = new MastraLanguageModelV2Mock({
    doGenerate: async () => ({
      content: [
        {
          type: "tool-call",
          toolCallId: "review",
          toolName: "verify_visible_copy",
          input: JSON.stringify({ results: [{ index: 0, supported: true, quote: source }] }),
        },
      ],
      finishReason: "tool-calls",
      usage: { inputTokens: 1, outputTokens: 1, totalTokens: 2 },
      warnings: [],
    }),
  });
  const review = verifyCopyWithModel(
    {
      model: model as unknown as MastraModelConfig["model"],
      identity: { provider: "mock", model: "mock", protocol: "openai-chat-completions" },
    },
    new AbortController().signal,
  );
  const ctx = { copySources: [source], verifyCopy: review } as EmitActionContext;
  expect(await unsupportedGenerationCopy(["Doors open 12:00"], ctx, vi.fn())).toEqual([]);
  expect(model.doGenerateCalls).toHaveLength(1);
  expect(model.doGenerateCalls[0]).toMatchObject({
    toolChoice: { type: "tool", toolName: "verify_visible_copy" },
    maxOutputTokens: 2500,
  });
});
