import { describe, expect, it, vi } from "vitest";
import type { EmitActionContext } from "./emit-action";
import { prepareToolAction } from "./emit-action";
import {
  buildExactListCorrection,
  buildMastraProtocolProcessor,
  detectExactListViolation,
} from "./protocol-guard";

const strictRequest =
  "在品牌说明最后追加一份交付清单，只列包装印刷、电商裁切、社交平台适配三项，前面的品牌定义不要删。";
const update = (content: string) => [
  {
    toolName: "update_script",
    args: { shapeId: "shape:definition", mode: "append", content },
  },
];
const expandedContent =
  "交付清单\n一、包装印刷\n- 补充刀版说明\n二、电商裁切\n- 补充移动端比例\n三、社交平台适配\n- 补充平台尺寸";

describe("exact list guard", () => {
  it("enforces user-authored exact lists without blocking requested per-item detail", () => {
    expect(
      detectExactListViolation(
        update("交付清单\n一、包装印刷\n二、电商裁切\n三、社交平台适配"),
        strictRequest,
      ),
    ).toBeNull();
    expect(detectExactListViolation(update(expandedContent), strictRequest)).toBe(
      "EXACT_LIST_MISMATCH",
    );
    expect(
      detectExactListViolation(
        update(expandedContent),
        `${strictRequest} 每项分别补充一个执行要点。`,
      ),
    ).toBeNull();
    expect(
      detectExactListViolation(
        update("Packaging print, Ecommerce crop, Social adaptation"),
        "Only list these three items: Packaging print, Ecommerce crop, Social adaptation.",
      ),
    ).toBeNull();
    expect(
      detectExactListViolation(
        update("一、包装印刷\n二、电商裁切\n三、社交平台适配"),
        "只列三项：包装印刷、电商裁切、社交平台适配。",
      ),
    ).toBeNull();
    expect(buildExactListCorrection()).toContain("exactly the requested item labels");
  });

  it("retries an over-expanded exact list before Mastra tool execution", () => {
    const abort = vi.fn();
    const violations: string[] = [];
    const processor = buildMastraProtocolProcessor({
      getRequiredToolName: () => "update_script",
      trustedUserText: strictRequest,
      violations,
    });

    processor.processOutputStep?.({
      toolCalls: [
        {
          toolName: "update_script",
          toolCallId: "call-list",
          args: update(expandedContent)[0]?.args,
        },
      ],
      state: {},
      abort,
      retryCount: 0,
      messageList: {},
    } as never);

    expect(violations).toEqual(["EXACT_LIST_MISMATCH"]);
    expect(abort).toHaveBeenCalledWith(expect.stringContaining("exact list"), {
      retry: true,
    });
  });

  it("rejects the same violation again at the execution trust boundary", async () => {
    const context = {
      toolResultTexts: [],
      canvasShapeIds: new Set(["shape:definition"]),
      trustedUserText: strictRequest,
    } as unknown as EmitActionContext;

    const result = await prepareToolAction(
      {
        toolUseId: "tool-exact-list",
        name: "update_script",
        input: update(expandedContent)[0]?.args ?? {},
      },
      context,
      undefined,
      true,
    );

    expect(result).toMatchObject({
      success: false,
      status: {
        status: "error",
        errorCode: "MODEL_EXACT_LIST_INVALID",
      },
    });
    expect(context.toolResultTexts[0]?.text).toContain("exactly the requested item labels");
  });
});
