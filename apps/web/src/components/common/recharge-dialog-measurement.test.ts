import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";
import { transformSync } from "esbuild";
import {
  trackCheckoutEvent,
  trackFirstCreationEvent,
} from "../../../marketing/lib/marketing-analytics";
import { hasAcknowledgedFirstPurchase } from "../../lib/first-purchase-policy";
import { useRechargeStore } from "../../stores/use-recharge-store";

type Element = { type: unknown; props: Record<string, any> };
const code = transformSync(
  readFileSync(new URL("./recharge-dialog.tsx", import.meta.url), "utf8"),
  { loader: "tsx", format: "cjs", jsx: "automatic", target: "es2022" },
).code;

function harness() {
  let userId: string | undefined = "dialog-owner";
  const events: unknown[][] = [];
  const business: string[] = [];
  let analyticsThrows = false;
  const previousWindow = globalThis.window;
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: {
      gtag: (...args: unknown[]) => {
        if (analyticsThrows) throw new Error("blocked analytics");
        events.push(args);
      },
      location: { pathname: "/photo-to-crayon", assign: () => business.push("redirect") },
    },
  });
  const storeHook = Object.assign(() => useRechargeStore.getState(), {
    getState: useRechargeStore.getState,
  });
  const module = { exports: {} as { RechargeDialog: () => Element } };
  runInNewContext(code, {
    module,
    window: globalThis.window,
    require(name: string) {
      switch (name) {
        case "react/jsx-runtime":
          return {
            jsx: (type: unknown, props: object) => ({ type, props }),
            jsxs: (type: unknown, props: object) => ({ type, props }),
          };
        case "react":
          return { useState: (value: unknown) => [value, () => {}], useEffect() {} };
        case "react-i18next":
          return {
            useTranslation: () => ({ t: (key: string) => key, i18n: { resolvedLanguage: "en" } }),
          };
        case "react-router":
          return {
            useLocation: () => ({ pathname: "/photo-to-crayon" }),
            useNavigate: () => () => business.push("login"),
          };
        case "@repo/shared":
          return { CREDIT_PACKAGES: [{ id: "starter" }] };
        case "@tanstack/react-query":
          return { useQuery: () => ({}) };
        case "@/stores/use-recharge-store":
          return { useRechargeStore: storeHook };
        case "@/stores/use-subscription-store":
          return { openSubscriptionDialog: () => business.push("subscription") };
        case "@/lib/auth-client":
          return {
            getCurrentUserId: () => userId,
            useSession: () => ({ data: userId ? { user: { id: userId } } : null }),
          };
        case "@/lib/api":
          return {
            api: {
              api: {
                checkout: {
                  $post: async () => {
                    business.push("checkout");
                    return {
                      json: async () => ({
                        success: true,
                        data: { checkoutUrl: "https://checkout.invalid" },
                      }),
                    };
                  },
                },
              },
            },
          };
        case "@/lib/checkout-return":
          return { getCheckoutReturnPath: () => "/photo-to-crayon" };
        case "@/lib/routes":
          return { ROUTES: { LOGIN: "/login", HOME: "/" } };
        case "@/lib/utils":
          return { cn: () => "" };
        case "@/components/ui/dialog":
          return { Dialog: "Dialog", DialogContent: "DialogContent" };
        case "./recharge-package-card":
          return { PackageCard: "PackageCard" };
        case "../../../marketing/lib/marketing-analytics":
          return { trackCheckoutEvent, trackFirstCreationEvent };
        default:
          return {};
      }
    },
  });
  const render = () => module.exports.RechargeDialog();
  return {
    events,
    business,
    render,
    open() {
      useRechargeStore.getState().open("first_creation", "dialog-owner", {
        toolSlug: "photo-to-crayon",
        source: "tool_runner",
      });
    },
    switchUser(id: string | undefined) {
      userId = id;
    },
    failAnalytics() {
      analyticsThrows = true;
    },
    finish() {
      useRechargeStore.getState().close();
      Object.defineProperty(globalThis, "window", { configurable: true, value: previousWindow });
    },
  };
}

function content(dialog: Element): Element {
  return dialog.props.children;
}
function pricing(dialog: Element): Element {
  return content(dialog).props.children;
}
function findPackage(node: any): Element | undefined {
  if (!node || typeof node !== "object") return undefined;
  if (node.type === "PackageCard") return node;
  const children = Array.isArray(node) ? node : [node.props?.children];
  for (const child of children) {
    const found = findPackage(child);
    if (found) return found;
  }
}

test("dialog request is not exposure; actual mount dedupes rerenders and Strict callbacks", () => {
  const h = harness();
  try {
    h.open();
    const unshown = h.render();
    assert.deepEqual(h.events, []);
    unshown.props.onOpenChange(false);
    assert.deepEqual(h.events, [], "closing before content mounts is not a dismissal exposure");
    assert.equal(hasAcknowledgedFirstPurchase("dialog-owner"), true);
    h.open();
    const shown = h.render();
    content(unshown).props.onOpenAutoFocus();
    assert.deepEqual(h.events, [], "an old content callback cannot expose a newer request");
    content(shown).props.onOpenAutoFocus();
    content(shown).props.onOpenAutoFocus();
    content(h.render()).props.onOpenAutoFocus();
    assert.equal(h.events.length, 1);
    assert.equal(h.events[0][1], "marketing_tool_first_creation_shown");
    shown.props.onOpenChange(false);
    shown.props.onOpenChange(false);
    assert.equal(h.events.length, 2);
    assert.equal(h.events[1][1], "marketing_tool_first_creation_dismiss");
    assert.deepEqual(h.business, [], "close never generates or buys anything");
  } finally {
    h.finish();
  }
});

test("choices are bounded and deduped without turning subscription navigation into dismiss", () => {
  const h = harness();
  try {
    h.open();
    const dialog = h.render();
    content(dialog).props.onOpenAutoFocus();
    pricing(dialog).props.onPackageChoice();
    pricing(dialog).props.onPackageChoice();
    pricing(dialog).props.onOpenSubscription();
    dialog.props.onOpenChange(false);
    assert.deepEqual(
      h.events.map((event) => event[1]),
      [
        "marketing_tool_first_creation_shown",
        "marketing_tool_first_creation_choice",
        "marketing_tool_first_creation_choice",
      ],
    );
    assert.deepEqual(
      h.events.slice(1).map((event) => (event[2] as { choice: string }).choice),
      ["credits", "subscription"],
    );
    assert.deepEqual(h.business, ["subscription"]);
    assert.equal(hasAcknowledgedFirstPurchase("dialog-owner"), true);
    assert.equal(useRechargeStore.getState().firstCreationAnalytics, undefined);
  } finally {
    h.finish();
  }
});

test("account changes cannot transfer measurement; close still acknowledges the original owner", () => {
  const h = harness();
  try {
    h.open();
    const dialog = h.render();
    h.switchUser("different-owner");
    content(dialog).props.onOpenAutoFocus();
    pricing(dialog).props.onPackageChoice();
    dialog.props.onOpenChange(false);
    assert.deepEqual(h.events, []);
    assert.equal(hasAcknowledgedFirstPurchase("dialog-owner"), true);
    assert.equal(hasAcknowledgedFirstPurchase("different-owner"), false);
    h.open();
    h.switchUser("dialog-owner");
    const alreadyShown = h.render();
    content(alreadyShown).props.onOpenAutoFocus();
    h.switchUser("different-owner");
    pricing(alreadyShown).props.onPackageChoice();
    alreadyShown.props.onOpenChange(false);
    assert.equal(
      h.events.length,
      1,
      "a shown dialog still cannot transfer actions to a new account",
    );
    assert.equal(h.events[0][1], "marketing_tool_first_creation_shown");
    useRechargeStore.getState().open("insufficient_credits");
    content(h.render()).props.onOpenAutoFocus();
    assert.equal(h.events.length, 1, "other payment entry points are outside this cohort");
  } finally {
    h.finish();
  }
});

test("throwing analytics preserves acknowledgment, credit checkout and redirect", async () => {
  const h = harness();
  try {
    h.open();
    h.failAnalytics();
    const dialog = h.render();
    content(dialog).props.onOpenAutoFocus();
    const pricingElement = pricing(dialog);
    const tree = (pricingElement.type as (props: object) => Element)(pricingElement.props);
    const card = findPackage(tree);
    assert.ok(card);
    await card.props.onPurchase({ id: "starter" });
    assert.deepEqual(h.business, ["checkout", "redirect"]);
    assert.equal(
      useRechargeStore.getState().isOpen,
      true,
      "credit selection does not add a close action",
    );
    dialog.props.onOpenChange(false);
    assert.equal(hasAcknowledgedFirstPurchase("dialog-owner"), true);
    assert.equal(useRechargeStore.getState().isOpen, false);
  } finally {
    h.finish();
  }
});
