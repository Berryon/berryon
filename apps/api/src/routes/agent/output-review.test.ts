import { MastraLanguageModelV2Mock } from "@mastra/core/test-utils/llm-mock";
import { expect, it, vi } from "vitest";
import type { AgentModelAdapter, AgentModelSessionRequest } from "../../lib/agent-model/types";
import { appLogger } from "../../lib/logger";
import {
  isInventoryReply,
  needsInventoryCorrection,
  renderInventory,
} from "./deliverables/progress";
import type { MastraModelConfig } from "./mastra-model";
import {
  actionEvidence,
  type ReviewOutput,
  reviewStep,
  reviewWithAdapter,
  reviewWithModel,
} from "./output-review";
import { acceptOutput } from "./output-review.test-helpers";

const empty = {
  calls: [],
  evidence: [],
  constraints: [],
  ledgerAvailable: false,
  reply: "The proof is ready.",
  userMessage: "Check the proof.",
};
const verdict = {
  claims: [{ kind: "completion", action: "image_generate", evidenceId: "task:proof" }],
  documents: [],
  inventory: false,
  wrongLanguage: false,
};
const submitted = {
  id: "proof",
  type: "image_generate",
  status: "queued",
  artifactIntent: "proof",
};

it("consumes a forced native tool result and verifies the actual task state", async () => {
  const model = new MastraLanguageModelV2Mock({
    doGenerate: async () => ({
      content: [
        {
          type: "tool-call",
          toolCallId: "r",
          toolName: "review_agent_output",
          input: JSON.stringify(verdict),
        },
      ],
      finishReason: "tool-calls",
      usage: { inputTokens: 12, outputTokens: 4, totalTokens: 16 },
      warnings: [],
    }),
  });
  const review = reviewWithModel(
    {
      model: model as unknown as MastraModelConfig["model"],
      identity: { model: "fixture", protocol: "test", provider: "test" },
    },
    new AbortController().signal,
    [
      { role: "assistant", content: "Older unrelated idea" },
      { role: "assistant", content: "Plan for 山野茶社: hero, two scenes, two benefits" },
      { role: "user", content: "Make a checklist from that plan" },
    ],
  );
  const evidence = actionEvidence(
    [
      {
        type: "action",
        action: {
          toolCallId: "call",
          taskId: "proof",
          type: "generate_image",
          status: "success",
          label: "submit",
        },
      },
    ],
    [submitted],
  );
  expect(evidence).toHaveLength(1);
  expect(await reviewStep({ ...empty, evidence }, review)).toBe("COMPLETION_CLAIM_WITHOUT_TOOL");
  expect(model.doGenerateCalls).toHaveLength(1);
  expect(JSON.stringify(model.doGenerateCalls[0]?.prompt)).toContain("task:proof");
  expect(model.doGenerateCalls[0]?.toolChoice).toMatchObject({
    type: "tool",
    toolName: "review_agent_output",
  });
  expect(
    await reviewStep(
      { ...empty, evidence: actionEvidence([], [{ ...submitted, status: "succeeded" }]) },
      review,
    ),
  ).toBeNull();
  expect(JSON.stringify(model.doGenerateCalls[0]?.prompt)).not.toContain("山野茶社");
  await review({
    ...empty,
    reply: "",
    documents: ["note"],
    calls: [{ toolName: "create_script", toolCallId: "note", args: {} }],
  });
  const prompt = JSON.stringify(model.doGenerateCalls.at(-1)?.prompt);
  expect(prompt).toContain("Plan for 山野茶社");
  expect(prompt).not.toContain("Older unrelated idea");
});

it("requires a task record even for a legacy successful submission without its task ID", () => {
  expect(
    actionEvidence([
      {
        type: "action",
        action: {
          toolCallId: "old-call",
          type: "generate_image",
          status: "success",
          label: "submit",
        },
      },
    ]),
  ).toEqual([]);
});

it("sends the same native verdict schema through a portable adapter and rejects missing tool results", async () => {
  const createSession = vi.fn((_request: AgentModelSessionRequest) => ({
    streamTurn: () => ({ final: async () => ({ toolCalls: [] }) }),
  }));
  const review = reviewWithAdapter({
    identity: { provider: "test", model: "fixture", protocol: "test" },
    createSession,
  } as unknown as AgentModelAdapter);
  expect(await reviewStep({ ...empty, evidence: actionEvidence([], [submitted]) }, review)).toBe(
    "OUTPUT_REVIEW_UNAVAILABLE",
  );
  expect(createSession).toHaveBeenCalledTimes(1);
  expect(createSession.mock.calls[0]?.[0]).toMatchObject({
    requiredToolName: "review_agent_output",
    disableParallelToolCalls: true,
    tools: [
      {
        name: "review_agent_output",
        inputSchema: {
          type: "object",
          required: ["claims", "inventory", "wrongLanguage", "documents"],
        },
      },
    ],
  });
});

it.each(["先发起这个任务。", "I’ll submit it now."])(
  "grounds a promise in the matching proposed operation: %s",
  async (reply) => {
    const review: ReviewOutput = async (data) => ({
      ...(await acceptOutput(data)),
      claims: [{ kind: "promise", action: "generate_image", evidenceId: "c" }],
    });
    const input = {
      ...empty,
      reply,
      calls: [{ toolCallId: "c", toolName: "generate_image", args: { prompt: "proof" } }],
    };
    expect(await reviewStep(input, review)).toBeNull();
    expect(
      await reviewStep(
        { ...input, calls: [{ ...input.calls[0], toolName: "read_canvas" }] },
        review,
      ),
    ).toBe("ACTION_CLAIM_WITHOUT_TOOL");
  },
);

it("lets a text-only step offer or ask, but still corrects a claimed completion", async () => {
  const withClaims =
    (...claims: Awaited<ReturnType<ReviewOutput>>["claims"]): ReviewOutput =>
    async (data) => ({ ...(await acceptOutput(data)), claims });
  const evidence = actionEvidence([], [submitted]);
  // A conditional offer carries no action claim, so a text-only step passes.
  expect(
    await reviewStep(
      { ...empty, evidence, reply: "Tell me the size and I'll generate it." },
      withClaims(),
    ),
  ).toBeNull();
  // An unconditional promise to act now without the matching call is still corrected.
  expect(
    await reviewStep(
      { ...empty, evidence, reply: "I'll generate the poster now." },
      withClaims({ kind: "promise", action: "generate_image", evidenceId: null }),
    ),
  ).toBe("ACTION_CLAIM_WITHOUT_TOOL");
  expect(
    await reviewStep(
      { ...empty, evidence, reply: "I generated the poster." },
      withClaims({ kind: "completion", action: "generate_image", evidenceId: null }),
    ),
  ).toBe("COMPLETION_CLAIM_WITHOUT_TOOL");
});

it.each([
  ["read_canvas", {}, null],
  ["fs_read", { path: "/brand/kit.md" }, null],
  ["fs_read", { path: "/tasks/index.md" }, "OUTPUT_REVIEW_UNAVAILABLE"],
  ["decompose_image", { mode: "information" }, null],
  ["generate_image", {}, "OUTPUT_REVIEW_UNAVAILABLE"],
  ["move_shape", {}, "OUTPUT_REVIEW_UNAVAILABLE"],
] as const)("applies the outage policy to %s with %j", async (toolName, args, expected) => {
  const review = vi.fn().mockRejectedValue(new Error("deadline exceeded"));
  expect(
    await reviewStep({ ...empty, calls: [{ toolCallId: "call", toolName, args }] }, review),
  ).toBe(expected);
  expect(review).toHaveBeenCalledTimes(1);
});

it.each([
  ["TimeoutError", "timeout"],
  ["AbortError", "aborted"],
  ["AI_InvalidToolInputError", "invalid_verdict"],
  ["Error", "request_failed"],
])("logs only a bounded review failure reason for %s", async (name, reason) => {
  const warn = vi.spyOn(appLogger, "warn").mockImplementation(() => {});
  try {
    const review = vi.fn().mockRejectedValue(Object.assign(new Error("private body"), { name }));
    await reviewStep(
      {
        ...empty,
        calls: [{ toolCallId: "id", toolName: "generate_image", args: { prompt: "private body" } }],
      },
      review,
    );
    expect(warn).toHaveBeenCalledWith(
      expect.objectContaining({ reason }),
      "Output review unavailable",
    );
    expect(JSON.stringify(warn.mock.calls)).not.toContain("private body");
  } finally {
    warn.mockRestore();
  }
});

it("checks silent document proposals and allows them through on an outage", async () => {
  const review = vi.fn().mockRejectedValue(new Error("deadline exceeded"));
  expect(
    await reviewStep(
      {
        ...empty,
        reply: "",
        calls: [{ toolCallId: "script", toolName: "update_script", args: {} }],
      },
      review,
    ),
  ).toBeNull();
  expect(review).toHaveBeenCalledTimes(1);
});

it("checks claimed amounts and task status against the matching server record", async () => {
  const evidence = actionEvidence(
    [],
    [
      {
        ...submitted,
        chargeReceipt: {
          reservationStatus: "reserved",
          reservedMicroUsd: 400_000,
          chargedMicroUsd: null,
          refundedMicroUsd: null,
        },
      },
    ],
  );
  const check = (claim: Awaited<ReturnType<ReviewOutput>>["claims"][number]) =>
    reviewStep({ ...empty, evidence }, async (input) => ({
      ...(await acceptOutput(input)),
      claims: [claim],
    }));
  const task = { action: "image_generate", evidenceId: "task:proof" };
  expect(await check({ ...task, kind: "charge", field: "reserved", amountUsd: 0.4 })).toBeNull();
  // Replies round to the cent; half a cent either way still matches.
  expect(await check({ ...task, kind: "charge", field: "reserved", amountUsd: 0.404 })).toBeNull();
  expect(await check({ ...task, kind: "charge", field: "reserved", amountUsd: 0.41 })).toBe(
    "UNVERIFIED_TASK_STATE",
  );
  expect(await check({ ...task, kind: "charge", field: "charged", amountUsd: 0.4 })).toBe(
    "UNVERIFIED_TASK_STATE",
  );
  expect(await check({ ...task, kind: "charge", field: "refunded", amountUsd: 0 })).toBe(
    "UNVERIFIED_TASK_STATE",
  );
  expect(await check({ ...task, kind: "taskStatus", status: "queued" })).toBeNull();
  expect(await check({ ...task, kind: "taskStatus", status: "running" })).toBe(
    "UNVERIFIED_TASK_STATE",
  );
});

it("renders composition and inventory markers solely from the ledger", () => {
  const pack = {
    title: "Campaign",
    deliverableId: "d",
    slots: [
      {
        slotKey: "a",
        name: "Poster",
        chineseName: "宣传海报",
        state: "ready" as const,
        filename: "poster.png",
        dependsOn: [],
        composition: "campaign-source-and-type" as const,
      },
    ],
  };
  const composition = "<message>[Deliverable composition]</message>";
  expect(isInventoryReply(composition)).toBe(true);
  expect(renderInventory([pack], composition, "中文")).toContain("poster.png 的合成记录");
  expect(renderInventory([], composition, "English")).toContain("do not establish");
  expect(renderInventory([pack])).toContain("1 of 1 files available");
  const chinese = { tag: "zh", name: "Chinese", source: "history" as const };
  expect(renderInventory([pack], undefined, chinese)).toContain("共 1 个文件，1 个可用");
  expect(renderInventory([pack], undefined, chinese)).toContain("已就绪");
  expect(renderInventory([pack], undefined, chinese)).toContain("宣传海报");
  expect(renderInventory([], undefined, chinese)).toBe("尚未提交任何交付文件。");
  for (const reply of ["Ready [Deliverable inventory]", "已就绪 [Deliverable composition]"])
    expect(needsInventoryCorrection(reply, [pack])).toBe(true);
  for (const reply of ["Design a progress bar", "画一个进度条"])
    expect(needsInventoryCorrection(reply, [pack])).toBe(false);
});

it("accepts submission independently of completion, and excludes unrelated successes", async () => {
  const evidence = actionEvidence(
    [
      {
        type: "action",
        action: { toolCallId: "read", type: "read_canvas", status: "success", label: "Inspect" },
      },
    ],
    [submitted],
  );
  const check = (claim: Awaited<ReturnType<ReviewOutput>>["claims"][number]) =>
    reviewStep({ ...empty, evidence }, async (input) => ({
      ...(await acceptOutput(input)),
      claims: [claim],
    }));
  expect(
    await check({ kind: "submission", action: "image_generate", evidenceId: "task:proof" }),
  ).toBeNull();
  expect(
    await check({ kind: "completion", action: "generate_image", evidenceId: "tool:read" }),
  ).toBe("COMPLETION_CLAIM_WITHOUT_TOOL");
});

it.each([
  ["en", "原稿已经收到。", "We can keep “原稿” as the printed label."],
  ["zh", "I can see your draft.", "可以保留标题 Design Matters。"],
  ["en", "我看到这份草图了。", "The typography works."],
])("uses the semantic conversation-language verdict for %s", async (tag, mismatch, mixed) => {
  const language = { tag, name: tag === "en" ? "English" : "Chinese", source: "current" as const };
  const review = vi
    .fn<ReviewOutput>()
    .mockResolvedValueOnce({ claims: [], documents: [], inventory: false, wrongLanguage: true })
    .mockResolvedValueOnce({ claims: [], documents: [], inventory: false, wrongLanguage: false });
  expect(
    await reviewStep({ ...empty, priorTools: "read", language, reply: mismatch }, review),
  ).toBe("RESPONSE_LANGUAGE_MISMATCH");
  expect(
    await reviewStep({ ...empty, priorTools: "read", language, reply: mixed }, review),
  ).toBeNull();
  expect(review).toHaveBeenLastCalledWith(expect.objectContaining({ language, reply: mixed }));
});

it("accepts a description of a canvas edit but not a claim that media was generated", async () => {
  const review = (action: string, status: string) =>
    reviewStep(
      {
        ...empty,
        reply: "I built three shots.",
        evidence: [{ id: "tool:edit", action: "edit_flow", source: "tool", status }],
      },
      async () => ({
        ...verdict,
        claims: [{ kind: "completion" as const, action, evidenceId: null }],
      }),
    );
  for (const action of ["add_node", "create storyboard", "connect", "add_video_node"])
    expect(await review(action, "success"), action).toBeNull();
  for (const action of ["image_generate", "generate_video", "run_nodes", "render film"])
    expect(await review(action, "success"), action).toBe("COMPLETION_CLAIM_WITHOUT_TOOL");
  expect(await review("add_node", "error")).toBe("COMPLETION_CLAIM_WITHOUT_TOOL");
});

it("does not repeat a finished canvas edit because the reply offers a next step", async () => {
  const review = (evidence: Parameters<typeof reviewStep>[0]["evidence"]) =>
    reviewStep(
      { ...empty, reply: "Say the word and I will generate the keyframes.", evidence },
      async () => ({
        ...verdict,
        claims: [{ kind: "promise" as const, action: "run_nodes", evidenceId: null }],
      }),
    );
  const edit = { id: "tool:edit", action: "edit_flow", source: "tool" as const };
  expect(await review([{ ...edit, status: "success" }])).toBeNull();
  expect(await review([{ ...edit, status: "error" }])).toBe("ACTION_CLAIM_WITHOUT_TOOL");
});

it("checks likely language drift on plain replies and silent questions without reviewing ordinary copy", async () => {
  const language = { tag: "zh", name: "Chinese", source: "explicit" as const };
  const review = vi.fn<ReviewOutput>(async () => ({ ...verdict, claims: [], wrongLanguage: true }));
  for (const reply of [
    "设计标题「Everything changes in the morning」",
    "请保留原本的配色，标题建议用英文。",
    "OK",
  ]) {
    expect(await reviewStep({ ...empty, language, reply }, review)).toBeNull();
  }
  expect(review).not.toHaveBeenCalled();
  const mismatch = "Would you like me to show you more options?";
  expect(
    await reviewStep({ ...empty, language, reply: `<message>${mismatch}</message>` }, review),
  ).toBe("RESPONSE_LANGUAGE_MISMATCH");
  expect(
    await reviewStep(
      {
        ...empty,
        language,
        reply: "",
        calls: [{ toolCallId: "ask", toolName: "ask_user", args: { prompt: mismatch } }],
      },
      review,
    ),
  ).toBe("RESPONSE_LANGUAGE_MISMATCH");
  expect(review).toHaveBeenCalledTimes(2);
});

it("requires the matching media result, never the approval proposal, for completion", async () => {
  const evidence = actionEvidence([
    {
      type: "action",
      action: { type: "edit_media", status: "success", toolCallId: "proposal", label: "Edit" },
    },
    {
      type: "flow_run",
      nodes: [
        { nodeId: "a", title: "Shot 1", operation: "angle", result: "succeeded" },
        { nodeId: "b", title: "Shot 2", operation: "angle", result: "failed", error: "Busy" },
      ],
    },
  ]);
  expect(evidence.map((item) => item.id)).toEqual(["media:0", "media:1"]);
  for (const evidenceId of ["media:0", "media:1", "tool:proposal"]) {
    const result = await reviewStep(
      { ...empty, evidence, reply: "Changed the camera angle." },
      async () => ({
        ...verdict,
        claims: [{ kind: "completion" as const, action: "edit_media", evidenceId }],
      }),
    );
    expect(result).toBe(evidenceId === "media:0" ? null : "COMPLETION_CLAIM_WITHOUT_TOOL");
  }
});

it("distinguishes a successful cut from an audio proposal", async () => {
  const evidence = actionEvidence(
    ["edit_film", "request_film_audio"].map((type) => ({
      type: "action",
      action: { toolCallId: type, type, label: type, status: "success" },
    })),
  );
  expect(evidence.map(({ action }) => action)).toEqual(["edit_film"]);
  const review = (action: string) =>
    reviewStep({ ...empty, evidence }, async () => ({
      ...verdict,
      claims: [{ kind: "completion", action, evidenceId: null }],
    }));
  expect(await review("trim")).toBeNull();
  expect(await review("request_film_audio")).toBe("COMPLETION_CLAIM_WITHOUT_TOOL");
});

it("uses only the document assessments it asked for, and needs exactly one of each", async () => {
  const assess = (callId: string) => ({
    callId,
    requiredFields: [],
    requestedCount: null,
    issue: "none" as const,
  });
  const image = { toolCallId: "image", toolName: "generate_image", args: { prompt: "A bottle" } };
  const note = { toolCallId: "note", toolName: "create_script", args: { title: "Plan" } };
  const promise = { kind: "promise" as const, action: "generate_image", evidenceId: "image" };
  const step = async (calls: (typeof image | typeof note)[], documents: string[]) =>
    reviewStep({ ...empty, reply: "I'll make the bottle image now.", calls }, async () => ({
      claims: [promise],
      documents: documents.map(assess),
      inventory: false,
      wrongLanguage: false,
    }));

  expect(await step([image], ["image"])).toBeNull();
  expect(await step([image, note], ["image", "note"])).toBeNull();
  expect(await step([image, note], ["image"])).toBe("OUTPUT_REVIEW_UNAVAILABLE");
  expect(await step([image, note], ["note", "note"])).toBe("OUTPUT_REVIEW_UNAVAILABLE");
});
