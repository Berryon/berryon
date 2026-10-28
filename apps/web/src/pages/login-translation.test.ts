import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";
import { transformSync } from "esbuild";
import * as React from "react";
import * as jsxRuntime from "react/jsx-runtime";
import { auth as authEn } from "../locales/en/auth";
import { common as commonEn } from "../locales/en/common";
import { auth as authZh } from "../locales/zh-CN/auth";
import { common as commonZh } from "../locales/zh-CN/common";
import type { LoginPage } from "./login";

type Element = React.ReactElement<Record<string, unknown>>;
const compiled = transformSync(readFileSync(new URL("./login.tsx", import.meta.url), "utf8"), {
  loader: "tsx",
  format: "cjs",
  jsx: "automatic",
}).code;

function elements(node: React.ReactNode): Element[] {
  return React.Children.toArray(node).flatMap((child) =>
    React.isValidElement<Record<string, unknown>>(child)
      ? [child, ...elements(child.props.children as React.ReactNode)]
      : [],
  );
}

function text(node: React.ReactNode): string {
  return React.Children.toArray(node)
    .map((child) => {
      if (typeof child === "string" || typeof child === "number") return String(child);
      return React.isValidElement<{ children?: React.ReactNode }>(child)
        ? text(child.props.children)
        : "";
    })
    .join("");
}

for (const [language, auth, common] of [
  ["en", authEn, commonEn],
  ["zh-CN", authZh, commonZh],
] as const) {
  test(`Google login ${language} protects its label through loading and retry`, async () => {
    const state: unknown[] = [];
    let cursor = 0;
    let preparations = 0;
    let finishPreparation!: (response: { ok: boolean }) => void;
    const preparation = new Promise<{ ok: boolean }>((resolve) => {
      finishPreparation = resolve;
    });
    const module = { exports: {} as { LoginPage: typeof LoginPage } };
    const dependencies: Record<string, unknown> = {
      react: {
        ...React,
        useCallback: (callback: unknown) => callback,
        useRef: (current: unknown) => ({ current }),
        useState: (initial: unknown) => {
          const index = cursor++;
          if (!(index in state)) state[index] = initial;
          return [
            state[index],
            (value: unknown) => {
              state[index] = typeof value === "function" ? value(state[index]) : value;
            },
          ];
        },
      },
      "react/jsx-runtime": jsxRuntime,
      "react-i18next": {
        useTranslation: () => ({
          t: (key: string) => {
            if (key === "auth:continueWithGoogle") return auth.continueWithGoogle;
            if (key === "common:status.connecting") return common.status.connecting;
            return key;
          },
        }),
      },
      "react-router": { useLocation: () => ({}), useNavigate: () => assert.fail },
      "@phosphor-icons/react": { EnvelopeSimple: "svg" },
      "@/components/auth/otp-code": { isOtpCodeComplete: () => false, normalizeOtpCode: String },
      "@/components/auth/otp-code-input": { OtpCodeInput: "input" },
      "@/components/auth/turnstile-widget": { TurnstileWidget: "div" },
      "@/components/common/logo": { Logo: "span" },
      "@/components/ui/button": { Button: "button" },
      "@/components/ui/card": {
        Card: "div",
        CardContent: "div",
        CardHeader: "div",
        CardTitle: "h3",
        CardDescription: "p",
      },
      "@/components/ui/input": { Input: "input" },
      "@/env": { env: { VITE_TURNSTILE_SITE_KEY: "" } },
      "@/lib/api": {
        ApiError: Error,
        api: {
          api: {
            "signup-rewards": {
              prepare: {
                $post: () => {
                  preparations++;
                  return preparation;
                },
              },
            },
          },
        },
      },
      "@/lib/auth-client": { authClient: {}, useSession: () => ({ data: null, isPending: false }) },
      "./login-redirect": { getLoginRedirectTarget: () => "/app" },
    };
    runInNewContext(compiled, {
      module,
      require: (name: string) => {
        assert.ok(name in dependencies, `Unexpected login dependency: ${name}`);
        return dependencies[name];
      },
    });
    const button = (label: string) => {
      cursor = 0;
      const found = elements(module.exports.LoginPage()).find(
        (node) => node.type === "button" && text(node.props.children as React.ReactNode) === label,
      );
      assert.ok(found, `Google button keeps its localized label: ${label}`);
      return found;
    };
    const idle = button(auth.continueWithGoogle);
    assert.equal(idle.props.disabled, false);
    const pending = (idle.props.onClick as () => Promise<void>)();
    assert.equal(button(common.status.connecting).props.disabled, true);
    await Promise.resolve();
    assert.equal(preparations, 1, "the actual click handler prepares authentication");
    finishPreparation({ ok: false });
    await pending;
    const restored = button(auth.continueWithGoogle);
    assert.equal(restored.props.disabled, false);
    const retry = (restored.props.onClick as () => Promise<void>)();
    assert.equal(button(common.status.connecting).props.disabled, true);
    await retry;
    assert.equal(preparations, 2, "retry runs the actual authentication preparation again");
    assert.equal(button(auth.continueWithGoogle).props.disabled, false);
    // A fragment cannot protect a text node replaced by browser translation before deletion.
    assert.ok(
      elements(idle.props.children as React.ReactNode).some(
        (node) => typeof node.type === "string" && text(node) === auth.continueWithGoogle,
      ),
      "the removable Google label needs a React-owned host element",
    );
  });
}
