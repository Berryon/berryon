import { strict as assert } from "node:assert";
import { describe, test } from "node:test";
import type { EditTextLabRunResponse } from "@repo/shared";
import { serializeEditTextLabJson, serializeEditTextLabMarkdown } from "./edit-text-lab-report";
import {
  appendAttempt,
  createEmptyEditTextLabState,
  createRunAttempt,
  createSkippedAttempt,
  recordReview,
  selectSummaryAttempt,
} from "./edit-text-lab-state";
import {
  enEditTextLab,
  reportExportKeys,
  resolveLocaleKey,
  review,
  run,
  sample,
  translateLocale,
  zhEditTextLab,
} from "./edit-text-lab-test-utils";
import type { EditTextLabState } from "./edit-text-lab-types";

describe("Edit Text Lab reports", () => {
  test("resolves every namespace-qualified report key in both locales", () => {
    for (const key of reportExportKeys) {
      assert.equal(typeof resolveLocaleKey(enEditTextLab, key), "string", key);
      assert.equal(typeof resolveLocaleKey(zhEditTextLab, key), "string", key);
    }
  });

  test("exports every attempt and fully localizes selected summary reports", () => {
    const first = createRunAttempt(run(), {
      attemptId: "attempt-a",
      timestamp: "2026-07-21T06:00:00.000Z",
    });
    const second = createRunAttempt(run("failed", "summer-concert-poster"), {
      attemptId: "attempt-b",
      timestamp: "2026-07-21T07:00:00.000Z",
    });
    const third = createSkippedAttempt("commerce-price", "2026-07-21T08:00:00.000Z", "review");
    let state = appendAttempt(
      appendAttempt(appendAttempt(createEmptyEditTextLabState(), first), second),
      third,
    );
    state = recordReview(state, review(first.attemptId, { oldTextRemoved: false }));
    state = selectSummaryAttempt(state, sample.sampleId, first.attemptId);

    const json = JSON.parse(serializeEditTextLabJson(state)) as {
      version: number;
      attempts: unknown[];
      selections: unknown;
    };
    const english = serializeEditTextLabMarkdown(state, (key, options) =>
      translateLocale(enEditTextLab, key, options),
    );
    const chinese = serializeEditTextLabMarkdown(state, (key, options) =>
      translateLocale(zhEditTextLab, key, options),
    );

    assert.equal(json.version, 1);
    assert.equal(json.attempts.length, 3);
    assert.deepEqual(json.selections, { [sample.sampleId]: first.attemptId });
    assert.match(english, /Edit Text Lab report/);
    assert.match(english, /Ground-truth IoU: 0\.900/);
    assert.match(chinese, /编辑文字实验室报告/);
    assert.match(chinese, /状态: 成功/);
    assert.match(chinese, /错误: 编辑请求失败。/);
    assert.match(chinese, /OCR 延迟: 120 毫秒/);
    assert.match(chinese, /变化像素: 0 个像素/);
    assert.match(chinese, /替换文字精确匹配: 是/);
    assert.match(chinese, /检测到旧文字: 否/);
    assert.match(chinese, /旧文字已完全移除: 否/);
    assert.match(chinese, /字体与风格一致性: 4 \/ 5/);
    assert.match(chinese, /总体判断: 通过/);
    assert.match(chinese, /状态: 已跳过/);
    assert.match(chinese, /跳过原因: review/);
    assert.match(chinese, /状态: 尚无运行/);
    assert.match(chinese, /不适用/);
    assert.doesNotMatch(chinese, /Edit Text Lab Report|Schema version|Status:|Total latency/);
  });

  test("exports a localized verification error for a completed run", () => {
    const verificationFailure = {
      ...run(),
      verification: {
        status: "failed",
        errorCode: "OCR_VERIFICATION_FAILED",
        postEditText: null,
        normalizedTextMatch: null,
        oldTextDetected: null,
        automaticPass: false,
      },
    } as EditTextLabRunResponse;
    const state = appendAttempt(
      createEmptyEditTextLabState(),
      createRunAttempt(verificationFailure),
    );
    const markdown = serializeEditTextLabMarkdown(state, (key, options) =>
      translateLocale(zhEditTextLab, key, options),
    );

    assert.match(markdown, /错误: 编辑后的 OCR 无法验证替换结果。/);
    assert.match(markdown, /自动通过: 否/);
  });

  test("preserves skip reasons and keeps multiline free text inside one bullet", () => {
    const completed = createRunAttempt(run(), {
      attemptId: "safe-notes",
      timestamp: "2026-07-21T09:00:00.000Z",
    });
    const skipped = createSkippedAttempt(
      "commerce-price",
      "2026-07-21T09:01:00.000Z",
      "No exact OCR match\nManual review <required>",
      "safe-reason",
    );
    let state = appendAttempt(appendAttempt(createEmptyEditTextLabState(), completed), skipped);
    state = recordReview(
      state,
      review(completed.attemptId, {
        notes: "First line\n## Injected heading\n- Injected item <tag>",
      }),
    );

    const markdown = serializeEditTextLabMarkdown(state, (key, options) =>
      translateLocale(enEditTextLab, key, options),
    );

    assert.match(markdown, /- Skip reason: No exact OCR match<br>Manual review &lt;required&gt;/);
    assert.match(
      markdown,
      /- Notes: First line<br>## Injected heading<br>- Injected item &lt;tag&gt;/,
    );
    assert.doesNotMatch(markdown, /\n## Injected heading|\n- Injected item/);
  });

  test("validates state before JSON and Markdown export", () => {
    const attempt = createRunAttempt(run(), { attemptId: "report-validation" });
    const valid = appendAttempt(createEmptyEditTextLabState(), attempt);
    const invalid = {
      ...valid,
      selections: { [sample.sampleId]: "missing" },
    } as EditTextLabState;

    assert.throws(() => serializeEditTextLabJson(invalid), /selection/i);
    assert.throws(
      () =>
        serializeEditTextLabMarkdown(invalid, (key, options) =>
          translateLocale(enEditTextLab, key, options),
        ),
      /selection/i,
    );
  });
});
