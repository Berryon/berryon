import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";
import { transformSync } from "esbuild";
import type { FirstCreationAnalyticsContext } from "@/site/lib/marketing-analytics";
import { useRechargeStore } from "../stores/use-recharge-store";
import { hasAcknowledgedFirstPurchase, shouldPromptFirstPurchase } from "./first-purchase-policy";

const code = transformSync(readFileSync(new URL("./first-purchase.ts", import.meta.url), "utf8"), {
  loader: "ts",
  format: "cjs",
}).code;

function harness(
  profile: {
    id: string;
    hasPurchased?: boolean;
    billingEnabled?: boolean;
    balanceMicroUsd?: number;
  },
  billingEnabled = true,
) {
  let reads = 0;
  let opened = 0;
  let openedContext: FirstCreationAnalyticsContext | undefined;
  let acknowledged = false;
  let failure: Error | null = null;
  let currentUserId = profile.id;
  let waitForProfile: Promise<void> | null = null;
  const paywalls: Array<{ reason: string; extra?: Record<string, unknown> }> = [];
  const module = { exports: {} };
  runInNewContext(code, {
    module,
    require(name: string) {
      if (name === "./billing-display") return { isBillingEnabled: () => billingEnabled };
      if (name === "@/env") return { env: { VITE_DESKTOP_MODE: false } };
      if (name === "./api") {
        return {
          ApiError: Error,
          api: {
            api: {
              user: {
                me: {
                  $get: async () => {
                    reads++;
                    if (waitForProfile) await waitForProfile;
                    if (failure) throw failure;
                    return profile;
                  },
                },
              },
            },
          },
          unwrap: (response: Promise<unknown>) => response,
        };
      }
      if (name === "./first-purchase-policy") {
        return {
          shouldPromptFirstPurchase,
          hasAcknowledgedFirstPurchase: () => acknowledged,
          acknowledgeFirstPurchase: () => {
            acknowledged = true;
          },
        };
      }
      if (name === "./auth-client") return { getCurrentUserId: () => currentUserId };
      if (name === "./product-analytics") {
        return {
          trackPaywallShown: (reason: string, extra?: Record<string, unknown>) => {
            paywalls.push({ reason, extra });
          },
        };
      }
      return {
        useRechargeStore: { getState: () => ({ isOpen: opened > 0 }) },
        openRechargeDialog: (
          reason: string,
          userId: string,
          context?: FirstCreationAnalyticsContext,
        ) => {
          assert.equal(reason, "first_creation");
          assert.equal(userId, profile.id);
          opened++;
          openedContext = context;
        },
      };
    },
  });
  return {
    prompt: (
      module.exports as {
        promptFirstPurchase: (
          id: string,
          context?: FirstCreationAnalyticsContext,
        ) => Promise<boolean>;
      }
    ).promptFirstPurchase,
    dismiss() {
      acknowledged = true;
      opened = 0;
    },
    fail(error: Error) {
      failure = error;
    },
    switchUser(id: string) {
      currentUserId = id;
    },
    waitForProfile(pending: Promise<void>) {
      waitForProfile = pending;
    },
    get reads() {
      return reads;
    },
    get opened() {
      return opened;
    },
    get openedContext() {
      return openedContext;
    },
    get paywalls() {
      return paywalls;
    },
  };
}

test("first use prompts once, stops the current submission, and permits an explicit retry after dismissal", async () => {
  const h = harness({
    id: "new-user",
    hasPurchased: false,
    billingEnabled: true,
    balanceMicroUsd: 0,
  });
  assert.equal(await h.prompt("new-user"), true);
  assert.equal(h.opened, 1);
  assert.equal(h.paywalls.length, 1);
  assert.equal(h.paywalls[0].reason, "first_creation");
  assert.equal(h.paywalls[0].extra?.tool_slug, null);
  assert.equal(await h.prompt("new-user"), true);
  assert.equal(h.reads, 1, "an open payment dialog blocks another attempt");
  h.dismiss();
  assert.equal(await h.prompt("new-user"), false);
  assert.equal(h.reads, 1, "dismissed attempts do not refetch the profile");
});

test("only a newly opened first-use dialog receives the optional Runner context", async () => {
  const h = harness({
    id: "measured-owner",
    hasPurchased: false,
    billingEnabled: true,
    balanceMicroUsd: 0,
  });
  const context = { toolSlug: "ai-watermark-remover", source: "tool_runner" } as const;
  assert.equal(await h.prompt("measured-owner", context), true);
  assert.equal(h.openedContext, context);
  assert.equal(
    await h.prompt("measured-owner", { ...context, toolSlug: "ai-logo-generator" }),
    true,
  );
  assert.equal(h.openedContext, context, "an existing dialog retains its original context");
  h.dismiss();
  assert.equal(await h.prompt("measured-owner", context), false);
  assert.equal(h.opened, 0);
});

test("purchased users, self-host, and unknown payment state bypass the promotion", async () => {
  for (const profile of [
    { hasPurchased: true, billingEnabled: true },
    { hasPurchased: false, billingEnabled: false, balanceMicroUsd: 0 },
    { hasPurchased: false, billingEnabled: true },
    { billingEnabled: true },
    {},
  ]) {
    const h = harness({ id: "existing-user", ...profile });
    assert.equal(await h.prompt("existing-user"), false);
    assert.equal(h.opened, 0);
    const knownPaid = profile.hasPurchased === true;
    await h.prompt("existing-user");
    assert.equal(h.reads, knownPaid ? 1 : 2, "unknown states must be checked again");
  }
});

test("a new user with a signup bonus creates first and sees the dialog only once the balance is gone", async () => {
  const profile = {
    id: "bonus-user",
    hasPurchased: false,
    billingEnabled: true,
    balanceMicroUsd: 300_000,
  };
  const h = harness(profile);
  assert.equal(await h.prompt("bonus-user"), false);
  assert.equal(h.opened, 0);
  assert.equal(h.paywalls.length, 0);
  profile.balanceMicroUsd = 0;
  assert.equal(await h.prompt("bonus-user"), true);
  assert.equal(h.opened, 1);
});

test("concurrent first-use attempts both stop and open only one dialog", async () => {
  const h = harness({
    id: "parallel-user",
    hasPurchased: false,
    billingEnabled: true,
    balanceMicroUsd: 0,
  });
  const outcomes = await Promise.all([h.prompt("parallel-user"), h.prompt("parallel-user")]);
  assert.deepEqual(outcomes, [true, true]);
  assert.equal(h.opened, 1);
});

test("profile errors and an account switch propagate without opening a purchase dialog", async () => {
  const h = harness({
    id: "different-user",
    hasPurchased: false,
    billingEnabled: true,
    balanceMicroUsd: 0,
  });
  await assert.rejects(h.prompt("original-user"));
  const offline = new Error("offline");
  h.fail(offline);
  await assert.rejects(h.prompt("different-user"), (error) => error === offline);
  assert.equal(h.opened, 0);
});

test("a paid user's delayed profile cannot permit uploading after another user signs in", async () => {
  const h = harness({ id: "payer-a", hasPurchased: true, billingEnabled: true });
  let releaseProfile!: () => void;
  h.waitForProfile(
    new Promise<void>((resolve) => {
      releaseProfile = resolve;
    }),
  );
  const permission = h.prompt("payer-a");
  h.switchUser("new-user-b");
  releaseProfile();
  await assert.rejects(permission);
  assert.equal(h.opened, 0);
});

test("closing the dialog acknowledges only its owner even when local storage is unavailable", () => {
  const store = useRechargeStore.getState();
  store.open("first_creation", "dismissed-owner");
  assert.equal(hasAcknowledgedFirstPurchase("dismissed-owner"), false);
  store.close();
  assert.equal(hasAcknowledgedFirstPurchase("dismissed-owner"), true);
  assert.equal(hasAcknowledgedFirstPurchase("another-owner"), false);
});

test("acknowledgement survives a new page session without spilling to another account", () => {
  const values = new Map<string, string>();
  const policyCode = transformSync(
    readFileSync(new URL("./first-purchase-policy.ts", import.meta.url), "utf8"),
    { loader: "ts", format: "cjs" },
  ).code;
  function loadPolicy() {
    const module = {
      exports: {} as {
        acknowledgeFirstPurchase: (id: string) => void;
        hasAcknowledgedFirstPurchase: (id: string) => boolean;
      },
    };
    runInNewContext(policyCode, {
      module,
      window: {
        localStorage: {
          getItem: (key: string) => values.get(key) ?? null,
          setItem: (key: string, value: string) => values.set(key, value),
        },
      },
    });
    return module.exports;
  }
  loadPolicy().acknowledgeFirstPurchase("returning-user");
  const reloaded = loadPolicy();
  assert.equal(reloaded.hasAcknowledgedFirstPurchase("returning-user"), true);
  assert.equal(reloaded.hasAcknowledgedFirstPurchase("other-user"), false);
});

test("self-host generation never loads a purchase profile or opens a paywall", async () => {
  const h = harness({ id: "local", hasPurchased: false, balanceMicroUsd: 0 }, false);
  assert.equal(await h.prompt("local"), false);
  assert.equal(h.reads, 0);
  assert.equal(h.opened, 0);
});
