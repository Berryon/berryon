import assert from "node:assert/strict";
import test from "node:test";
import type { GenerationTaskSummary } from "@repo/shared";
import {
  getHistoryGroupLabelKey,
  getHistoryPanelView,
  getHistoryStatusLabelKey,
  getHistoryTaskResults,
  groupHistoryTasks,
  mergeHistoryTasks,
  planHistoryInsert,
} from "@/lib/node-flow-history-insert";
import { nodeFlow as nodeFlowEn } from "../../locales/en/node-flow";
import { nodeFlow as nodeFlowZh } from "../../locales/zh-CN/node-flow";

type HistoryLocale = typeof nodeFlowEn;

function historyKey(locale: HistoryLocale, key: keyof HistoryLocale["history"]): string {
  const value = locale.history[key];
  assert.equal(typeof value, "string", `history.${String(key)}`);
  return value;
}

const PANEL_HISTORY_KEYS: (keyof HistoryLocale["history"])[] = [
  "title",
  "close",
  "empty",
  "loadFailed",
  "retry",
  "loadMore",
  "insert",
  "insertFailed",
  "inserted",
  "viewDetails",
  "untitled",
  "typeImage",
  "typeVideo",
  "groupToday",
  "groupYesterday",
  "groupEarlier",
];

function task(id: string, overrides: Partial<GenerationTaskSummary> = {}): GenerationTaskSummary {
  return {
    id,
    projectId: "11111111-1111-4111-8111-111111111111",
    userId: "user-1",
    type: "image_generate",
    source: "ui",
    status: "succeeded",
    priority: 0,
    requestPayload: { prompt: `prompt ${id}` },
    provider: "apimart",
    providerModel: "gpt-image-2.5-flare",
    providerTaskId: null,
    providerRequestId: null,
    creditsReserved: 8,
    creditsReservationStatus: "consumed",
    errorCode: null,
    errorMessage: null,
    attemptCount: 1,
    queuePosition: null,
    etaSeconds: null,
    results: null,
    startedAt: null,
    finishedAt: null,
    heartbeatAt: null,
    createdAt: "2026-10-21T10:00:00.000Z",
    updatedAt: "2026-10-21T10:00:00.000Z",
    ...overrides,
  };
}

test("every history key used by the panel exists in both locales", () => {
  for (const key of PANEL_HISTORY_KEYS) {
    assert.ok(historyKey(nodeFlowEn, key));
    assert.ok(historyKey(nodeFlowZh, key));
  }
  for (const key of ["resultCount_one", "resultCount_other"] as const) {
    assert.ok(nodeFlowEn.history[key]);
    assert.ok(nodeFlowZh.history[key]);
  }
  for (const key of ["creditsUsed_one", "creditsUsed_other"] as const) {
    assert.ok(nodeFlowEn.history[key]);
    assert.ok(nodeFlowZh.history[key]);
  }
  for (const status of ["queued", "running", "succeeded", "failed", "cancelled"] as const) {
    assert.ok(nodeFlowEn.status[status]);
    assert.ok(nodeFlowZh.status[status]);
  }
  assert.ok(nodeFlowEn.loading);
  assert.ok(nodeFlowZh.loading);
  assert.equal(getHistoryStatusLabelKey("awaiting_submission"), "status.submitting");
  assert.equal(getHistoryStatusLabelKey("queued"), "status.queued");
  assert.equal(getHistoryStatusLabelKey("failed"), "status.failed");
  assert.equal(typeof nodeFlowEn.workbench.history, "string");
  assert.equal(typeof nodeFlowZh.workbench.history, "string");
});

test("date group headings resolve to existing i18n keys", () => {
  for (const group of ["today", "yesterday", "earlier"] as const) {
    const key = getHistoryGroupLabelKey(group);
    assert.ok(Object.hasOwn(nodeFlowEn.history, key), key);
    assert.ok(Object.hasOwn(nodeFlowZh.history, key), key);
  }
});

test("cursor pages merged through the panel keep date groups and task order", () => {
  const now = new Date(2026, 9, 21, 12, 0, 0);
  const pageOne = [
    task("today-2", { createdAt: new Date(2026, 9, 21, 11, 0, 0).toISOString() }),
    task("today-1", { createdAt: new Date(2026, 9, 21, 9, 0, 0).toISOString() }),
  ];
  const pageTwo = [
    task("today-1", { createdAt: new Date(2026, 9, 21, 9, 0, 0).toISOString() }),
    task("yesterday-1", { createdAt: new Date(2026, 9, 20, 9, 0, 0).toISOString() }),
    task("earlier-1", { createdAt: new Date(2026, 8, 1, 9, 0, 0).toISOString() }),
  ];
  const merged = mergeHistoryTasks(pageOne, pageTwo);
  assert.deepEqual(
    merged.map((item) => item.id),
    ["today-2", "today-1", "yesterday-1", "earlier-1"],
  );
  const sections = groupHistoryTasks(merged, now);
  assert.deepEqual(
    sections.map((section) => [section.group, section.tasks.map((item) => item.id)]),
    [
      ["today", ["today-2", "today-1"]],
      ["yesterday", ["yesterday-1"]],
      ["earlier", ["earlier-1"]],
    ],
  );
});

test("panel view follows loading, error, empty and list states", () => {
  assert.equal(getHistoryPanelView("loading", 0), "loading");
  assert.equal(getHistoryPanelView("error", 0), "error");
  assert.equal(getHistoryPanelView("ready", 0), "empty");
  assert.equal(getHistoryPanelView("ready", 1), "list");
  assert.equal(getHistoryPanelView("loading", 1), "list");
});

test("each result of a multi-result task is independently insertable", () => {
  const multi = task("multi", {
    status: "succeeded",
    requestPayload: { prompt: "two frames" },
    results: [
      { mediaId: "media-1", url: "https://img.berryon.art/a.png", mediaType: "image" },
      { mediaId: "media-2", url: "https://img.berryon.art/b.png", mediaType: "image" },
    ],
  });
  const results = getHistoryTaskResults(multi);
  assert.equal(results.length, 2);
  const plans = results.map((result) =>
    planHistoryInsert({ disabled: false, task: multi, result, untitledTitle: "Untitled" }),
  );
  assert.deepEqual(
    plans.map((plan) => (plan.kind === "insert" ? plan.input.media.id : plan.kind)),
    ["media-1", "media-2"],
  );
  assert.deepEqual(
    results.map((result) =>
      planHistoryInsert({ disabled: true, task: multi, result, untitledTitle: "Untitled" }),
    ),
    [{ kind: "disabled" }, { kind: "disabled" }],
  );
  assert.deepEqual(
    results.map(
      (result) =>
        planHistoryInsert({
          disabled: false,
          task: task("running", { status: "running" }),
          result,
          untitledTitle: "Untitled",
        }).kind,
    ),
    ["invalid", "invalid"],
  );
});

test("unusable result urls never produce an insert plan", () => {
  const expired = task("expired", {
    status: "succeeded",
    results: [
      {
        mediaId: "media-1",
        url: "https://img.berryon.art/gone.png",
        mediaType: "image",
      },
    ],
  });
  const plan = planHistoryInsert({
    disabled: false,
    task: expired,
    result: { ...getHistoryTaskResults(expired)[0]!, url: "https://img.berryon.art/gone.png" },
    untitledTitle: "Untitled",
  });
  assert.equal(plan.kind, "insert");
  const invalid = planHistoryInsert({
    disabled: false,
    task: expired,
    result: { ...getHistoryTaskResults(expired)[0]!, url: "expired" },
    untitledTitle: "Untitled",
  });
  assert.deepEqual(invalid, { kind: "invalid" });
});
