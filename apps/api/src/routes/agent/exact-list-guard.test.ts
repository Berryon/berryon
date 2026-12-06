import { describe, expect, it } from "vitest";
import { DocumentReviewReceipts, documentViolation } from "./definition-tool-guard";
import { type EmitActionContext, prepareToolAction } from "./emit-action";
import { type ReviewOutput, reviewStep } from "./output-review";
import { acceptOutput } from "./output-review.test-helpers";

describe("reviewed script tools", () => {
  const id = "list";
  const input = { reply: "", evidence: [], constraints: [], ledgerAvailable: false };
  it.each([
    "Exactly two seasonal options.",
    "Give me a pair of seasonal options.",
    "给我两个季节选项。",
  ])("compares the rendered items with the request: %s", async (userMessage) => {
    const review: ReviewOutput = async (data) => ({
      ...(await acceptOutput(data)),
      documents: [{ callId: id, issue: "none", requiredFields: [], requestedCount: 2 }],
    });
    const check = (content: unknown) =>
      reviewStep(
        {
          ...input,
          userMessage,
          calls: [{ toolCallId: id, toolName: "update_script", args: { content } }],
        },
        review,
      );
    expect(await check({ items: ["Spring", "夏季"] })).toBeNull();
    expect(await check({ items: ["Spring", "夏季", "Autumn"] })).toBe("EXACT_LIST_MISMATCH");
    expect(await check({ items: ["Spring\n- Autumn", "夏季"] })).toBe("EXACT_LIST_MISMATCH");
    expect(await check("Spring, Summer")).toBe("EXACT_LIST_MISMATCH");
  });
  it.each(["Discuss possible names.", "聊聊可以取什么名字。"])(
    "allows an ordinary note: %s",
    async (userMessage) => {
      expect(
        await reviewStep(
          {
            ...input,
            userMessage,
            calls: [{ toolCallId: id, toolName: "create_script", args: { content: "Some ideas" } }],
          },
          acceptOutput,
        ),
      ).toBeNull();
    },
  );
  it.each([
    "Commit the identity and exclusions.",
    "Settle on a name and forbidden cues.",
    "定下名字和禁用元素。",
  ])("checks the actual definition fields: %s", async (userMessage) => {
    const review: ReviewOutput = async (data) => ({
      ...(await acceptOutput(data)),
      documents: [
        {
          callId: id,
          issue: "none",
          requiredFields: ["primaryArtifact", "committedIdentity", "avoid"],
          requestedCount: null,
        },
      ],
    });
    const check = (args: unknown) =>
      reviewStep(
        { ...input, userMessage, calls: [{ toolCallId: id, toolName: "create_script", args }] },
        review,
      );
    expect(await check({})).toBe("MISSING_PRIMARY_ARTIFACT");
    expect(await check({ primaryArtifact: "A/B testing handbook" })).toBe(
      "MISSING_DEFINITION_IDENTITY",
    );
    expect(
      await check({ primaryArtifact: "A/B testing handbook", committedIdentity: "Or Else" }),
    ).toBe("MISSING_DEFINITION_CONSTRAINTS");
    expect(
      await check({
        primaryArtifact: "A/B testing handbook",
        committedIdentity: "Or Else",
        committedConstraints: { avoid: ["serif type"] },
      }),
    ).toBeNull();
  });
  it.each([
    "AMBIGUOUS_PRIMARY_ARTIFACT",
    "NON_COMMITTED_DEFINITION_IDENTITY",
    "UNAUTHORIZED_COMMITTED_CONSTRAINT_CHANGE",
    "COMMITTED_CONSTRAINT_CONFLICT",
    "EXACT_LIST_MISMATCH",
  ] as const)("enforces the reviewer's semantic finding: %s", (issue) => {
    expect(
      documentViolation({}, { callId: id, issue, requiredFields: [], requestedCount: null }),
    ).toBe(issue);
  });
  it("writes only the reviewed item array and rejects substitution", async () => {
    const args = { shapeId: "shape:doc", content: { items: ["Spring", "夏季"] }, mode: "append" };
    const documentReceipts = new DocumentReviewReceipts();
    documentReceipts.record([{ toolCallId: id, toolName: "update_script", args }]);
    const ctx = {
      canvasShapeIds: new Set(["shape:doc"]),
      toolResultTexts: [],
      documentReceipts,
    } as unknown as EmitActionContext;
    const prepare = (input: typeof args) =>
      prepareToolAction({ toolUseId: id, name: "update_script", input }, ctx, undefined, true);
    expect(await prepare(args)).toMatchObject({
      success: true,
      action: { tool: { input: { content: "- Spring\n- 夏季" } } },
    });
    expect(await prepare({ ...args, content: { items: ["Spring", "Winter"] } })).toMatchObject({
      success: false,
      status: { errorCode: "MODEL_DOCUMENT_REVIEW_REQUIRED" },
    });
  });
});
