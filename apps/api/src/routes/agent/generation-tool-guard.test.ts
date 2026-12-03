import { describe, expect, it, vi } from "vitest";
import { testBrandContext } from "./brand-context.fixture";
import {
  buildGenerationIdentityContinuityCorrection,
  committedGenerationFacts,
  detectGenerationIdentityContinuityViolation,
  detectGenerationProvenanceViolation,
  extractCommittedIdentityAnchors,
  groundGenerationIdentityContinuity,
  unsupportedGenerationCopy,
} from "./generation-tool-guard";
import {
  buildMastraProtocolProcessor,
  detectCommittedConstraintViolation,
  detectDefinitionArtifactViolation,
  extractCommittedConstraintAnchors,
} from "./protocol-guard";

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

  it("blocks paid generation that generalizes one committed canvas identity", () => {
    const identityAnchors = extractCommittedIdentityAnchors({
      shapes: [
        {
          id: "shape:brief",
          type: "script",
          x: 0,
          y: 0,
          w: 400,
          h: 600,
          props: {
            primaryArtifact: "即食烤鸡品牌定义画布说明，用于指导后续包装设计",
            committedIdentity: "辣姐 Hot Sis",
          },
        },
        {
          id: "shape:existing",
          type: "image",
          x: 440,
          y: 0,
          w: 320,
          h: 320,
          props: {
            artifactIntent: "Hot Sis / 辣姐品牌的电商首屏",
          },
        },
      ],
    });
    expect(identityAnchors).toEqual([["辣姐", "hot", "sis"]]);
    expect(
      extractCommittedIdentityAnchors({
        shapes: [
          {
            id: "shape:format",
            type: "script",
            x: 0,
            y: 0,
            w: 400,
            h: 600,
            props: { primaryArtifact: "社交媒体海报，画幅使用「1:1」，面向新品发布。" },
          },
        ],
      }),
    ).toEqual([]);
    expect(
      detectGenerationIdentityContinuityViolation(
        [
          {
            toolName: "generate_image",
            args: {
              prompt: "Create shelf-ready packaging with the brand name in large type.",
              artifactIntent: "辣姐 Hot Sis packaging hero",
            },
          },
        ],
        "按这份定义做一张包装主视觉。",
        identityAnchors,
      ),
    ).toBe("MISSING_COMMITTED_IDENTITY");
    expect(
      detectGenerationIdentityContinuityViolation(
        [
          {
            toolName: "generate_image",
            args: {
              prompt: "Create shelf-ready Hot Sis packaging for the 辣姐品牌.",
              artifactIntent: "same brand packaging hero",
            },
          },
        ],
        "按这份定义做一张包装主视觉。",
        identityAnchors,
      ),
    ).toBe("MISSING_COMMITTED_IDENTITY");
    expect(
      detectGenerationIdentityContinuityViolation(
        [
          {
            toolName: "generate_image",
            args: {
              prompt: "Create shelf-ready Hot Sis packaging for the 辣姐品牌.",
              artifactIntent: "辣姐 Hot Sis packaging hero",
            },
          },
        ],
        "沿用同一套品牌系统。",
        identityAnchors,
      ),
    ).toBeNull();
    expect(
      detectGenerationIdentityContinuityViolation(
        [
          {
            toolName: "generate_image",
            args: { prompt: "Create a new identity.", artifactIntent: "new packaging" },
          },
        ],
        "换一个品牌，重新做包装。",
        identityAnchors,
      ),
    ).toBeNull();
    expect(buildGenerationIdentityContinuityCorrection()).toContain("provider prompt");
    expect(
      groundGenerationIdentityContinuity(
        "generate_image",
        {
          prompt: "Create shelf-ready packaging with a large brand name.",
          artifactIntent: "retail packaging hero",
        },
        "按这份定义做一张包装主视觉。",
        {
          shapes: [
            {
              id: "shape:brief",
              type: "script",
              x: 0,
              y: 0,
              w: 400,
              h: 600,
              props: { committedIdentity: "辣姐 Hot Sis" },
            },
          ],
        },
      ),
    ).toMatchObject({
      prompt: expect.stringContaining("辣姐 Hot Sis"),
      artifactIntent: expect.stringContaining("辣姐 Hot Sis"),
    });
  });

  it("grounds the provider identity when optional artifact metadata is absent", () => {
    const grounded = groundGenerationIdentityContinuity(
      "generate_image",
      { prompt: "Create shelf-ready packaging with a large brand name." },
      "按这份定义做一张包装主视觉。",
      {
        shapes: [
          {
            id: "shape:brief",
            type: "script",
            x: 0,
            y: 0,
            w: 400,
            h: 600,
            props: { committedIdentity: "辣姐 Hot Sis" },
          },
        ],
      },
    );

    expect(grounded.prompt).toContain('"辣姐 Hot Sis"');
    expect(grounded).not.toHaveProperty("artifactIntent");
    expect(
      detectGenerationIdentityContinuityViolation(
        [{ toolName: "generate_image", args: grounded }],
        "按这份定义做一张包装主视觉。",
        [["辣姐", "hot", "sis"]],
      ),
    ).toBeNull();
    expect(
      detectGenerationIdentityContinuityViolation(
        [{ toolName: "generate_image", args: { prompt: "Create same-brand packaging." } }],
        "按这份定义做一张包装主视觉。",
        [["辣姐", "hot", "sis"]],
      ),
    ).toBe("MISSING_COMMITTED_IDENTITY");
  });

  it("requires disambiguation only when the user has not named one of multiple identities", () => {
    const anchors = [["辣姐"], ["开一只"]];
    const toolCalls = [
      {
        toolName: "generate_image",
        args: {
          prompt: "Create 开一只 retail packaging.",
          artifactIntent: "开一只 packaging hero",
        },
      },
    ];

    expect(
      detectGenerationIdentityContinuityViolation(toolCalls, "沿用「开一只」品牌做包装。", anchors),
    ).toBeNull();
    expect(
      detectGenerationIdentityContinuityViolation(toolCalls, "沿用当前品牌做包装。", anchors),
    ).toBe("AMBIGUOUS_COMMITTED_IDENTITY");
    expect(buildGenerationIdentityContinuityCorrection("AMBIGUOUS_COMMITTED_IDENTITY")).toContain(
      "multiple committed identities",
    );
  });

  it("defers resolvable missing identity to deterministic execution grounding", () => {
    const abort = vi.fn();
    const violations: string[] = [];
    const processor = buildMastraProtocolProcessor({
      getRequiredToolName: () => "generate_image",
      getCommittedIdentityAnchors: () => [["辣姐", "hot", "sis"]],
      trustedUserText: "基于当前定义生成包装。",
      violations,
    });

    processor.processOutputStep?.({
      toolCalls: [
        {
          toolName: "generate_image",
          toolCallId: "call-identity",
          args: {
            prompt: "Create retail packaging with a large brand name.",
            artifactIntent: "辣姐 Hot Sis packaging hero",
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
  const check = (prompt: string, source = "") =>
    detectGenerationProvenanceViolation([{ toolName: "generate_image", args: { prompt } }], source);

  it.each([
    ["ramen menu", "¥28", "￥２８"],
    ["tea menu", "RMB 38", "38元"],
    ["coffee menu", "$19.99", "USD 19.99"],
    ["bistro menu", "€15", "EUR 15.00"],
    ["bakery window", "OPEN 09:00–17:00", "营业时间 9:00 AM - 5:00 PM"],
    ["café card", "每日 8:00-20:00", "每天 8:00–20:00"],
    ["book fair", "Sat–Sun", "Saturday to Sunday"],
    ["bookstore poster", "周一至周五", "周一至周五"],
    ["concert ticket", "May 12", "Play on May 12."],
    ["author signing", "Oct 15–18", "October 15th-18th"],
    ["summer festival", "12 May 2026", "2026年5月12日"],
    ["poster copy", "printed date: May 12", "5月12日"],
    ["gallery opening", "2026年5月1日", "2026-05-01"],
    ["poetry reading", "10月1日", "10月1日"],
    ["skincare launch", "50% OFF", "50% off"],
    ["bakery card", "买一送一", "买一送一"],
    ["lunch special", "全场8折", "全场8折"],
    ["launch banner", "限时特惠", "限时特惠"],
    ["online bookstore", "FREE SHIPPING", "Free shipping"],
    ["cosmetics offer", "立减20", "立减20"],
    ["concert flyer", "www.beat.test", "www.beat.test"],
    ["album insert", "@nightshift", "@nightshift"],
    ["ticket office", "box@beat.test", "box@beat.test"],
    ["bakery map", "No. 18 Willow St.", "No. 18 Willow St."],
    ["bookshop card", "(415) 555-0191", "415-555-0191"],
    ["skincare label", "Made in France", "Made in France"],
    ["bakery seal", "Est. 1981", "Founded in 1981"],
  ])("checks supplied and invented lettering for %s (%s)", (artifact, claim, source) => {
    const prompt = `Design a ${artifact}. Print “${claim}”.`;
    expect(check(prompt)).toBe("UNSUPPORTED_FACTUAL_MARKER");
    expect(check(prompt, source)).toBeNull();
  });

  it.each([
    "3:4 portrait, 16:9 landscape, 1:1 crop, 9:16 aspect ratio. Export 1024x1024.",
    "Use #68101E, 60% negative space, 50% opacity; 50mm f/2.8 at ISO 1600, 300dpi.",
    "Use warm 5pm golden-hour sunlight or soft morning light. Show 3 steps and 2 cups.",
    'Headline "Bloom", warm 5pm golden-hour sunlight, use reference image https://assets.example/a.png.',
    "Remove the price ¥29. Do not print @newsletter.",
    "Use 50% off-white negative space and a 1920x1080 canvas.",
    "Use a 1970s-inspired composition in a 1024x1024 frame.",
    "Use established design conventions since the photo is already cropped.",
  ])("accepts art direction and exclusions: %s", (prompt) => {
    expect(check(prompt)).toBeNull();
  });

  it("rejects changed facts while preserving the approved price and art direction", () => {
    const calls = [
      { toolName: "generate_image", args: { prompt: "Print ¥28 and USD 12 at 50% opacity." } },
    ];
    const correction = unsupportedGenerationCopy(calls, "28元 and USD 120").join("");
    expect(correction).toContain("USD 12");
    expect(correction).not.toContain("¥28");
    expect(correction).not.toContain("opacity");
  });

  it("applies an explicit title-only constraint to a labeled extra line", () => {
    expect(check('Title: "Bread". Footer: "Meet your baker".', "Title only: Bread")).toBe(
      "UNSUPPORTED_FACTUAL_MARKER",
    );
    expect(check('Title: "Bread". Use a "rustic" finish.', "Title only: Bread")).toBeNull();
    expect(
      check('Footer: "Meet your baker".', "Title only: Bread\nNow add a friendly footer."),
    ).toBeNull();
  });

  it("grounds committed text without copying asset metadata or kit exclusions", () => {
    const source = committedGenerationFacts(
      { ...testBrandContext, mustUse: ["Print ￥32."], avoid: ["FREE SHIPPING"] },
      {
        shapes: [
          {
            id: "menu",
            type: "text",
            x: 0,
            y: 0,
            w: 20,
            h: 40,
            props: { text: "周一至周五", src: "https://assets.example/cake.png" },
          },
        ],
      },
    );
    expect(check("Print 32元 and 周一至周五.", source)).toBeNull();
    expect(check("Print FREE SHIPPING.", source)).toBe("UNSUPPORTED_FACTUAL_MARKER");
    expect(check('Print "https://assets.example/cake.png".', source)).toBe(
      "UNSUPPORTED_FACTUAL_MARKER",
    );
  });
});
