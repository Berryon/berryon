import { afterEach, expect, it, vi } from "vitest";
import { subjectRefSchema } from "./subject";

afterEach(() => vi.unstubAllEnvs());

it("accepts configured self-host media references without permitting inline or credentialed URLs", () => {
  const ref = { mediaId: "asset", mediaType: "image" };
  vi.stubEnv("SELF_HOST_MODE", "true");
  for (const url of [
    "http://localhost:8080/media/assets/a.png",
    "https://assets.example.org/a.png",
  ]) {
    expect(subjectRefSchema.parse({ ...ref, url }).url).toBe(url);
  }
  for (const url of [
    "data:image/png;base64,AA==",
    "https://user:secret@assets.example.org/a.png",
  ]) {
    expect(subjectRefSchema.safeParse({ ...ref, url }).success).toBe(false);
  }
});
