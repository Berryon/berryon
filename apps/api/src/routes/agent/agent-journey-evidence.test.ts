import { describe, expect, it } from "vitest";
import {
  buildJourneyMetrics,
  buildReferenceLineage,
  sanitizeEvidence,
} from "../../../scripts/agent-journey-evidence";

describe("Agent Journey evidence", () => {
  it("sanitizes URLs and summarizes only scoped rows", () => {
    expect(
      sanitizeEvidence({
        url: "https://img.berryon.ai/p.png?X-Amz-Signature=secret",
        authorization: "secret",
        createdAt: new Date("2026-08-28T00:00:00Z"),
      }),
    ).toEqual({
      url: "https://img.berryon.ai/p.png",
      createdAt: "2026-08-28T00:00:00.000Z",
    });

    expect(
      buildJourneyMetrics({
        runs: [
          {
            created_at: "2026-08-28T00:00:00Z",
            updated_at: "2026-08-28T00:00:02Z",
          },
        ],
        steps: [
          {
            usage: { inputTokens: 100, outputTokens: 20, preflightMs: 5 },
            response_content: { anomalies: ["PROCESSOR_RETRY"] },
          },
          {
            usage: {},
            response_content: { anomalies: ["EMPTY_RESPONSE"] },
          },
        ],
        tasks: [
          {
            status: "succeeded",
            created_at: "2026-08-28T00:00:02Z",
            finished_at: "2026-08-28T00:00:05Z",
          },
        ],
      }),
    ).toMatchObject({
      counts: { runs: 1, steps: 2, tasks: 1 },
      usage: {
        inputTokens: 100,
        outputTokens: 20,
        preflightMs: 5,
        processorRetries: 1,
        emptyResponses: 1,
      },
      modelRunMs: 2_000,
      providerTaskMs: 3_000,
      taskStatuses: { succeeded: 1 },
    });
  });

  it("separates retried empty attempts from terminal empty runs", () => {
    expect(
      buildJourneyMetrics({
        runs: [],
        steps: [
          {
            run_id: "run-recovered",
            response_content: { rawText: "", toolUseBlocks: [], anomalies: ["EMPTY_RESPONSE"] },
          },
          {
            run_id: "run-recovered",
            response_content: {
              rawText: "",
              toolUseBlocks: [{ name: "read_canvas" }],
              anomalies: [],
            },
          },
          {
            run_id: "run-terminal",
            response_content: { rawText: "", toolUseBlocks: [], anomalies: ["EMPTY_RESPONSE"] },
          },
        ],
        tasks: [],
      }).usage,
    ).toMatchObject({
      emptyResponses: 2,
      retriedEmptyResponses: 1,
      terminalEmptyRuns: 1,
    });
  });

  it("counts waiting and running separately from terminal empty runs", () => {
    const runs = [
      { id: "waiting", status: "awaiting_input" },
      { id: "active", status: "running" },
      { id: "error", status: "failed" },
    ];
    const metrics = buildJourneyMetrics({
      runs,
      steps: runs.map((run) => ({
        run_id: run.id,
        response_content: { anomalies: ["EMPTY_RESPONSE"] },
      })),
      tasks: [],
    });

    expect(metrics.runStatuses).toEqual({ awaiting_input: 1, running: 1, failed: 1 });
    expect(metrics.usage.emptyResponses).toBe(3);
    expect(metrics.usage.terminalEmptyRuns).toBe(1);
  });

  it("classifies attached and prior-task references without signed URLs", () => {
    expect(
      buildReferenceLineage(
        "project-1",
        [
          {
            id: "task-1",
            status: "succeeded",
            result_urls: ["https://img.berryon.ai/projects/project-1/result.png"],
            request_payload: {
              payload: {
                referenceImages: [
                  "https://img.berryon.ai/projects/project-1/upload.png?signature=secret",
                ],
              },
            },
          },
          {
            id: "task-2",
            status: "succeeded",
            request_payload: {
              payload: {
                referenceImages: ["https://img.berryon.ai/projects/project-1/result.png"],
              },
            },
          },
        ],
        [
          {
            source: "upload",
            r2_url: "https://img.berryon.ai/projects/project-1/upload.png?signature=secret",
          },
        ],
      ),
    ).toMatchObject([
      {
        taskId: "task-1",
        references: [
          {
            sameProject: true,
            sourceRole: "attached",
            url: "https://img.berryon.ai/projects/project-1/upload.png",
          },
        ],
      },
      {
        taskId: "task-2",
        references: [{ sourceRole: "prior_task_result" }],
      },
    ]);
  });
});
