import { readFileSync } from "node:fs";

export const UPSTREAM_REPOSITORY = "Berryon/berryon";
const approval = "maintainer-approved";
// Owner decision (2026-12-07): while repository plumbing is being unified, maintainer-authored
// PRs that touch high-risk paths do not need the approval label. External authors still do.
// The requirement returns automatically after this instant; extend or clear it deliberately.
export const HIGH_RISK_APPROVAL_SUSPENDED_UNTIL = "2026-12-14T00:00:00Z";
const marker = "<!-- berryon-pr-policy -->";
// workflow_run check runs attach to the base branch commit, so they cannot satisfy a
// required check on the PR head. The verdict is published as a commit status on the head SHA;
// the ruleset requires this context.
export const STATUS_CONTEXT = "pr-policy";
// Paths requiring fresh sign-off. Include CI entry points, their helpers and their specs.
export const HIGH_RISK_PATHS = [
  /^apps\/api\/(?:drizzle|src\/db)\//,
  /^(?:apps|packages)\/.*(?:credit|billing|payment|stripe|subscription|auth)/i,
  /^\.github\//,
  /^(?:LICENSE[^/]*|CLA\.md|COMMERCIAL-LICENSE\.md)$/,
  /^scripts\/(?:ci-|check-|pr-policy\.|web-test-selection\.|domain-artifact-local-hint\.|biome\/)/,
];

const template = readFileSync(
  new URL("../.github/pull_request_template.md", import.meta.url),
  "utf8",
);
const required = [...template.matchAll(/^## (.+)$/gm)].map((match) => match[1].trim());
const image = /!\[[^\]\n]*\]\([ \t]*[^\s)][^)\n]*\)|<img\b[^>]*\ssrc\s*=\s*["'][^"']+["'][^>]*>/i;
const evidence =
  /`[ \t]*[^`\s][^`\n]*`|\b\d+\s+(?:tests?\b|passed\b|passing\b)|https?:\/\/[^\s)>]+/i;

export function evaluate({
  body,
  paths,
  maintainer,
  labels,
  action,
  complete = true,
  syncExempt = false,
  now = Date.now(),
}) {
  const failures = [];
  const visible = (body ?? "").replace(/<!--[\s\S]*?(?:-->|$)/g, "").replace(/\r\n/g, "\n");
  const sections = new Map();
  let section;
  let fence;
  for (const line of visible.split("\n")) {
    const delimiter = /^ {0,3}(`{3,}|~{3,})/.exec(line)?.[1];
    const heading = !fence && /^##\s+(.+?)\s*$/.exec(line);
    if (heading) {
      section = heading[1];
    } else if (section) {
      sections.set(section, `${sections.get(section) ?? ""}\n${line}`);
    }
    if (!fence) fence = delimiter;
    else if (delimiter?.startsWith(fence) && line.trim() === delimiter) fence = undefined;
  }
  for (const name of required) {
    if (!sections.get(name)?.trim()) failures.push(`Fill in the **${name}** section.`);
  }
  const verified = sections.get("How verified") ?? "";
  const verifiedLines = verified
    .split("\n")
    .filter((line) => !/\b(?:will|plan(?:ning)? to|intend to|todo)\b/i.test(line));
  if (!verifiedLines.some((line) => evidence.test(line) || image.test(line)))
    failures.push(
      "Include a command, test count, evidence link or screenshot under **How verified**.",
    );
  const ui = paths.some(
    (path) =>
      path.startsWith("apps/web/src/") &&
      !/\.test\.[^/]*$/.test(path) &&
      (path.startsWith("apps/web/src/locales/") || /\.(?:tsx|css)$/.test(path)),
  );
  const visualBlock = [
    ...visible.matchAll(/^```visual-verify[ \t]*\n([\s\S]*?)^```[ \t]*$/gm),
  ].some((match) => match[1].trim());
  if (!syncExempt && ui && !image.test(visible) && !visualBlock)
    failures.push(
      "Attach screenshots manually or with `pnpm verify:web --publish`, or include a visual-verify block.",
    );
  if (!complete)
    failures.push(
      "GitHub returned an incomplete changed-file list. Split the PR or rerun after the file list stabilizes.",
    );
  const risky = !complete || paths.some((path) => HIGH_RISK_PATHS.some((rule) => rule.test(path)));
  const suspended = maintainer && now < Date.parse(HIGH_RISK_APPROVAL_SUSPENDED_UNTIL);
  const requiresApproval = (!syncExempt && !suspended && risky) || !maintainer;
  const removeApproval = requiresApproval && labels.includes(approval) && action === "synchronize";
  if (requiresApproval && (!labels.includes(approval) || removeApproval)) {
    const reasons = [
      risky && "high-risk paths",
      !maintainer && "author lacks maintain/admin access",
    ]
      .filter(Boolean)
      .join(", ");
    failures.push(
      `Ask a maintainer to apply \`${approval}\` to the current revision (${reasons}).`,
    );
  }
  const approvalSuspended = Boolean(suspended && risky && !syncExempt);
  return { failures, removeApproval, ...(approvalSuspended ? { approvalSuspended } : {}) };
}

const triggerPath = ".github/workflows/pr-policy-trigger.yml";

export function parseRecord(source) {
  const match =
    /^(\d+) ([a-f0-9]{40}) (opened|edited|reopened|synchronize|ready_for_review|labeled|unlabeled)$/.exec(
      source.display_title,
    );
  if (
    !match ||
    !Number.isSafeInteger(Number(match[1])) ||
    Number(match[1]) <= 0 ||
    match[2] !== source.head_sha
  )
    throw new Error("Invalid PR policy trigger record");
  return { number: Number(match[1]), action: match[3] };
}

function matchesSource(pr, source) {
  return (
    pr.state === "open" &&
    pr.head.sha === source.head_sha &&
    Number.isSafeInteger(source.head_repository?.id) &&
    pr.head.repo?.id === source.head_repository?.id &&
    pr.head.ref === source.head_branch
  );
}

export async function resolvePull(github, repo, source) {
  const { number } = parseRecord(source);
  const { data: pr } = await github.rest.pulls.get({ ...repo, pull_number: number });
  if (!matchesSource(pr, source)) return 0;
  // Fork workflow runs can have an empty pull_requests array. Require an unambiguous
  // open PR for the server-reported source branch before entering its concurrency group.
  if (source.pull_requests?.length)
    return source.pull_requests.length === 1 && source.pull_requests[0].number === number
      ? number
      : 0;
  const candidates = await github.paginate(github.rest.pulls.list, {
    ...repo,
    head: `${pr.head.repo.owner.login}:${pr.head.ref}`,
    state: "open",
    per_page: 100,
  });
  const matching = candidates.filter((candidate) => matchesSource(candidate, source));
  return matching.length === 1 && matching[0].number === number ? number : 0;
}

// Compare what a commit changes, not where: blob hashes ("index" lines), hunk positions and
// unchanged context differ whenever the downstream file has other local lines.
export function changedLines(diff) {
  const files = [];
  let current;
  for (const line of diff.split("\n")) {
    if (line.startsWith("diff --git ")) {
      current = [line, []];
      files.push(current);
    } else if (!current || line.startsWith("index ") || line.startsWith("@@")) {
    } else if (
      /^(?:\+\+\+ |--- |[+-]|new file mode |deleted file mode |old mode |new mode |rename (?:from|to) |similarity index |Binary files |\\ No newline)/.test(
        line,
      )
    ) {
      current[1].push(line);
    }
  }
  return JSON.stringify(files);
}

async function isUpstreamSync(github, repo, pull, pr, maintainer) {
  if (
    !maintainer ||
    pr.head.ref !== "chore/sync-upstream" ||
    !Number.isSafeInteger(pr.base?.repo?.id) ||
    pr.head.repo?.id !== pr.base.repo.id ||
    `${repo.owner}/${repo.repo}`.toLowerCase() === UPSTREAM_REPOSITORY.toLowerCase()
  )
    return false;

  const { pulls, repos } = github.rest;
  const commits = await github.paginate(pulls.listCommits, { ...pull, per_page: 100 });
  if (!commits.length || commits.length !== pr.commits || commits.at(-1).sha !== pr.head.sha)
    return false;

  const [owner, upstream] = UPSTREAM_REPOSITORY.split("/");
  for (const { sha, commit, parents } of commits) {
    if (parents?.length !== 1) return false;
    const title = commit.message.split("\n", 1)[0];
    if (/^chore\(sync\): advance upstream anchor to [0-9a-f]{8}$/.test(title)) {
      const { data } = await repos.getCommit({ ...repo, ref: sha, per_page: 2 });
      if (
        data.files?.length !== 1 ||
        data.files[0].filename !== ".upstream-sync-sha" ||
        data.files[0].previous_filename
      )
        return false;
      continue;
    }

    const ref = /^\(cherry picked from commit ([0-9a-f]{40})\)$/m.exec(commit.message)?.[1];
    if (!ref) return false;
    const mediaType = { format: "diff" };
    let upstreamDiff;
    try {
      // A SHA can resolve through a fork. Only commits integrated into upstream main qualify.
      const comparison = await repos.compareCommitsWithBasehead({
        owner,
        repo: upstream,
        basehead: `main...${ref}`,
        per_page: 1,
      });
      if (!["behind", "identical"].includes(comparison.data.status)) return false;
      upstreamDiff = (await repos.getCommit({ owner, repo: upstream, ref, mediaType })).data;
    } catch (error) {
      if (error.status === 404) return false;
      throw error;
    }
    const { data: diff } = await repos.getCommit({ ...repo, ref: sha, mediaType });
    if (typeof diff !== "string" || typeof upstreamDiff !== "string") return false;
    const mine = changedLines(diff);
    if (mine === "[]" || mine !== changedLines(upstreamDiff)) return false;
  }
  return true;
}

export async function run(github, repo, number, action, source, now = Date.now()) {
  const { pulls, issues, repos } = github.rest;
  const issue = { ...repo, issue_number: number };
  const pull = { ...repo, pull_number: number };
  const { data: pr } = await pulls.get(pull);
  if (!matchesSource(pr, source)) return;
  const files = await github.paginate(pulls.listFiles, { ...pull, per_page: 100 });
  let maintainer = false;
  try {
    const { data } = await repos.getCollaboratorPermissionLevel({
      ...repo,
      username: pr.user.login,
    });
    maintainer =
      data.permission === "admin" ||
      data.role_name === "maintain" ||
      data.user?.permissions?.maintain === true;
  } catch (error) {
    if (error.status !== 404) throw error;
  }
  const comments = await github.paginate(issues.listComments, { ...issue, per_page: 100 });
  const previous = comments.find(
    (comment) => comment.user?.login === "github-actions[bot]" && comment.body?.startsWith(marker),
  );
  const paths = files.flatMap((f) =>
    f.previous_filename ? [f.filename, f.previous_filename] : [f.filename],
  );
  const revision = `<!-- evaluated-head ${pr.head.sha} -->`;
  // A contributor can change the trigger's reported action. For changes to that
  // workflow, derive revision changes from our own comment, including first sight.
  if (paths.includes(triggerPath) || files.length !== pr.changed_files) {
    action = previous?.body?.split("\n")[1] === revision ? "edited" : "synchronize";
  } else if (
    previous?.body?.includes("<!-- evaluated-head ") &&
    previous.body.split("\n")[1] !== revision
  ) {
    action = "synchronize";
  }
  const syncExempt =
    files.length === pr.changed_files && (await isUpstreamSync(github, repo, pull, pr, maintainer));
  const { failures, removeApproval, approvalSuspended } = evaluate({
    now,
    syncExempt,
    body: pr.body,
    paths,
    complete: files.length === pr.changed_files,
    labels: pr.labels.map((l) => l.name),
    maintainer,
    action,
  });
  // File and comment pagination can outlive the revision we started checking.
  if (!matchesSource((await pulls.get(pull)).data, source)) return;
  if (removeApproval) {
    try {
      await issues.removeLabel({ ...issue, name: approval });
    } catch (error) {
      if (error.status !== 404) throw error;
    }
  }
  const body = [
    marker,
    revision,
    failures.length ? "**PR policy needs changes**" : "**PR policy resolved** — all rules pass.",
    ...(approvalSuspended
      ? [
          `High-risk paths changed; the \`${approval}\` requirement is suspended for maintainer-authored PRs until ${HIGH_RISK_APPROVAL_SUSPENDED_UNTIL}.`,
        ]
      : []),
    ...(syncExempt
      ? [
          "Upstream sync exemption applied. Skipped the screenshot requirement and high-risk path approval label requirement.",
        ]
      : []),
    ...failures.map((message) => `- ${message}`),
  ].join("\n");
  if (!previous) await issues.createComment({ ...issue, body });
  else if (previous.body !== body)
    await issues.updateComment({ ...repo, comment_id: previous.id, body });
  await repos.createCommitStatus({
    ...repo,
    sha: pr.head.sha,
    context: STATUS_CONTEXT,
    state: failures.length ? "failure" : "success",
    description: (failures.length
      ? `${failures.length} rule(s) need changes; see the PR policy comment`
      : "All PR policy rules pass"
    ).slice(0, 140),
    target_url: pr.html_url,
  });
}
