import { execFileSync } from "node:child_process";
import { lstatSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { parseSync } from "oxc-parser";
import { Input } from "postcss";
import tokenize from "postcss/lib/tokenize";

const source = (file) =>
  /(?:\.[cm]?[jt]sx?|\.css)$/.test(file) &&
  !file.startsWith("apps/web/src/lib/svg/vendor/") &&
  !file.endsWith(".generated.ts") &&
  !file.endsWith("/worker-configuration.d.ts");

const exempt =
  /^(?:@vite-ignore$|\/\s*<reference\s|@(?:license|copyright|preserve|deprecated|type|param|returns?)\b|SPDX-License-Identifier:|Copyright\b|[#@]__PURE__$|sql$)/i;
const suppression =
  /^(?:biome-ignore(?:-all|-start|-end)?|eslint-disable(?:-next-line|-line)?|@ts-(?:expect-error|ignore|nocheck)|(?:cdn-image|shape-meta)-ok)\b/;
const repositoryPath =
  /(?:^|[\s(\x60"'（【“‘，。：；、])(?:\.\/)?((?:apps|packages|scripts|docs)\/[\w./-]+\.(?:[cm]?[jt]sx?|md|css|sh|json|ya?ml))(?=$|[\s)\x60"':#,.;）】”’，。：；、！？])/g;

function comments(file, text) {
  if (file.endsWith(".css")) {
    const input = new Input(text, { from: file, map: false });
    const tokens = tokenize(input);
    const result = [];
    while (!tokens.endOfFile()) {
      const [kind, raw, start] = tokens.nextToken();
      if (kind === "comment") result.push({ start, value: raw.slice(2, -2) });
    }
    return result;
  }
  const parsed = parseSync(file, text);
  if (parsed.errors.length) throw new Error(`${file}: ${parsed.errors[0].message}`);
  return parsed.comments.filter(({ start }) => start !== 0 || !text.startsWith("#!"));
}

function budget(items) {
  let count = 0;
  let lines = 0;
  for (const { value } of items) {
    const body = value.replace(/^[\s*]+/, "").trimEnd();
    if (
      exempt.test(body) ||
      (suppression.test(body) && !/^@ts-(?:ignore|nocheck)\b/.test(body)) ||
      /^!\s*(?:@license|Copyright|SPDX-)/i.test(body)
    )
      continue;
    count++;
    lines += value.split(/\r\n?|\n/).length;
  }
  return { count, lines };
}

export function measure(file, text) {
  return budget(comments(file, text));
}

function* additions(before, after) {
  const remaining = new Map();
  for (const { value } of before) remaining.set(value, (remaining.get(value) ?? 0) + 1);
  for (const entry of after) {
    const count = remaining.get(entry.value) ?? 0;
    if (count) remaining.set(entry.value, count - 1);
    else yield entry;
  }
}

function hasReason(body) {
  if (body.startsWith("@ts-")) return /^@\S+\s+(?:--\s*)?[\p{L}\p{N}]/u.test(body);
  if (body.startsWith("eslint-")) return /\s--\s+\S/.test(body);
  return /:\s*\S/.test(body);
}

function inspect(body, exists, file) {
  if (suppression.test(body) && !hasReason(body)) return "Provide a reason for the suppression.";
  if (
    /^\s*(?:TODO|FIXME|HACK)\b/im.test(body) &&
    !/(?:#\d+\b|\b[A-Z]+-\d+\b|https?:\/\/\S+)/.test(body)
  )
    return "Link the outstanding work to an issue.";
  if (/^(?:[-=_─━*]\s*){5,}/m.test(body)) return "Remove the decorative separator.";
  return missingReference(body, exists, file);
}

const workspaceOf = (file) => file.match(/^(?:apps|packages)\/[^/]+\//)?.[0];

function resolves(path, exists, file) {
  const workspace = workspaceOf(file);
  return (
    exists(path) || (workspace && !/^(?:apps|packages)\//.test(path) && exists(workspace + path))
  );
}

function missingReference(body, exists, file, wasValid = () => true) {
  for (const [, path] of body.matchAll(repositoryPath)) {
    if (!resolves(path, exists, file) && wasValid(path))
      return `Missing repository reference: ${path}`;
  }
}

function reviewHint(body, following) {
  if (body.split("\n").length > 5 || body.length > 400)
    return "Consider documenting the decision in an ADR.";
  const target = following.match(
    /^\s*(?:export\s+)?(?:async\s+)?(?:function|const|class|interface|type)\s+(\w+)/,
  )?.[1];
  const normalize = (s) => s.toLowerCase().replace(/[\s_.-]/g, "");
  if (target && normalize(body) === normalize(target))
    return "Comment repeats the declaration name.";
}

export function regressions(
  base,
  cwd = process.cwd(),
  { staged = false, warn = console.warn } = {},
) {
  const git = (...args) =>
    execFileSync("git", args, { cwd, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  const ref = git("rev-parse", "--verify", "--end-of-options", `${base}^{commit}`).trim();
  const diff = git(
    "diff",
    ...(staged ? ["--cached"] : []),
    "--raw",
    "--no-abbrev",
    "-z",
    "-M",
    "--diff-filter=AMRT",
    ref,
    "--",
  ).split("\0");
  const changes = [];
  for (let i = 0; diff[i]; ) {
    const [oldMode, mode, oldId, id, status] = diff[i++].split(" ");
    const old = diff[i++];
    const file = status.startsWith("R") ? diff[i++] : old;
    if (mode.startsWith("100"))
      changes.push({ file, old, oldId: oldMode.startsWith(":100") ? oldId : null, id });
  }
  const untracked = staged
    ? []
    : git("ls-files", "--others", "--exclude-standard", "-z").split("\0").filter(Boolean);
  for (const file of untracked) changes.push({ file });
  let paths;
  const exists = (path) => {
    paths ??= new Set([...git("ls-files", "--cached", "-z").split("\0"), ...untracked]);
    return (
      paths.has(path) &&
      (staged || !!lstatSync(join(cwd, path), { throwIfNoEntry: false })?.isFile())
    );
  };
  let basePaths;
  const existed = (path) => {
    basePaths ??= new Set(git("ls-tree", "-r", "--name-only", "-z", ref).split("\0"));
    return basePaths.has(path);
  };
  const problems = [];
  for (const { file, old, oldId, id } of changes) {
    if (!source(file)) continue;
    const path = join(cwd, file);
    if (!staged && !lstatSync(path).isFile()) continue;
    const text = staged ? git("cat-file", "blob", id) : readFileSync(path, "utf8");
    const prior = oldId && source(old) ? comments(old, git("cat-file", "blob", oldId)) : [];
    const current = comments(file, text);
    const before = budget(prior),
      after = budget(current);
    if (after.count > before.count || after.lines > before.lines) {
      problems.push(
        `${file}: comments ${before.count} → ${after.count}, lines ${before.lines} → ${after.lines}`,
      );
    }
    const added = new Set(additions(prior, current));
    const moved = old && workspaceOf(old) !== workspaceOf(file);
    for (const entry of moved ? current : added) {
      const { value, start, end } = entry;
      const body = value.replace(/^\s*\* ?/gm, "").trim();
      const changed = added.has(entry);
      const problem = changed
        ? inspect(body, exists, file)
        : missingReference(body, exists, file, (path) => resolves(path, existed, old));
      const hint =
        problem ||
        (changed &&
          !exempt.test(body) &&
          !suppression.test(body) &&
          reviewHint(body, end ? text.slice(end, end + 200) : ""));
      if (!hint) continue;
      const message = `${file}:${text.slice(0, start).split("\n").length}: ${hint}`;
      if (problem) problems.push(message);
      else warn(message);
    }
  }
  return problems;
}

function branchBase() {
  const git = (...args) => execFileSync("git", args, { encoding: "utf8", stdio: "pipe" }).trim();
  try {
    return git("merge-base", "origin/main", "HEAD");
  } catch {
    return "HEAD";
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const arg = process.argv[2];
  const staged = arg === "--staged";
  const base = staged ? "HEAD" : arg === "--branch" ? branchBase() : (arg ?? "HEAD");
  const problems = regressions(base, process.cwd(), { staged });
  if (problems.length) {
    console.error(`Comment checks failed. Prefer names, tests or an ADR.\n${problems.join("\n")}`);
    process.exitCode = 1;
  }
}
