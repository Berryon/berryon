/** biome-ignore-all lint/suspicious/noUndeclaredEnvVars: Runs directly in GitHub Actions, outside Turbo caching. */
import { execFileSync } from "node:child_process";
import { appendFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

export function classifyChanges(files) {
  return {
    // An empty/unknown diff must never bypass verification.
    docs_only:
      files.length > 0 &&
      files.every((file) =>
        /^(?:docs\/.*\.md|(?:.*\/)?(?:AGENTS|CLAUDE)\.md|README\.md)$/.test(file),
      ),
    migrations:
      files.length === 0 ||
      files.some((file) =>
        /^(?:apps\/api\/(?:drizzle\/|src\/db\/|src\/test\/push-schema\.ts$|drizzle\.config\.ts$|package\.json$)|(?:pnpm-lock\.yaml|\.github\/workflows\/quality\.yml|scripts\/ci-scope\.mjs)$)/.test(
          file,
        ),
      ),
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  let files = [];
  const base = process.env.CI_BASE_SHA;
  if (base && !/^0+$/.test(base)) {
    try {
      files = execFileSync("git", ["diff", "--name-only", "--no-renames", "-z", base, "HEAD"], {
        encoding: "utf8",
      })
        .split("\0")
        .filter(Boolean);
    } catch {
      console.warn("Unable to determine changed files; running all checks.");
    }
  }
  const scope = classifyChanges(files);
  for (const [key, value] of Object.entries(scope)) {
    appendFileSync(process.env.GITHUB_OUTPUT, `${key}=${value}\n`);
  }
  console.log(scope);
}
