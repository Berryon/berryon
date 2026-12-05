import { readdirSync, readFileSync, statSync } from "node:fs";
import { relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export type RuntimeBoundaryFile = {
  path: string;
  content: string;
};

export type RuntimeBoundaryViolation = {
  path: string;
  rule: string;
};

const ALWAYS_FORBIDDEN = [
  {
    pattern: /GenerationTaskRepository|generation-task-repository/,
    rule: "generation runtime must not import or name the legacy task repository",
  },
  {
    pattern: /heartbeat_at|heartbeatAt/,
    rule: "generation runtime must not depend on legacy task heartbeat fields",
  },
  {
    pattern: /apps\/api\/src\/worker|from\s+["'][^"']*\/worker(?:\/|["'])/,
    rule: "generation runtime must not import the legacy Worker",
  },
] as const;

function isOutboxOrPayment(path: string): boolean {
  return path.includes("/outbox/") || path.includes("/payment/");
}

export function findGenerationRuntimeBoundaryViolations(
  file: RuntimeBoundaryFile,
): RuntimeBoundaryViolation[] {
  const violations: RuntimeBoundaryViolation[] = [];
  for (const rule of ALWAYS_FORBIDDEN) {
    if (rule.pattern.test(file.content)) violations.push({ path: file.path, rule: rule.rule });
  }

  if (!isOutboxOrPayment(file.path)) {
    if (/next_attempt_at/.test(file.content)) {
      violations.push({
        path: file.path,
        rule: "task-level next_attempt_at is legacy-only outside dispatch/payment outboxes",
      });
    }
    if (/\battempt_count\b/.test(file.content)) {
      violations.push({
        path: file.path,
        rule: "task-level attempt_count is legacy-only outside dispatch/payment outboxes",
      });
    }
  }

  const normalizedSql = file.content.replace(/\s+/g, " ");
  if (
    /(?:FROM|UPDATE)\s+["']?generation_tasks["']?.{0,1200}FOR UPDATE SKIP LOCKED/i.test(
      normalizedSql,
    ) ||
    /FOR UPDATE SKIP LOCKED.{0,1200}(?:FROM|UPDATE)\s+["']?generation_tasks["']?/i.test(
      normalizedSql,
    )
  ) {
    violations.push({
      path: file.path,
      rule: "generation runtime must not poll generation_tasks with FOR UPDATE SKIP LOCKED",
    });
  }
  return violations;
}

function sourceFiles(directory: string): string[] {
  return readdirSync(directory).flatMap((entry) => {
    if (entry === "node_modules" || entry === "dist") return [];
    const path = resolve(directory, entry);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return path.endsWith(".ts") ? [path] : [];
  });
}

export function checkGenerationRuntimeBoundary(workspaceRoot: string): RuntimeBoundaryViolation[] {
  const runtimeRoot = resolve(workspaceRoot, "apps/generation-runtime");
  return sourceFiles(runtimeRoot).flatMap((path) =>
    findGenerationRuntimeBoundaryViolations({
      path: relative(workspaceRoot, path),
      content: readFileSync(path, "utf8"),
    }),
  );
}

function main() {
  const workspaceRoot = resolve(fileURLToPath(new URL("..", import.meta.url)));
  const violations = checkGenerationRuntimeBoundary(workspaceRoot);
  if (violations.length > 0) {
    for (const violation of violations) {
      console.error(`${violation.path}: ${violation.rule}`);
    }
    process.exitCode = 1;
    return;
  }
  console.log("✅ generation runtime does not depend on legacy task polling or lease fields");
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
