import type { TestProject } from "vitest/node";
import { adminConnection, lockProject, prepareTemplate, prepareWorkerUrls } from "./test-databases";

import { projects } from "./workspace-config";

declare module "vitest" {
  interface ProvidedContext {
    databaseProject: string;
    schemaFingerprint: string;
    workerUrls: Record<string, string>;
  }
}

export default async function setup(project: TestProject) {
  const name = project.name;
  if (!projects.has(name)) throw new Error("Unexpected database project");
  // Hold the lock for the run so two invocations in this worktree cannot truncate the same worker.
  const admin = adminConnection();
  try {
    await lockProject(admin, name);
    const digest = await prepareTemplate(process.env.TEST_SCHEMA_MODE === "migrations");
    const configured = Number(project.config.maxWorkers);
    const count =
      Number.isSafeInteger(configured) && configured >= 1
        ? configured
        : Math.max(1, Number(process.env.API_TEST_WORKERS || 4));
    const workerUrls = await prepareWorkerUrls(name, count, digest);
    project.provide("databaseProject", name);
    project.provide("schemaFingerprint", digest);
    project.provide("workerUrls", workerUrls);
    return () => admin.end();
  } catch (error) {
    await admin.end();
    throw error;
  }
}
