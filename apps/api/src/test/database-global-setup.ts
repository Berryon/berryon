import type { TestProject } from "vitest/node";
import { adminConnection, lockProject, prepareTemplate } from "./test-databases";

import { projects } from "./workspace-config";

declare module "vitest" {
  interface ProvidedContext {
    databaseProject: string;
    schemaFingerprint: string;
  }
}

export default async function setup(project: TestProject) {
  const name = project.name;
  if (!projects.has(name)) throw new Error("Unexpected database project");
  // Hold the lock for the run so two invocations in this worktree cannot truncate the same worker.
  const admin = adminConnection();
  try {
    await lockProject(admin, name);
    project.provide("databaseProject", name);
    project.provide(
      "schemaFingerprint",
      await prepareTemplate(process.env.TEST_SCHEMA_MODE === "migrations"),
    );
    return () => admin.end();
  } catch (error) {
    await admin.end();
    throw error;
  }
}
