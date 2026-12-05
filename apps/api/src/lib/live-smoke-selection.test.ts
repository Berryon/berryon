import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { selectLiveSmokeFixtures } from "./live-smoke-selection";

const imageCheap = { kind: "image", params: { model: "gpt-image-1.5" } };
const requested = { kind: "image", params: { model: "requested-image-model" } };
const videoCheap = { kind: "video", params: { model: "seedance-2.0-fast" } };
const fixtures = { imageCheap, videoCheap, allImages: [imageCheap, requested] };

describe("paid live smoke selection", () => {
  it.each(["cheap", "video-cheap"] as const)(
    "rejects ignored image filters for %s before any paid work",
    (suite) => {
      expect(() => selectLiveSmokeFixtures(suite, "requested-image-model", fixtures)).toThrow(
        "--suite=all-images",
      );
    },
  );
  it("selects only the requested model and rejects an unavailable model", () => {
    expect(selectLiveSmokeFixtures("all-images", "requested-image-model", fixtures)).toEqual([
      requested,
    ]);
    expect(() => selectLiveSmokeFixtures("all-images", "unknown", fixtures)).toThrow(
      "No image live smoke fixture",
    );
    expect(() => selectLiveSmokeFixtures("image-cheap", "requested-image-model", fixtures)).toThrow(
      "No image live smoke fixture",
    );
    expect(selectLiveSmokeFixtures("image-cheap", "gpt-image-1.5", fixtures)).toEqual([imageCheap]);
  });
  it("preserves explicitly unfiltered suites", () => {
    expect(selectLiveSmokeFixtures("cheap", undefined, fixtures)).toEqual([imageCheap, videoCheap]);
    expect(selectLiveSmokeFixtures("video-cheap", undefined, fixtures)).toEqual([videoCheap]);
  });
});

const cliScriptUrl = new URL("../../scripts/smoke-apimart-live.ts", import.meta.url);

it.skipIf(!existsSync(cliScriptUrl))(
  "the CLI rejects a model-only invocation before credentials or providers",
  () => {
    const result = spawnSync(
      process.execPath,
      ["--import", "tsx", "scripts/smoke-apimart-live.ts", "--image-model=qwen-image-3"],
      {
        cwd: new URL("../..", import.meta.url),
        env: { ...process.env, APIMART_API_KEY: "" },
        encoding: "utf8",
      },
    );
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("--image-model requires --suite=all-images");
    expect(result.stdout).not.toContain("Running APIMart live smoke");
  },
);
