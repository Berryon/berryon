import fc from "fast-check";
import { expect, it } from "vitest";
import { buildAgentRuntimeFailure } from "./mastra-runtime-error";
import { submittedGenerationNotice, type ToolRecord } from "./mastra-runtime-result";

it("never encourages replay after submission, even when the response itself fails", () => {
  fc.assert(
    fc.property(fc.boolean(), fc.boolean(), fc.string(), (timedOut, zh, detail) => {
      const failure = buildAgentRuntimeFailure({
        error: new Error(detail),
        timedOut,
        timeoutMs: 1,
        userMessage: zh ? "生成图片" : "Generate",
        submittedGenerationTask: true,
      });
      expect(failure.retryable).toBe(false);
      expect(failure.userMessage).toContain(zh ? "已提交" : "submitted");
    }),
  );
});

it("requires a one-to-one match between tool calls and execution receipts", () => {
  fc.assert(
    fc.property(
      fc.uuid(),
      fc.uuid(),
      fc.constantFrom("image", "video"),
      (id, taskId, mediaType) => {
        const name = `generate_${mediaType}`;
        const call = { id, name, args: {} };
        const record: ToolRecord = {
          tool: { toolUseId: id, name, input: {} },
          resultText: "",
          status: {
            toolName: name,
            toolCallId: id,
            status: "pending",
            taskId,
            generationTask: { taskId, mediaType, status: "queued" },
          },
        };
        expect(submittedGenerationNotice([call], [record], "en")).toBeDefined();
        expect(submittedGenerationNotice([call], [record, record], "en")).toBeUndefined();
        expect(
          submittedGenerationNotice(
            [call],
            [{ ...record, status: { ...record.status, toolCallId: `${id}-other` } }],
            "en",
          ),
        ).toBeUndefined();
      },
    ),
  );
});
