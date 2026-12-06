import { inject } from "vitest";
import { workerUrl } from "./test-databases";

const url = await workerUrl(
  inject("databaseProject"),
  process.env.VITEST_POOL_ID ?? "",
  inject("schemaFingerprint"),
);
process.env.DATABASE_URL = url;
process.env.TEST_DATABASE_URL = url;
