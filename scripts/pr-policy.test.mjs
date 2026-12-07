import assert from "node:assert/strict";
import test from "node:test";
import {
  changedLines,
  evaluate,
  HIGH_RISK_APPROVAL_SUSPENDED_UNTIL,
  parseRecord,
  resolvePull,
  run,
} from "./pr-policy.mjs";

// A clock after the temporary suspension so the regular rules are exercised.
const later = Date.parse("2030-01-01T00:00:00Z");

const body =
  "## What changed\nChange wording\n## How verified\n`node --test`\n## Risk\nLow\n## How to revert\nRevert the PR";
const label = "maintainer-approved";
const check = (overrides = {}) =>
  evaluate({
    body,
    paths: [],
    maintainer: true,
    labels: [],
    action: "opened",
    now: later,
    ...overrides,
  });

test("template requires each heading and visible contents", () => {
  assert.deepEqual(check().failures, []);
  for (const [heading, contents] of [
    ["What changed", "Change wording"],
    ["How verified", "`node --test`"],
    ["Risk", "Low"],
    ["How to revert", "Revert the PR"],
  ]) {
    for (const replacement of ["", `## ${heading}\n<!-- only\na comment -->`]) {
      assert.ok(
        check({ body: body.replace(`## ${heading}\n${contents}`, replacement) }).failures.some(
          (f) => f.includes(heading),
        ),
      );
    }
  }
  assert.ok(check({ body: `\`\`\`\n${body}\n\`\`\`` }).failures.length >= 4);
});

test("verification evidence is required in its own section", () => {
  assert.equal(
    check({ body: body.replace("`node --test`", "I plan to run `node --test`") }).failures.length,
    1,
  );
  for (const verified of ["12 tests passed", "https://example.com/test", "![proof](screen.png)"])
    assert.deepEqual(check({ body: body.replace("`node --test`", verified) }).failures, []);
  assert.equal(
    check({ body: `${body.replace("`node --test`", "I plan to test")}\n\`node --test\`` }).failures
      .length,
    1,
  );
});

test("visible components, styles and translations require an image or populated visual-verify block", () => {
  for (const path of ["apps/web/src/a.tsx", "apps/web/src/a.css", "apps/web/src/locales/en.json"]) {
    for (const proof of [
      "",
      "<!-- ![hidden](a.png) -->",
      "```visual-verify\n\n```",
      "visual-verify",
    ])
      assert.equal(check({ paths: [path], body: `${body}\n${proof}` }).failures.length, 1);
    for (const proof of [
      "![after](a.png)",
      '<img src="a.png">',
      "```visual-verify\nscreenshot artifact #12\n``` ",
    ])
      assert.deepEqual(check({ paths: [path], body: `${body}\n${proof}` }).failures, []);
  }
  assert.deepEqual(
    check({
      paths: [
        "apps/web/src/index.ts",
        "apps/web/src/a.test.tsx",
        "apps/web/src/locales/en.test.json",
        "apps/web/public/style.css",
      ],
    }).failures,
    [],
  );
});

for (const path of [
  "apps/api/drizzle/1.sql",
  "apps/api/src/db/schema.ts",
  "apps/a/credit.ts",
  "packages/a/billing.ts",
  "apps/a/payment.ts",
  "packages/a/stripe.ts",
  "apps/a/subscription.ts",
  "packages/a/Auth.ts",
  ".github/CODEOWNERS",
  "LICENSE",
  "LICENSE-MIT",
  "CLA.md",
  "COMMERCIAL-LICENSE.md",
  "scripts/ci-check.mjs",
  "scripts/web-test-selection.mjs",
  "scripts/pr-policy.mjs",
  "scripts/biome/clipboard.grit",
  "scripts/check-cdn-image.ts",
]) {
  test(`sign-off for ${path}`, () => {
    assert.equal(check({ paths: [path] }).failures.length, 1);
    assert.deepEqual(check({ paths: [path], labels: [label] }), {
      failures: [],
      removeApproval: false,
    });
    const stale = check({ paths: [path], labels: [label], action: "synchronize" });
    assert.equal(stale.removeApproval, true);
    assert.equal(stale.failures.length, 1);
  });
}

test("external author needs fresh approval even on ordinary paths", () => {
  assert.equal(check({ maintainer: false }).failures.length, 1);
  assert.deepEqual(check({ maintainer: false, labels: [label] }).failures, []);
  assert.equal(
    check({ maintainer: false, labels: [label], action: "synchronize" }).removeApproval,
    true,
  );
  assert.deepEqual(
    check({
      paths: ["docs/auth.md", "scripts/git-helpers.sh"],
      labels: [label],
      action: "synchronize",
    }),
    { failures: [], removeApproval: false },
  );
  assert.ok(check({ complete: false, labels: [label] }).failures.length);
});

test("renames revoke sign-off and the same bot comment is resolved after relabeling", async () => {
  const pr = {
    body,
    user: { login: "author" },
    labels: [{ name: label }],
    changed_files: 1,
    state: "open",
    head: { sha: "a".repeat(40), ref: "topic", repo: { id: 2 } },
    html_url: "https://example.test/pr/1",
  };
  const statuses = [];
  const comments = [{ user: { login: "author" }, body: "<!-- berryon-pr-policy -->" }];
  const issues = {
    removeLabel: async () => {
      pr.labels = [];
    },
    listComments: () => comments,
    createComment: async ({ body }) =>
      comments.push({ user: { login: "github-actions[bot]" }, id: 2, body }),
    updateComment: async ({ comment_id, body }) => {
      assert.equal(comment_id, 2);
      comments[1].body = body;
    },
  };
  const github = {
    rest: {
      pulls: {
        get: async () => ({ data: pr }),
        listFiles: () => [{ filename: "docs/info", previous_filename: "CLA.md" }],
      },
      issues,
      repos: {
        createCommitStatus: async (status) => statuses.push(status),
        getCollaboratorPermissionLevel: async () => ({
          data: { permission: "write", role_name: "maintain" },
        }),
      },
    },
    paginate: async (method) => method(),
  };
  const repo = { owner: "o", repo: "r" };
  const source = { head_sha: pr.head.sha, head_branch: "topic", head_repository: { id: 2 } };
  await run(github, repo, 1, "synchronize", { ...source, head_sha: "stale" }, later);
  assert.equal(statuses.length, 0);
  await run(github, repo, 1, "synchronize", source, later);
  assert.deepEqual(pr.labels, []);
  assert.match(comments[1].body, /high-risk paths/);
  assert.deepEqual(
    statuses.map(({ sha, context, state }) => [sha, context, state]),
    [[pr.head.sha, "pr-policy", "failure"]],
  );
  pr.labels = [{ name: label }];
  await run(github, repo, 1, "labeled", source, later);
  assert.equal(comments.length, 2);
  assert.match(comments[1].body, /resolved/);
  assert.equal(statuses.at(-1).state, "success");
  github.rest.pulls.listFiles = () => [{ filename: ".github/workflows/pr-policy-trigger.yml" }];
  source.head_sha = pr.head.sha = "b".repeat(40);
  await run(github, repo, 1, "edited", source, later);
  assert.deepEqual(pr.labels, []);
  pr.labels = [{ name: label }];
  await run(github, repo, 1, "synchronize", source, later);
  assert.equal(statuses.at(-1).state, "success");
});

test("binds a trigger record to its current PR, including fork runs", async () => {
  const sha = "a".repeat(40);
  const source = {
    display_title: `7 ${sha} opened`,
    head_sha: sha,
    head_branch: "topic",
    head_repository: { id: 3 },
    pull_requests: [],
  };
  const pr = {
    number: 7,
    state: "open",
    head: { sha, ref: "topic", repo: { id: 3, owner: { login: "fork" } } },
  };
  const github = {
    rest: { pulls: { get: async () => ({ data: pr }), list: () => {} } },
    paginate: async () => [pr],
  };
  assert.deepEqual(parseRecord(source), { number: 7, action: "opened" });
  for (const display_title of [
    `0 ${sha} opened`,
    `7.1 ${sha} opened`,
    `7 ${sha} bogus`,
    `7 ${"b".repeat(40)} opened`,
  ]) {
    assert.throws(() => parseRecord({ ...source, display_title }));
  }
  assert.equal(await resolvePull(github, {}, source), 7);
  github.paginate = async () => [pr, { ...pr, number: 8 }];
  assert.equal(await resolvePull(github, {}, source), 0);
  source.pull_requests = [{ number: 7 }];
  assert.equal(await resolvePull(github, {}, source), 7);
  source.head_repository.id = 4;
  assert.equal(await resolvePull(github, {}, source), 0);
});

for (const scenario of [
  "exempt",
  "fork",
  "write permission",
  "upstream",
  "manual commit",
  "unknown SHA",
  "extra anchor file",
  "renamed anchor",
  "ordinary branch",
  "edited cherry-pick",
  "unmerged SHA",
  "incomplete list",
  "missing evidence",
  "missing section",
]) {
  test(`sync policy: ${scenario}`, async () => {
    const origin = "c".repeat(40);
    const pick = {
      sha: "a".repeat(40),
      parents: [{}],
      commit: { message: `Fix UI\n\n(cherry picked from commit ${origin})` },
    };
    const anchor = {
      sha: "b".repeat(40),
      parents: [{}],
      commit: { message: "chore(sync): advance upstream anchor to cccccccc" },
    };
    const commits = [pick, anchor];
    if (scenario === "manual commit")
      commits.splice(1, 0, { ...pick, commit: { message: "Manual" } });
    const pr = {
      state: "open",
      user: { login: "bot" },
      labels: [{ name: label }],
      base: { repo: { id: 1 } },
      head: {
        repo: { id: scenario === "fork" ? 2 : 1 },
        sha: anchor.sha,
        ref: scenario === "ordinary branch" ? "topic" : "chore/sync-upstream",
      },
      body:
        scenario === "missing evidence"
          ? body.replace("`node --test`", "Maybe later")
          : scenario === "missing section"
            ? body.replace("## Risk\nLow", "")
            : body,
      commits: commits.length + Number(scenario === "incomplete list"),
      changed_files: 1,
    };
    const repo = { owner: scenario === "upstream" ? "berryon" : "downstream", repo: "berryon" };
    let comment,
      status,
      removed = false;
    const github = {
      paginate: async (method, params) => method(params),
      rest: {
        pulls: {
          get: () => ({ data: pr }),
          listFiles: () => [{ filename: "apps/web/src/auth.tsx" }],
          listCommits: ({ per_page }) => {
            assert.equal(per_page, 100);
            return commits;
          },
        },
        issues: {
          listComments: () => [],
          removeLabel: () => {
            removed = true;
          },
          createComment: ({ body }) => {
            comment = body;
          },
        },
        repos: {
          getCollaboratorPermissionLevel: () => ({
            data: { permission: scenario === "write permission" ? "write" : "admin" },
          }),
          compareCommitsWithBasehead: ({ basehead }) => {
            assert.equal(basehead, `main...${origin}`);
            return { data: { status: scenario === "unmerged SHA" ? "ahead" : "behind" } };
          },
          getCommit: ({ owner, ref, mediaType }) => {
            if (ref === origin) {
              assert.equal(owner, "Berryon");
              if (scenario === "unknown SHA")
                throw Object.assign(new Error("missing"), { status: 404 });
            }
            if (ref === anchor.sha) {
              const files = [{ filename: ".upstream-sync-sha" }];
              if (scenario === "extra anchor file") files.push({ filename: "extra" });
              if (scenario === "renamed anchor") files[0].previous_filename = "other";
              return { data: { files } };
            }
            assert.equal(mediaType.format, "diff");
            // Downstream blob hashes and hunk positions differ; only the changed lines matter.
            const downstream = ref === pick.sha;
            const added = scenario === "edited cherry-pick" && downstream ? "+edited" : "+change";
            return {
              data: [
                "diff --git a/apps/web/src/a.tsx b/apps/web/src/a.tsx",
                downstream ? "index 1111111..2222222 100644" : "index 3333333..4444444 100644",
                "--- a/apps/web/src/a.tsx",
                "+++ b/apps/web/src/a.tsx",
                downstream ? "@@ -40,3 +40,4 @@ export" : "@@ -10,3 +10,4 @@ export",
                " context",
                added,
                "",
              ].join("\n"),
            };
          },
          createCommitStatus: ({ state }) => {
            status = state;
          },
        },
      },
    };
    await run(
      github,
      repo,
      1,
      "synchronize",
      {
        head_sha: pr.head.sha,
        head_branch: pr.head.ref,
        head_repository: pr.head.repo,
      },
      later,
    );
    const exempt = ["exempt", "missing evidence", "missing section"].includes(scenario);
    assert.equal(status, scenario === "exempt" ? "success" : "failure");
    assert.equal(removed, !exempt);
    assert.equal(comment.includes("Upstream sync exemption applied"), exempt);
    assert.equal(comment.includes("Attach screenshots"), !exempt);
    assert.equal(comment.includes("Ask a maintainer"), !exempt);
  });
}

test("changedLines ignores blob hashes, hunk positions and context", () => {
  const a =
    "diff --git a/x b/x\nindex 1..2 100644\n--- a/x\n+++ b/x\n@@ -1,2 +1,3 @@\n ctx\n+new\n";
  const b =
    "diff --git a/x b/x\nindex 9..8 100644\n--- a/x\n+++ b/x\n@@ -50,2 +50,3 @@ fn\n other\n+new\n";
  assert.equal(changedLines(a), changedLines(b));
  assert.notEqual(changedLines(a), changedLines(b.replace("+new", "+changed")));
});

test("maintainer high-risk changes pass without a label only during the suspension window", () => {
  const during = Date.parse(HIGH_RISK_APPROVAL_SUSPENDED_UNTIL) - 1;
  const after = Date.parse(HIGH_RISK_APPROVAL_SUSPENDED_UNTIL);
  const paths = ["scripts/ci-check.mjs"];
  const suspended = check({ paths, now: during });
  assert.deepEqual(suspended.failures, []);
  assert.equal(suspended.approvalSuspended, true);
  assert.equal(check({ paths, now: after }).failures.length, 1);
  assert.equal(check({ paths: ["docs/a.md"], now: during }).approvalSuspended, undefined);
  // External authors still need the maintainer label during the window.
  assert.equal(check({ paths, now: during, maintainer: false }).failures.length, 1);
});
