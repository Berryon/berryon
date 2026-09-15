/** biome-ignore-all lint/suspicious/noUndeclaredEnvVars: Direct CI/local verification command. */
import { spawnSync } from "node:child_process";
import { pathToFileURL } from "node:url";
import { changedFiles, classifyChanges } from "./ci-scope.mjs";

export function checkCommands(mode, scope) {
  if (!["pr", "quick", "full"].includes(mode)) throw new Error(`Unknown check mode: ${mode}`);
  if (mode === "full")
    return [
      ["--filter", "@repo/api", "db:migrate:test"],
      ["quality"],
      ["--filter", "@repo/web", "build:bundle"],
      ["check:domain-artifacts"],
    ];
  const commands = [["check:pnpm"], ["test:root"]];
  if (scope.docs_only) return commands;
  commands.push([
    "exec",
    "biome",
    "check",
    "scripts/ci-scope.mjs",
    "scripts/ci-check.mjs",
    "scripts/ci-scope.test.mjs",
    "scripts/production-release.mjs",
    "scripts/publish-production.test.mjs",
  ]);
  for (const guard of [
    "check:domain-config",
    "check:lines",
    "check:cdn-image",
    "check:shape-meta",
    "check:generation-runtime-boundary",
  ])
    commands.push([guard]);
  if (mode === "quick") return commands;
  if (scope.database) {
    if (scope.migrations) commands.push(["--filter", "@repo/api", "db:migrate:test"]);
    commands.push(["test:prepare"]);
  }
  for (const path of scope.packages) {
    const name = path.split("/")[1];
    const pkg = ["--filter", `@repo/${name}`];
    if (name !== "worker") commands.push([...pkg, "lint"]);
    if (name === "web") {
      commands.push([...pkg, "exec", "react-router", "typegen"]);
      commands.push([...pkg, "exec", "tsc", "--noEmit"]);
      commands.push([...pkg, "exec", "tsc", "-p", "tsconfig.node.json"]);
    } else if (name === "media-processor") {
      commands.push([...pkg, "build"], [...pkg, "build:container"]);
    } else commands.push([...pkg, "exec", "tsc", "--noEmit"]);
    if (name === "api") commands.push([...pkg, "exec", "vitest", "run"]);
    else commands.push([...pkg, name === "worker" ? "test" : "test:run"]);
    if (name === "web") commands.push([...pkg, "build:bundle"], ["check:domain-artifacts"]);
  }
  return commands;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const [mode = "pr", ...args] = process.argv.slice(2);
    if (args.length && (args.length !== 2 || args[0] !== "--base" || !args[1]))
      throw new Error("Usage: ci-check.mjs pr|quick|full [--base origin/main]");
    const scope = classifyChanges(
      changedFiles(args[1] ?? process.env.CI_BASE_SHA ?? "origin/main", !process.env.CI),
    );
    console.log(`Verification mode: ${mode}; scope: ${JSON.stringify(scope)}`);
    const commands = checkCommands(mode, scope);
    if (mode === "full" || (mode === "pr" && scope.database))
      console.log(
        "Database checks reset berryon_test. Do not run database suites concurrently across worktrees.",
      );
    for (const args of commands) {
      console.log(`> corepack pnpm@11.25.0 ${args.join(" ")}`);
      const result = spawnSync("corepack", ["pnpm@11.25.0", ...args], { stdio: "inherit" });
      if (result.error) throw result.error;
      if (result.status !== 0) {
        process.exitCode = result.status ?? 1;
        break;
      }
    }
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
