import { describe, expect, it, vi } from "vitest";
import { buildSelfHostPublicReadPolicy, ensureSelfHostS3Bucket } from "./s3-init";

describe("s3-init", () => {
  it("builds a least-privilege s3:GetObject policy without ListBucket or agent-logs", () => {
    const policy = JSON.parse(buildSelfHostPublicReadPolicy("berryon-media")) as {
      Statement: Array<{ Action: string[]; Resource: string[] }>;
    };
    expect(policy.Statement).toHaveLength(1);
    expect(policy.Statement[0]?.Action).toEqual(["s3:GetObject"]);
    expect(policy.Statement[0]?.Resource).toContain("arn:aws:s3:::berryon-media/assets/*");
    expect(policy.Statement[0]?.Resource).not.toContain("arn:aws:s3:::berryon-media/agent-logs/*");
    expect(policy.Statement[0]?.Resource).not.toContain("arn:aws:s3:::berryon-media/*");
  });

  it("is a no-op outside SELF_HOST_MODE", async () => {
    const send = vi.fn();
    const ran = await ensureSelfHostS3Bucket({
      client: { send },
      sourceEnv: { SELF_HOST_MODE: "false", S3_ENDPOINT: "http://s3:9000" },
    });
    expect(ran).toBe(false);
    expect(send).not.toHaveBeenCalled();
  });

  it("never changes policies on custom development storage", async () => {
    const send = vi.fn();
    await ensureSelfHostS3Bucket({
      client: { send },
      sourceEnv: {
        NODE_ENV: "development",
        S3_ENDPOINT: "https://s3.example",
        S3_ACCESS_KEY_ID: "custom",
        S3_SECRET_ACCESS_KEY: "custom",
      },
    });
    expect(send).not.toHaveBeenCalled();
  });

  it("creates missing buckets and applies policy for local RustFS", async () => {
    const commands: string[] = [];
    const send = vi.fn().mockImplementation(async (command: { constructor: { name: string } }) => {
      commands.push(command.constructor.name);
      if (command.constructor.name === "HeadBucketCommand") {
        const err = new Error("NotFound");
        err.name = "NotFound";
        throw err;
      }
      return {};
    });

    const ran = await ensureSelfHostS3Bucket({
      client: { send },
      sourceEnv: {
        NODE_ENV: "development",
        S3_ENDPOINT: "http://127.0.0.1:9005",
        S3_BUCKET_NAME: "berryon-media",
        S3_ACCESS_KEY_ID: "berryon-s3-admin",
        S3_SECRET_ACCESS_KEY: "berryon-local-dev-s3-secret",
        S3_FORCE_PATH_STYLE: "true",
      },
    });

    expect(ran).toBe(true);
    expect(commands).toEqual([
      "HeadBucketCommand",
      "CreateBucketCommand",
      "PutBucketPolicyCommand",
    ]);
  });

  it("creates missing buckets and applies policy in SELF_HOST_MODE", async () => {
    const commands: string[] = [];
    const send = vi.fn().mockImplementation(async (command: { constructor: { name: string } }) => {
      commands.push(command.constructor.name);
      if (command.constructor.name === "HeadBucketCommand") {
        const err = new Error("NotFound");
        err.name = "NotFound";
        throw err;
      }
      return {};
    });

    const ran = await ensureSelfHostS3Bucket({
      client: { send },
      sourceEnv: {
        SELF_HOST_MODE: "true",
        S3_ENDPOINT: "http://s3:9000",
        S3_BUCKET_NAME: "berryon-media",
        S3_ACCESS_KEY_ID: "key",
        S3_SECRET_ACCESS_KEY: "secret",
        S3_FORCE_PATH_STYLE: "true",
      },
    });

    expect(ran).toBe(true);
    expect(commands).toEqual([
      "HeadBucketCommand",
      "CreateBucketCommand",
      "PutBucketPolicyCommand",
    ]);
  });
});
