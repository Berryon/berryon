import assert from "node:assert/strict";
import test from "node:test";
import { buildAgentProcessTrace } from "./agent-process-trace";

const t = (key: string) => key;
test("skill loading, reading and searching do not appear as editing", () => {
  const types = [
    "search_tools",
    "skill",
    "skill_read",
    "skill_search",
    "move_shape",
    "read_canvas",
    "generate_image",
  ];
  const trace = buildAgentProcessTrace(
    types.map((type) => ({ type, label: type, status: "success" as const })),
    false,
    false,
    t,
  )!;
  assert.deepEqual(
    trace.steps.map((step) => step.kind),
    ["skill", "skill", "skill", "skill", "edit", "observe", "generate"],
  );
});

test("trace stops animating on interruption and does not confuse submission with generation", () => {
  const action = {
    type: "read_canvas",
    label: "Read",
    toolCallId: "read-1",
    status: "pending" as const,
  };
  const live = buildAgentProcessTrace([action], true, false, t)!;
  assert.equal(live.status, "active");
  assert.equal(live.steps[0].status, "active");
  const stopped = buildAgentProcessTrace([action], false, false, t)!;
  assert.equal(stopped.status, "incomplete");
  assert.equal(stopped.steps[0].status, "pending");
  assert.equal(stopped.steps[0].description, "agentEvents.process.unconfirmed");
  const submitted = buildAgentProcessTrace(
    [{ ...action, type: "generate_image", status: "success", taskId: "task" }],
    false,
    false,
    t,
  )!;
  assert.equal(submitted.steps[0].description, "agentEvents.process.submitted");
  assert.equal(buildAgentProcessTrace([action], false, true, t)!.status, "error");
  assert.equal(buildAgentProcessTrace([], false, false, t), null);
});

test("web fetch is an observation with persisted source metadata and the requested label", () => {
  const webFetch = {
    source: { title: "Article", url: "https://example.com/article" },
    retrievedAt: "2026-10-17T00:00:00.000Z",
  };
  for (const [status, display] of [
    ["pending", "active"],
    ["success", "complete"],
    ["error", "error"],
  ] as const) {
    const trace = buildAgentProcessTrace(
      [
        {
          type: "web_fetch",
          label: "Fetch",
          labelKey: "canvas.agent.tools.webFetch",
          status,
          webFetch,
        },
      ],
      status === "pending",
      false,
      t,
    )!;
    assert.equal(trace.steps[0].kind, "observe");
    assert.equal(trace.steps[0].title, "agent.tools.webFetch");
    assert.equal(trace.steps[0].status, display);
    assert.deepEqual(trace.steps[0].webFetch, webFetch);
  }
});

test("run outcomes are authoritative; recovered tool errors do not fail the whole run", () => {
  const action = {
    type: "read_canvas",
    label: "Read",
    toolCallId: "read",
    status: "error" as const,
  };
  assert.equal(
    buildAgentProcessTrace([action], false, false, t, { status: "completed" })!.status,
    "complete",
  );
  for (const [status, display] of [
    ["cancelled", "cancelled"],
    ["blocked", "blocked"],
    ["interrupted", "incomplete"],
    ["limit_reached", "error"],
    ["failed", "error"],
  ] as const) {
    assert.equal(buildAgentProcessTrace([], false, false, t, { status })!.status, display);
  }
});

test("project file tools show their own labels and count as observation", () => {
  const trace = buildAgentProcessTrace(
    [
      ["fs_list", "canvas.agent.tools.listProjectFiles"],
      ["fs_read", "canvas.agent.tools.readProjectFile"],
      ["fs_grep", "canvas.agent.tools.searchProjectFiles"],
    ].map(([type, labelKey]) => ({
      type,
      labelKey,
      label: type,
      status: "success" as const,
    })),
    false,
    false,
    t,
  )!;
  assert.deepEqual(
    trace.steps.map((step) => [step.title, step.kind]),
    [
      ["agent.tools.listProjectFiles", "observe"],
      ["agent.tools.readProjectFile", "observe"],
      ["agent.tools.searchProjectFiles", "observe"],
    ],
  );
});

test("a balance failure is shown as blocked only when the run was stopped for it", () => {
  const action = {
    type: "generate_image",
    label: "Generate",
    toolCallId: "gen-1",
    status: "error" as const,
    errorCode: "INSUFFICIENT_BALANCE",
  };
  const reason = { code: "INSUFFICIENT_BALANCE" as const, requiredMicroUsd: 2, balanceMicroUsd: 1 };
  const blocked = buildAgentProcessTrace([action], false, false, t, {
    status: "blocked",
    reason,
  })!;
  assert.equal(blocked.status, "blocked");
  assert.equal(blocked.steps[0].status, "blocked");
  assert.equal(blocked.steps[0].description, "agentEvents.process.blocked");
  const failed = buildAgentProcessTrace([action], false, false, t, { status: "completed" })!;
  assert.equal(failed.steps[0].status, "error");
});

test("visual and reverse web search steps keep mode-specific labels and metadata", () => {
  const imageSearch = {
    mode: "text_to_image" as const,
    sources: [
      {
        title: "Poster Reference",
        url: "https://example.com/poster",
        siteName: "Example Gallery",
        imageAlt: "Minimal red poster layout",
      },
    ],
    retrievedAt: "2026-12-27T00:00:00.000Z",
  };
  const reverseSearch = {
    mode: "image_to_image" as const,
    sources: [
      {
        title: "Original Chair",
        url: "https://example.com/chair",
        siteName: "Design Store",
      },
    ],
    retrievedAt: "2026-12-27T00:00:00.000Z",
  };
  const trace = buildAgentProcessTrace(
    [
      {
        type: "web_search",
        label: "Search",
        labelKey: "canvas.agent.tools.webSearchImages",
        status: "success",
        webSearch: imageSearch,
      },
      {
        type: "web_search",
        label: "Search",
        labelKey: "canvas.agent.tools.webSearchByImage",
        status: "success",
        webSearch: reverseSearch,
      },
    ],
    false,
    false,
    t,
  )!;
  assert.deepEqual(
    trace.steps.map((step) => [step.kind, step.title, step.webSearch]),
    [
      ["observe", "agent.tools.webSearchImages", imageSearch],
      ["observe", "agent.tools.webSearchByImage", reverseSearch],
    ],
  );
});

test("a step too quick to matter shows no duration", () => {
  const durations = [undefined, 0, 99, 100, 1240].map(
    (durationMs, index) =>
      buildAgentProcessTrace(
        [
          {
            type: "read_flow",
            label: "Read",
            status: "success",
            toolCallId: String(index),
            ...(durationMs !== undefined && { durationMs }),
          },
        ],
        false,
        false,
        (key) => key,
      )?.steps[0]?.duration,
  );
  assert.deepEqual(durations, [undefined, undefined, undefined, "0.1s", "1.2s"]);
});
