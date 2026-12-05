import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";
import { transformSync } from "esbuild";

const source = readFileSync(new URL("../../hooks/use-assets.ts", import.meta.url), "utf8");
const hookSource = source
  .slice(
    source.indexOf("export function useCopyAssetToCanvas"),
    source.indexOf("export function useDeleteFolder"),
  )
  .replace("export ", "");

test("copy hook keeps the existing default client and opts library requests into quiet without mutation retries", async () => {
  const calls: string[] = [];
  const quota = Object.assign(new Error("quota"), { status: 402, code: "INSUFFICIENT_STORAGE" });
  const client = (name: string) => ({
    api: {
      assets: {
        "copy-to-canvas": {
          $post: async () => {
            calls.push(name);
            throw quota;
          },
        },
      },
    },
  });
  const runCopyHook = runInNewContext(
    `${transformSync(hookSource, { loader: "ts" }).code}; useCopyAssetToCanvas`,
    {
      api: client("default"),
      quietApi: client("quiet"),
      useQueryClient: () => ({ invalidateQueries: () => {} }),
      useMutation: (options: unknown) => options,
      USAGE_KEY: "asset-usage",
    },
  ) as (options?: { quiet?: boolean }) => {
    retry: boolean;
    mutationFn: (params: { assetId: string; projectId: string }) => Promise<unknown>;
  };
  for (const options of [undefined, { quiet: true }]) {
    const hook = runCopyHook(options);
    assert.equal(hook.retry, false);
    await assert.rejects(
      hook.mutationFn({ assetId: "asset", projectId: "project" }),
      (error) => error === quota,
    );
  }
  assert.deepEqual(calls, ["default", "quiet"]);
});
