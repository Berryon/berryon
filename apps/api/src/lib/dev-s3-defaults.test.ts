import { describe, expect, it } from "vitest";
import { applyDevS3Defaults } from "./dev-s3-defaults";

describe("dev S3 defaults", () => {
  it("derives the web origin from the Portless API URL for main and linked worktrees", () => {
    for (const [portlessUrl, expectedOrigin] of [
      ["https://api.berryon.localhost", "https://berryon.localhost"],
      ["https://dev-full-stack.api.berryon.localhost", "https://dev-full-stack.berryon.localhost"],
    ] as const) {
      const env: NodeJS.ProcessEnv = {
        NODE_ENV: "development",
        S3_ENDPOINT: "http://127.0.0.1:9000",
        PORTLESS_URL: portlessUrl,
      };

      expect(applyDevS3Defaults(env)).toBe(true);
      expect(env.S3_PRESIGN_ENDPOINT).toBe(expectedOrigin);
      expect(env.S3_PUBLIC_URL).toBe(`${expectedOrigin}/media`);
    }
  });

  it("preserves explicit endpoints and skips non-development, self-host and unconfigured S3", () => {
    const explicit: NodeJS.ProcessEnv = {
      NODE_ENV: "development",
      S3_ENDPOINT: "http://127.0.0.1:9000",
      PORTLESS_URL: "https://api.berryon.localhost",
      S3_PRESIGN_ENDPOINT: "https://custom.example",
      S3_PUBLIC_URL: "https://custom.example/media",
    };
    expect(applyDevS3Defaults(explicit)).toBe(false);
    expect(explicit.S3_PRESIGN_ENDPOINT).toBe("https://custom.example");
    expect(explicit.S3_PUBLIC_URL).toBe("https://custom.example/media");

    const production: NodeJS.ProcessEnv = {
      NODE_ENV: "production",
      S3_ENDPOINT: "http://127.0.0.1:9000",
      S3_PRESIGN_ENDPOINT: "https://api.berryon.ai",
      S3_PUBLIC_URL: "https://api.berryon.ai/media",
    };
    expect(applyDevS3Defaults(production)).toBe(false);

    const selfHost: NodeJS.ProcessEnv = {
      NODE_ENV: "development",
      SELF_HOST_MODE: "true",
      S3_ENDPOINT: "http://s3:9000",
    };
    expect(applyDevS3Defaults(selfHost)).toBe(false);
    expect(selfHost.S3_PUBLIC_URL).toBeUndefined();

    const unconfigured: NodeJS.ProcessEnv = { NODE_ENV: "development" };
    expect(applyDevS3Defaults(unconfigured)).toBe(false);
  });
});
