import { cleanWorktreeDatabases, prepareTemplate } from "./test-databases";

if (process.argv.includes("--cleanup")) {
  await cleanWorktreeDatabases();
} else {
  const migrations = process.argv.includes("--migrations");
  await prepareTemplate(migrations, migrations);
}
