import { inject } from "vitest";
import { workerUrl } from "./test-databases";

const poolId = process.env.VITEST_POOL_ID ?? "";
const workerUrls = inject("workerUrls");
const url =
  workerUrls?.[poolId] ??
  (await workerUrl(inject("databaseProject"), poolId, inject("schemaFingerprint")));
process.env.DATABASE_URL = url;
process.env.TEST_DATABASE_URL = url;
