import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";
import { transformSync } from "esbuild";

const code = transformSync(
  readFileSync(new URL("./sentry-user-sync.tsx", import.meta.url), "utf8"),
  {
    loader: "tsx",
    format: "cjs",
    target: "es2022",
  },
).code;

test("identity follows confirmed session changes and ignores pending or failed session reads", () => {
  let session: {
    data: { user: { id: string; email: string } } | null;
    isPending: boolean;
    error?: Error;
  } = {
    data: null,
    isPending: true,
  };
  const users: unknown[] = [];
  const module = { exports: {} as { SentryUserSync: () => null } };
  runInNewContext(code, {
    module,
    require(name: string) {
      if (name === "react") return { useEffect: (effect: () => void) => effect() };
      if (name === "@/lib/auth-client") return { useSession: () => session };
      if (name === "@/lib/sentry") return { setSentryUser: (id: unknown) => users.push(id) };
      throw new Error(`Unexpected import: ${name}`);
    },
  });
  const render = module.exports.SentryUserSync;
  render();
  assert.deepEqual(users, []);
  session = {
    data: { user: { id: "user-a", email: "private@example.invalid" } },
    isPending: false,
  };
  render();
  session = { data: null, isPending: true };
  render();
  assert.deepEqual(users, ["user-a"]);
  session.isPending = false;
  session.error = new Error("session unavailable");
  render();
  assert.deepEqual(users, ["user-a"]);
  session.error = undefined;
  render();
  session.data = { user: { id: "user-b", email: "other@example.invalid" } };
  render();
  assert.deepEqual(users, ["user-a", null, "user-b"]);
});
