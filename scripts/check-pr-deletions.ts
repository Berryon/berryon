/**
 * PR deletion guard.
 *
 * Fails a PR whose diff deletes files that exist on the base commit, unless the deletion is
 * explicitly acknowledged with the `allow-deletions` PR label (current GitHub labels, event fallback, or
 * `PR_LABELS`) or `ALLOW_DELETIONS=1` for local runs.
 *
 * This is the server-side guard for stale-worktree commits: a commit can have the latest `main` as
 * its parent while carrying an older tree, which shows up as deletions of files merged after that
 * older base. Deletions are cheap to review and expensive to miss, so they require an explicit opt-in.
 *
 * Base commit: `CI_BASE_SHA` (set by the PR workflow) or `git merge-base HEAD origin/main`.
 */
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

export const ALLOW_DELETIONS_LABEL = "allow-deletions";

/** Parse `git diff --name-status --diff-filter=D` output into file paths. */
export function parseDeletedFiles(statusOutput: string): string[] {
  return statusOutput
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => line.split("\t").slice(1).join("\t"))
    .filter(Boolean);
}

export function deletionAllowed(input: {
  env?: NodeJS.ProcessEnv;
  labels?: readonly string[];
}): boolean {
  const local = input.env?.GITHUB_ACTIONS !== "true";
  if (local && input.env?.ALLOW_DELETIONS === "1") return true;
  const labels = [...(input.labels ?? [])];
  if (local && input.env?.PR_LABELS) labels.push(...input.env.PR_LABELS.split(","));
  return labels.some((label) => label.trim().toLowerCase() === ALLOW_DELETIONS_LABEL);
}

function eventLabels(env: NodeJS.ProcessEnv): string[] {
  const eventPath = env.GITHUB_EVENT_PATH;
  if (!eventPath) return [];
  try {
    const payload = JSON.parse(readFileSync(eventPath, "utf8")) as {
      pull_request?: { labels?: Array<{ name?: unknown } | string> };
    };
    const labels = payload.pull_request?.labels ?? [];
    return labels
      .map((label) => (typeof label === "string" ? label : label?.name))
      .filter((name): name is string => typeof name === "string" && name.length > 0);
  } catch {
    return [];
  }
}

export function readPrLabels(env: NodeJS.ProcessEnv): string[] {
  if (env.GITHUB_TOKEN && env.GITHUB_REPOSITORY && env.PR_NUMBER) {
    try {
      const output = execFileSync(
        "gh",
        [
          "api",
          "--paginate",
          `repos/${env.GITHUB_REPOSITORY}/issues/${env.PR_NUMBER}/labels`,
          "--jq",
          ".[].name",
        ],
        {
          encoding: "utf8",
          env: { ...env, GH_TOKEN: env.GITHUB_TOKEN },
          timeout: 15000,
          stdio: ["ignore", "pipe", "pipe"],
        },
      );
      return output.split("\n").filter(Boolean);
    } catch {
      console.warn("Could not read current PR labels. Using the labels in the event payload.");
    }
  }
  return eventLabels(env);
}

function resolveBase(env: NodeJS.ProcessEnv): string | null {
  if (env.CI_BASE_SHA) return env.CI_BASE_SHA;
  try {
    return execFileSync("git", ["merge-base", "HEAD", "origin/main"], {
      encoding: "utf8",
    }).trim();
  } catch {
    return null;
  }
}

function main(): number {
  const env = process.env;
  const base = resolveBase(env);
  if (!base) {
    console.log("check:deletions skipped: no base commit (set CI_BASE_SHA or fetch origin/main)");
    return 0;
  }

  const deleted = parseDeletedFiles(
    execFileSync("git", ["diff", "--name-status", "--diff-filter=D", base, "HEAD"], {
      encoding: "utf8",
    }),
  );
  if (deleted.length === 0) {
    console.log("✅ check:deletions: no files deleted relative to", base.slice(0, 9));
    return 0;
  }

  const labels = readPrLabels(env);
  if (deletionAllowed({ env, labels })) {
    console.log(
      `⚠️  check:deletions: ${deleted.length} deletion(s) acknowledged by the ${ALLOW_DELETIONS_LABEL} label / ALLOW_DELETIONS=1:`,
    );
    for (const file of deleted) console.log(`  - ${file}`);
    return 0;
  }

  console.error(
    `check:deletions: FAILED — ${deleted.length} file(s) deleted relative to ${base.slice(0, 9)}:`,
  );
  for (const file of deleted) console.error(`  - ${file}`);
  console.error(
    "Deleting files requires the `allow-deletions` PR label (or ALLOW_DELETIONS=1 locally).",
  );
  console.error(
    "If you did not intend these deletions, the branch was probably built from a stale worktree:",
  );
  console.error(
    "recreate it from origin/main and reapply only your changes. See docs/AGENT_GIT_RUNBOOK.md.",
  );

  const summaryPath = env.GITHUB_STEP_SUMMARY;
  if (summaryPath) {
    try {
      const summary = [
        "### check:deletions failed",
        "",
        `Base: \`${base.slice(0, 9)}\` — ${deleted.length} deleted file(s):`,
        ...deleted.map((file) => `- \`${file}\``),
        "",
        "Add the `allow-deletions` label only for intentional removals. See `docs/AGENT_GIT_RUNBOOK.md`.",
      ].join("\n");
      execFileSync("sh", ["-c", `cat >> "$GITHUB_STEP_SUMMARY"`], { input: `${summary}\n` });
    } catch {
      // The summary is best-effort; the failing exit code is the contract.
    }
  }

  return 1;
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url)
  process.exitCode = main();
