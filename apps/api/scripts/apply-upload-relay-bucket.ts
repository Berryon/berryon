import { existsSync } from "node:fs";
import { pathToFileURL } from "node:url";
import {
  type CORSRule,
  GetBucketCorsCommand,
  GetBucketLifecycleConfigurationCommand,
  type LifecycleRule,
  PutBucketCorsCommand,
  PutBucketLifecycleConfigurationCommand,
} from "@aws-sdk/client-s3";
import { getUploadRelay } from "../src/lib/upload-relay";

const ruleId = "berryon-upload-relay";

function onlyMissingConfiguration(error: unknown, name: string) {
  const e = error as { name?: string; Code?: string };
  if (e.name !== name && e.Code !== name) throw error;
}

export async function applyUploadRelayBucket(args: string[]) {
  const dryRun = args.includes("--dry-run");
  const origins = [
    ...new Set(
      args
        .filter((arg) => arg !== "--dry-run")
        .map((arg) => {
          const url = new URL(arg);
          if (
            !["http:", "https:"].includes(url.protocol) ||
            url.username ||
            url.password ||
            url.search ||
            url.hash ||
            url.pathname !== "/" ||
            url.hostname.includes("*")
          )
            throw new Error("Expected an HTTP(S) origin");
          return url.origin;
        }),
    ),
  ];
  if (!origins.length) throw new Error("Supply at least one Web origin");
  const relay = getUploadRelay();
  if (!relay) throw new Error("Upload relay is not configured");
  const { read: client, bucket: Bucket } = relay;
  const cors = await client
    .send(new GetBucketCorsCommand({ Bucket }))
    .catch((error) => onlyMissingConfiguration(error, "NoSuchCORSConfiguration"));
  const lifecycle = await client
    .send(new GetBucketLifecycleConfigurationCommand({ Bucket }))
    .catch((error) => onlyMissingConfiguration(error, "NoSuchLifecycleConfiguration"));
  const upload = {
    AllowedMethods: ["PUT"],
    AllowedHeaders: ["content-type"],
    MaxAgeSeconds: 3600,
  };
  const isOurs = (rule: CORSRule) =>
    rule.ID === ruleId ||
    Object.entries(upload).every(
      ([name, value]) => JSON.stringify(rule[name as keyof CORSRule]) === JSON.stringify(value),
    );
  const CORSRules = [
    ...(cors?.CORSRules ?? []).filter((rule) => !isOurs(rule)),
    { ID: ruleId, AllowedOrigins: origins, ...upload },
  ];
  const Rules: LifecycleRule[] = [
    ...(lifecycle?.Rules ?? []).filter((rule) => rule.ID !== ruleId),
    { ID: ruleId, Status: "Enabled", Filter: { Prefix: "uploads/" }, Expiration: { Days: 1 } },
  ];
  if (!dryRun) {
    await client.send(new PutBucketCorsCommand({ Bucket, CORSConfiguration: { CORSRules } }));
    await client.send(
      new PutBucketLifecycleConfigurationCommand({
        Bucket,
        LifecycleConfiguration: { Rules },
        TransitionDefaultMinimumObjectSize: lifecycle?.TransitionDefaultMinimumObjectSize,
      }),
    );
  }
  return { dryRun, origins, corsRules: CORSRules.length, lifecycleRules: Rules.length };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (existsSync(".env")) process.loadEnvFile();
  applyUploadRelayBucket(process.argv.slice(2))
    .then(console.log)
    .catch((error: unknown) => {
      const name = error instanceof Error ? error.name : "UnknownError";
      console.error(
        "Relay setup failed. Check the relay configuration, permissions and HTTP(S) origins.",
        name,
      );
      process.exitCode = 1;
    });
}
