import type { TestProject } from "vitest/node";
import {
  adminConnection,
  type DatabaseProject,
  lockProject,
  prepareTemplate,
} from "./test-databases";

declare module "vitest" {
  interface ProvidedContext {
    databaseProject: DatabaseProject;
    schemaFingerprint: string;
  }
}

export default async function setup(project: TestProject) {
  const name = project.name;
  if (name !== "database" && name !== "rollback-database")
    throw new Error("Unexpected database project");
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
