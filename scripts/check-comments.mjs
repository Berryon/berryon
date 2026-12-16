import { execFileSync } from "node:child_process";
import { lstatSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { parseSync } from "oxc-parser";

const source = (file) =>
  /\.[cm]?[jt]sx?$/.test(file) &&
  !file.startsWith("apps/web/src/lib/svg/vendor/") &&
  !file.endsWith(".generated.ts") &&
  !file.endsWith("/worker-configuration.d.ts");

const exempt =
  /^(?:biome-ignore(?:-all)?\s|eslint-disable(?:-next-line|-line)?\s|@ts-expect-error\s|@vite-ignore$|(?:cdn-image|shape-meta)-ok:\s+\S|\/\s*<reference\s|@(?:license|copyright|preserve|deprecated|type|param|returns?)\b|SPDX-License-Identifier:|Copyright\b|[#@]__PURE__$|sql$)/i;

export function measure(file, text) {
  const result = parseSync(file, text);
  if (result.errors.length) throw new Error(`${file}: ${result.errors[0].message}`);
  let count = 0;
  let lines = 0;
  for (const { value, start } of result.comments) {
    if (start === 0 && text.startsWith("#!")) continue;
    if (exempt.test(value.trim().replace(/^[\s*]+/, ""))) continue;
    count++;
    lines += value.split(/\r\n?|\n/).length;
  }
  return { count, lines };
}

export function regressions(base, cwd = process.cwd()) {
  const git = (...args) =>
    execFileSync("git", args, { cwd, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  const ref = git("rev-parse", "--verify", "--end-of-options", `${base}^{commit}`).trim();
  const diff = git("diff", "--name-status", "-z", "-M", "--diff-filter=AMRT", ref, "--").split(
    "\0",
  );
  const changes = [];
  for (let i = 0; diff[i]; ) {
    const status = diff[i++];
    const old = diff[i++];
    const file = status.startsWith("R") ? diff[i++] : old;
    changes.push([status === "A" ? "" : old, file]);
  }
  for (const file of git("ls-files", "--others", "--exclude-standard", "-z").split("\0")) {
    if (file) changes.push(["", file]);
  }
  const problems = [];
  for (const [old, file] of changes) {
    if (!source(file)) continue;
    const path = join(cwd, file);
    if (!lstatSync(path).isFile()) continue;
    const before =
      old && source(old) ? measure(old, git("show", `${ref}:${old}`)) : { count: 0, lines: 0 };
    const after = measure(file, readFileSync(path, "utf8"));
    if (after.count > before.count || after.lines > before.lines) {
      problems.push(
        `${file}: comments ${before.count} → ${after.count}, lines ${before.lines} → ${after.lines}`,
      );
    }
  }
  return problems;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const problems = regressions(process.argv[2] ?? "HEAD");
  if (problems.length) {
    console.error(
      `Comment budget exceeded. Prefer names, tests or an ADR.\n${problems.join("\n")}`,
    );
    process.exitCode = 1;
  }
}
