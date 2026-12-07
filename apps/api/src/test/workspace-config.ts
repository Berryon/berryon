import { existsSync, readFileSync } from "node:fs";

interface TestWorkspace {
  unitTests?: string[];
  databaseIncludes?: string[];
  databaseExcludes?: string[];
  databasePort?: number;
  projectPrefixes?: Record<string, string>;
}

const file = new URL("../../test-workspace.local.json", import.meta.url);
export const workspace: TestWorkspace = existsSync(file)
  ? JSON.parse(readFileSync(file, "utf8"))
  : {};

export function databaseProjects(extra: Record<string, string> = {}) {
  const projects = new Map([
    ["database", ""],
    ["rollback-database", "rollback_"],
  ]);
  for (const [project, prefix] of Object.entries(extra)) {
    if (
      !/^[a-z][a-z0-9-]*$/.test(project) ||
      projects.has(project) ||
      !/^[a-z]{1,16}_$/.test(prefix) ||
      [...projects.values()].includes(prefix)
    )
      throw new Error(`Invalid test database project: ${project}`);
    projects.set(project, prefix);
  }
  return projects;
}

export const projects = databaseProjects(workspace.projectPrefixes);
export const defaultTestDatabaseUrl = `postgresql://postgres:postgres@localhost:${workspace.databasePort ?? 5435}/berryon_test`;

export function workerDatabaseName(prefix: string, project: string, poolId: string) {
  if (!/^[1-9]\d*$/.test(poolId)) throw new Error("Missing Vitest pool ID");
  const suffix = projects.get(project);
  if (suffix === undefined) throw new Error("Unexpected database project");
  return `${prefix}_${suffix}${poolId}_test`;
}

export function workerDatabasePattern(prefix: string) {
  return `^${prefix}_(${[...projects.values()].join("|")})[1-9][0-9]*(_test)?$`;
}
