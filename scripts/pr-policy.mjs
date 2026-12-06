import { readFileSync } from "node:fs";

const approval = "maintainer-approved";
const marker = "<!-- berryon-pr-policy -->";
// pull_request_target check runs attach to the base branch commit, so they cannot satisfy a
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

export function evaluate({ body, paths, maintainer, labels, action, complete = true }) {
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
  if (ui && !image.test(visible) && !visualBlock)
    failures.push(
      "Attach screenshots manually or with `pnpm verify:web --publish`, or include a visual-verify block.",
    );
  if (!complete)
    failures.push(
      "GitHub returned an incomplete changed-file list. Split the PR or rerun after the file list stabilizes.",
    );
  const risky = !complete || paths.some((path) => HIGH_RISK_PATHS.some((rule) => rule.test(path)));
  const requiresApproval = risky || !maintainer;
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
  return { failures, removeApproval };
}

export async function run(github, context) {
  const { pulls, issues, repos } = github.rest;
  const issue = { ...context.repo, issue_number: context.issue.number };
  const pull = { ...context.repo, pull_number: context.issue.number };
  const { data: pr } = await pulls.get(pull);
  const files = await github.paginate(pulls.listFiles, { ...pull, per_page: 100 });
  let maintainer = false;
  try {
    const { data } = await repos.getCollaboratorPermissionLevel({
      ...context.repo,
      username: pr.user.login,
    });
    maintainer =
      data.permission === "admin" ||
      data.role_name === "maintain" ||
      data.user?.permissions?.maintain === true;
  } catch (error) {
    if (error.status !== 404) throw error;
  }
  const { failures, removeApproval } = evaluate({
    body: pr.body,
    paths: files.flatMap((f) =>
      f.previous_filename ? [f.filename, f.previous_filename] : [f.filename],
    ),
    complete: files.length === pr.changed_files,
    labels: pr.labels.map((l) => l.name),
    maintainer,
    action: context.payload.action,
  });
  if (removeApproval) {
    try {
      await issues.removeLabel({ ...issue, name: approval });
    } catch (error) {
      if (error.status !== 404) throw error;
    }
  }
  const body = [
    marker,
    failures.length ? "**PR policy needs changes**" : "**PR policy resolved** — all rules pass.",
    ...failures.map((message) => `- ${message}`),
  ].join("\n");
  const comments = await github.paginate(issues.listComments, { ...issue, per_page: 100 });
  const previous = comments.find(
    (comment) => comment.user?.login === "github-actions[bot]" && comment.body?.startsWith(marker),
  );
  if (!previous) await issues.createComment({ ...issue, body });
  else if (previous.body !== body)
    await issues.updateComment({ ...context.repo, comment_id: previous.id, body });
  await repos.createCommitStatus({
    ...context.repo,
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
