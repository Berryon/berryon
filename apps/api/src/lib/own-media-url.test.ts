import { afterEach, describe, expect, it, vi } from "vitest";
import { ownMediaKeyFromUrl } from "./own-media-url";

afterEach(() => vi.unstubAllEnvs());

describe("ownMediaKeyFromUrl", () => {
  it("reads keys from HTTPS media hosts and rejects foreign or plain HTTP URLs", () => {
    expect(ownMediaKeyFromUrl("https://img.berryon.ai/users/u/a.png")).toBe("users/u/a.png");
    for (const url of [
      "http://img.berryon.ai/users/u/a.png",
      "https://evil.example/users/u/a.png",
      "http://localhost:8080/media/users/u/a.png",
      "data:image/png;base64,AAAA",
    ])
      expect(ownMediaKeyFromUrl(url)).toBeNull();
  });

  it("accepts HTTP only for the self-hosted installation's own storage origin", () => {
    vi.stubEnv("SELF_HOST_MODE", "true");
    vi.stubEnv("S3_ENDPOINT", "http://s3:9000");
    vi.stubEnv("S3_PUBLIC_URL", "http://localhost:8080/media");
    vi.stubEnv("S3_BUCKET_NAME", "berryon-media");
    vi.stubEnv("S3_FORCE_PATH_STYLE", "true");
    expect(ownMediaKeyFromUrl("http://localhost:8080/media/berryon-media/users/u/a.png")).toBe(
      "users/u/a.png",
    );
    expect(
      ownMediaKeyFromUrl("http://localhost:9999/media/berryon-media/users/u/a.png"),
    ).toBeNull();
    expect(
      ownMediaKeyFromUrl("https://localhost:9999/media/berryon-media/users/u/a.png"),
    ).toBeNull();
    expect(ownMediaKeyFromUrl("https://cdn.berryon.ai:9999/users/u/a.png")).toBeNull();
    expect(ownMediaKeyFromUrl("http://169.254.169.254/latest/meta-data")).toBeNull();
  });
});
