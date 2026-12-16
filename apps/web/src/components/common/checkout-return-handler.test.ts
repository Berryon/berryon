import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";
import { transformSync } from "esbuild";
import { readCheckoutConfirmation } from "../../lib/checkout-confirmation";
import {
  cleanCheckoutReturnSearch,
  getCheckoutReturnSessionId,
  getCheckoutReturnState,
} from "../../lib/checkout-return";

const code = transformSync(
  readFileSync(new URL("./checkout-return-handler.tsx", import.meta.url), "utf8"),
  { loader: "tsx", format: "cjs", target: "es2022" },
).code;

async function runReturn(
  response: Response,
  signedIn = true,
  options: { leave?: boolean; retryResponse?: Response } = {},
) {
  let retry: (() => void) | undefined;
  let pendingToast = false;
  let requests = 0;
  const events: string[] = [];
  const effects: Array<() => (() => void) | undefined> = [];
  const module = { exports: {} as { CheckoutReturnHandler: () => void } };
  runInNewContext(code, {
    module,
    console,
    window: { matchMedia: () => ({ matches: true }), setTimeout },
    require: (name: string) => {
      if (name === "react")
        return {
          useRef: () => ({ current: null }),
          useEffect: (effect: () => (() => void) | undefined) => effects.push(effect),
        };
      if (name === "react-router")
        return {
          useLocation: () => ({
            pathname: "/app",
            search: "?recharge=success&session_id=cs_1",
            hash: "",
          }),
          useNavigate: () => () => events.push("navigate"),
        };
      if (name === "react-i18next") return { useTranslation: () => ({ t: (key: string) => key }) };
      if (name === "@tanstack/react-query")
        return {
          useQueryClient: () => ({
            invalidateQueries: async ({ queryKey }: { queryKey: string[] }) => {
              events.push(queryKey.join("/"));
            },
            refetchQueries: async ({ queryKey, type }: { queryKey: string[]; type: string }) => {
              events.push([type, ...queryKey].join("/"));
            },
          }),
        };
      if (name === "@/lib/api")
        return {
          api: {
            api: {
              checkout: {
                confirm: {
                  $post: async () => {
                    events.push("confirm");
                    return requests++ === 0 ? response : (options.retryResponse ?? response);
                  },
                },
              },
            },
          },
        };
      if (name === "@/lib/auth-client")
        return {
          useSession: () => ({
            data: signedIn ? { user: { id: "viewer" } } : null,
            isPending: false,
          }),
        };
      if (name === "@/lib/checkout-return")
        return { cleanCheckoutReturnSearch, getCheckoutReturnSessionId, getCheckoutReturnState };
      if (name === "@/lib/checkout-confirmation")
        return { readCheckoutConfirmation, trackConfirmedPurchase: () => events.push("purchase") };
      if (name === "@/lib/checkout-success-feedback")
        return { showCheckoutSuccessToast: () => events.push("success") };
      if (name === "sonner")
        return {
          toast: {
            error: (_message: string, toastOptions: { action: { onClick: () => void } }) => {
              retry = toastOptions.action.onClick;
              pendingToast = true;
              events.push("retry");
            },
            dismiss: () => {
              if (pendingToast) events.push("dismiss");
              pendingToast = false;
            },
          },
        };
      return {};
    },
  });
  module.exports.CheckoutReturnHandler();
  for (const effect of effects) {
    const cleanup = effect();
    if (options.leave) cleanup?.();
  }
  await new Promise(setImmediate);
  if (options.retryResponse) {
    assert.ok(retry);
    retry();
    await new Promise(setImmediate);
  }
  return events;
}

test("unconfirmed checkout preserves return parameters and offers retry without success or purchase", async () => {
  assert.deepEqual(await runReturn(Response.json({ success: false }, { status: 409 })), [
    "confirm",
    "retry",
  ]);
});

test("checkout success and purchase only follow a confirmed server payment", async () => {
  assert.deepEqual(
    await runReturn(
      Response.json({ success: true, data: { confirmed: true, transactionId: "order" } }),
    ),
    [
      "confirm",
      "purchase",
      "success",
      "user/me/viewer",
      "orders/viewer",
      "active/user/me/viewer",
      "navigate",
    ],
  );
});

test("signed-out checkout return is preserved until authentication", async () => {
  assert.deepEqual(await runReturn(Response.json({ success: false }), false), []);
});

test("successful retry dismisses the persistent pending toast", async () => {
  assert.deepEqual(
    await runReturn(Response.json({ success: false }, { status: 409 }), true, {
      retryResponse: Response.json({
        success: true,
        data: { confirmed: true, transactionId: "order" },
      }),
    }),
    [
      "confirm",
      "retry",
      "confirm",
      "purchase",
      "dismiss",
      "success",
      "user/me/viewer",
      "orders/viewer",
      "active/user/me/viewer",
      "navigate",
    ],
  );
});

test("leaving during confirmation never navigates back or shows stale payment feedback", async () => {
  assert.deepEqual(
    await runReturn(
      Response.json({ success: true, data: { confirmed: true, transactionId: "order" } }),
      true,
      { leave: true },
    ),
    ["confirm"],
  );
});
