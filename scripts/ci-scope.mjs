/** biome-ignore-all lint/suspicious/noUndeclaredEnvVars: Runs directly in GitHub Actions, outside Turbo caching. */
import { execFileSync } from "node:child_process";
import { appendFileSync, readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

export const packagePaths = [
  "packages/generation-core",
  "packages/shared",
  "apps/media-processor",
  "apps/generation-runtime",
  "apps/api",
  "apps/web",
  "apps/worker",
];

const manifests = packagePaths.map((path) =>
  JSON.parse(readFileSync(new URL(`../${path}/package.json`, import.meta.url), "utf8")),
);

export function classifyChanges(files) {
  const selected = new Set();
  let full = files.length === 0;
  let docsOnly = files.length > 0;
  for (const file of files) {
    if (/^(?:docs\/.*\.md|(?:.*\/)?(?:AGENTS|CLAUDE)\.md|README\.md)$/.test(file)) continue;
    docsOnly = false;
    const path = packagePaths.find((path) => file.startsWith(`${path}/`));
    if (path) selected.add(path);
    else if (
      !/^(?:\.github\/workflows\/[^/]+\.ya?ml|scripts\/(?:ci-(?:scope|check)|production-release|publish-production)(?:\.test)?\.(?:mjs|sh))$/.test(
        file,
      )
    ) {
      // ponytail: unknown/global inputs check all packages; no speculative file-level test selection.
      full = true;
    }
  }
  if (full) for (const path of packagePaths) selected.add(path);
  // Include source imports and the Cloudflare service binding not declared as workspace deps.
  for (let previous = -1; previous !== selected.size; ) {
    previous = selected.size;
    for (const [index, pkg] of manifests.entries()) {
      const deps = { ...pkg.dependencies, ...pkg.devDependencies };
      if (packagePaths[index] === "apps/worker") deps["@repo/api"] = "workspace:*";
      if (packagePaths[index] === "apps/generation-runtime")
        deps["@repo/media-processor"] = "workspace:*";
      if (
        manifests.some(
          (dependency, depIndex) =>
            selected.has(packagePaths[depIndex]) && deps[dependency.name]?.startsWith("workspace:"),
        )
      )
        selected.add(packagePaths[index]);
    }
  }
  return {
    docs_only: docsOnly,
    packages: packagePaths.filter((path) => selected.has(path)),
    database: selected.has("apps/api") || selected.has("apps/generation-runtime"),
    migrations:
      full ||
      files.some((file) =>
        /^(?:apps\/api\/(?:drizzle\/|src\/db\/|src\/test\/push-schema\.ts$|drizzle\.config\.ts$|package\.json$)|(?:pnpm-lock\.yaml|\.github\/workflows\/quality\.yml|scripts\/ci-scope\.mjs)$)/.test(
          file,
        ),
      ),
  };
}

export function changedFiles(base, local = false) {
  if (!base || /^0+$/.test(base)) return [];
  try {
    const git = (args) =>
      execFileSync("git", args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    const files = git([
      "diff",
      "--name-only",
      "--no-renames",
      "-z",
      base,
      ...(local ? [] : ["HEAD"]),
    ]);
    const untracked = local ? git(["ls-files", "--others", "--exclude-standard", "-z"]) : "";
    return [...new Set(`${files}${untracked}`.split("\0").filter(Boolean))];
  } catch {
    console.warn("Unable to determine changed files; checking all packages.");
    return [];
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const scope = classifyChanges(changedFiles(process.env.CI_BASE_SHA));
  for (const [key, value] of Object.entries(scope)) {
    appendFileSync(process.env.GITHUB_OUTPUT, `${key}=${JSON.stringify(value)}\n`);
  }
  console.log(scope);
}
