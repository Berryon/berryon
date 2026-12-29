import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect, onTestFinished, test, vi } from "vitest";

test("tests ignore provider keys from a local .env file", async () => {
  const dir = mkdtempSync(path.join(tmpdir(), "env-isolation-"));
  onTestFinished(() => rmSync(dir, { recursive: true, force: true }));
  writeFileSync(path.join(dir, ".env"), "ENV_ISOLATION_PROBE=leaked\n");
  const cwd = vi.spyOn(process, "cwd").mockReturnValue(dir);
  onTestFinished(() => cwd.mockRestore());
  await import("dotenv/config");
  expect(process.env.ENV_ISOLATION_PROBE).toBeUndefined();
});
