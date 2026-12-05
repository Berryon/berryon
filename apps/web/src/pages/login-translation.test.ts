import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";
import { transformSync } from "esbuild";
import * as React from "react";
import * as jsxRuntime from "react/jsx-runtime";
import * as otpCode from "../components/auth/otp-code";
import * as oauthError from "../lib/oauth-error";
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
  test(`Login ${language} keeps localized labels and scopes feedback to the rejected field`, async () => {
    const state: unknown[] = [];
    let cursor = 0;
    let otpStarts = 0;
    let unavailable = true;
    const providers: string[] = [];
    let verificationError = { code: "INVALID_OTP", message: "Server verification error" };
    let finishOAuth!: () => void;
    const oauth = new Promise<void>((resolve) => {
      finishOAuth = resolve;
    });
    const module = { exports: {} as { LoginPage: typeof LoginPage } };
    const dependencies: Record<string, unknown> = {
      react: {
        ...React,
        useCallback: (callback: unknown) => callback,
        useEffect: () => undefined,
        useRef: (current: unknown) => (state[cursor++] ??= { current }),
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
            if (key === "auth:continueWithDiscord") return auth.continueWithDiscord;
            if (key === "auth:continueWithGoogle") return auth.continueWithGoogle;
            if (key === "common:status.connecting") return common.status.connecting;
            if (key === "common:errors.unexpected") return common.errors.unexpected;
            if (key === "auth:emailOtp.verificationUnavailable")
              return auth.emailOtp.verificationUnavailable;
            if (key === "auth:email") return auth.email;
            if (key === "auth:invalidEmail") return auth.invalidEmail;
            if (key === "auth:emailOtp.codePlaceholder") return auth.emailOtp.codePlaceholder;
            if (key === "auth:emailOtp.invalidCode") return auth.emailOtp.invalidCode;
            return key;
          },
        }),
      },
      "react-router": { useLocation: () => ({}), useNavigate: () => assert.fail },
      "@/components/auth/login-layout": { LoginLayout: "main" },
      "@/components/auth/login-providers": { LoginProviders: "div" },
      "@/components/auth/otp-code": otpCode,
      "@/components/auth/otp-code-input": { OtpCodeInput: "input" },
      "@/components/auth/turnstile-widget": { TurnstileWidget: "div" },
      "@/components/ui/button": { Button: "button" },
      "@/components/ui/input": { Input: "input" },
      "@/env": { env: { VITE_TURNSTILE_SITE_KEY: "" } },
      "react-dom": { preload() {} },
      "@/components/auth/email-otp-send": {
        sendLoginOtp: async () => {
          otpStarts++;
          return { error: unavailable ? { code: "TURNSTILE_UNAVAILABLE" } : null };
        },
        trackLoginTiming() {},
      },
      "@/lib/oauth-error": oauthError,
      "@/lib/auth-client": {
        authClient: {
          emailOtp: { sendVerificationOtp: async () => ({}) },
          signIn: {
            social: async ({ provider }: { provider: string }) => {
              providers.push(provider);
              await oauth;
              return { error: { message: "offline" } };
            },
            emailOtp: async () => ({ error: verificationError }),
          },
        },
        useSession: () => ({ data: null, isPending: false }),
      },
      "./login-redirect": { getLoginRedirectTarget: () => "/app" },
    };
    runInNewContext(compiled, {
      module,
      performance,
      window: { location: { origin: "https://berryon.ai" } },
      require: (name: string) => {
        assert.ok(name in dependencies, `Unexpected login dependency: ${name}`);
        return dependencies[name];
      },
    });
    const render = () => {
      cursor = 0;
      return elements(module.exports.LoginPage());
    };
    const button = (label: string) => {
      const found = render().find(
        (node) => node.type === "button" && text(node.props.children as React.ReactNode) === label,
      );
      assert.ok(found, `Google button keeps its localized label: ${label}`);
      return found;
    };
    const find = (predicate: (node: Element) => boolean) => {
      const found = render().find(predicate);
      assert.ok(found);
      return found.props;
    };
    const alert = () => find((node) => node.props.role === "alert");
    const email = () => find((node) => node.props.name === "email");
    const code = () => find((node) => node.props.id === "login-otp");
    const label = (field: Record<string, unknown>) =>
      find((node) => node.type === "label" && node.props.htmlFor === field.id).children;
    const submit = () =>
      (find((node) => node.type === "form").onSubmit as React.FormEventHandler<HTMLFormElement>)({
        preventDefault() {},
      } as React.FormEvent<HTMLFormElement>);
    assert.equal(email().autoComplete, "username");
    assert.equal(label(email()), auth.email);
    assert.equal(alert().children, undefined);
    const idle = button(auth.continueWithGoogle);
    assert.equal(idle.props.disabled, false);
    const pending = (idle.props.onClick as () => Promise<void>)();
    await (idle.props.onClick as () => Promise<void>)();
    assert.equal(button(common.status.connecting).props.disabled, true);
    await Promise.resolve();
    assert.deepEqual(providers, ["google"]);
    finishOAuth();
    await pending;
    const restored = button(auth.continueWithGoogle);
    assert.equal(restored.props.disabled, false);
    const retry = (restored.props.onClick as () => Promise<void>)();
    assert.equal(button(common.status.connecting).props.disabled, true);
    await retry;
    assert.deepEqual(providers, ["google", "google"]);
    const discord = find((node) => node.props.discordLabel === auth.continueWithDiscord);
    const startDiscord = discord.onDiscord as () => Promise<void>;
    await Promise.all([startDiscord(), startDiscord()]);
    assert.deepEqual(providers, ["google", "google", "discord"]);
    assert.equal(button(auth.continueWithGoogle).props.disabled, false);
    assert.equal(alert().children, common.errors.unexpected);
    assert.equal(email()["aria-invalid"], false);
    // A fragment cannot protect a text node replaced by browser translation before deletion.
    assert.ok(
      elements(idle.props.children as React.ReactNode).some(
        (node) => typeof node.type === "string" && text(node) === auth.continueWithGoogle,
      ),
      "the removable Google label needs a React-owned host element",
    );

    let focused = false;
    (email().onInvalid as React.FormEventHandler<HTMLInputElement>)({
      preventDefault() {},
      currentTarget: {
        focus() {
          focused = true;
        },
      },
    } as React.FormEvent<HTMLInputElement>);
    assert.equal(focused, true);
    assert.equal(email()["aria-invalid"], true);
    assert.equal(email()["aria-describedby"], alert().id);
    assert.equal(alert().children, auth.invalidEmail);
    (email().onChange as React.ChangeEventHandler<HTMLInputElement>)({
      currentTarget: { value: "test@example.com" },
    } as React.ChangeEvent<HTMLInputElement>);
    assert.equal(email()["aria-invalid"], false);
    assert.equal(alert().children, undefined);

    const first = submit();
    assert.equal(button(auth.continueWithGoogle).props.disabled, false);
    await submit();
    await first;
    assert.equal(otpStarts, 1);
    assert.equal(alert().children, auth.emailOtp.verificationUnavailable);
    unavailable = false;
    await submit();
    assert.equal(label(code()), auth.emailOtp.codePlaceholder);
    (code().onChange as (value: string) => void)("123456");
    await submit();
    assert.equal(code()["aria-invalid"], true);
    assert.ok((code()["aria-describedby"] as string).split(" ").includes(alert().id as string));
    assert.equal(alert().children, auth.emailOtp.invalidCode);

    verificationError = { code: "HTTP_FAILURE", message: "Connection failed" };
    await submit();
    assert.equal(alert().children, "Connection failed");
    assert.equal(code()["aria-invalid"], false);
    assert.ok(!(code()["aria-describedby"] as string).split(" ").includes(alert().id as string));
  });
}
