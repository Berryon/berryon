import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";
import { transformSync } from "esbuild";
import * as otpCode from "../../../src/components/auth/otp-code";
import { componentCopy } from "../../data/locales/components";
import { marketingAuthCopy } from "../../data/locales/components.auth";

type Element = { type: string; props: Record<string, any>; key?: unknown };
type PreparationPayload = { success: boolean; data?: { turnstileVerified?: boolean } };
type Slot = { current?: unknown; deps?: unknown[]; value?: any; cleanup?: () => void };
function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<T>((yes, no) => {
    resolve = yes;
    reject = no;
  });
  return { promise, resolve, reject };
}
const flush = () => new Promise<void>((resolve) => setImmediate(resolve));
const compile = (path: string, loader: "ts" | "tsx") =>
  transformSync(readFileSync(new URL(path, import.meta.url), "utf8"), {
    loader,
    format: "cjs",
    jsx: "automatic",
  }).code;
const modalSource = compile("./MarketingAuthModal.tsx", "tsx");
const popupSource = compile("../../lib/marketing-popup-login.ts", "ts");
const copy = marketingAuthCopy.en;

function setup(siteKey = "test-site-key") {
  const slots: Slot[] = [];
  const effects: (() => void)[] = [];
  const intervals = new Map<number, () => void>();
  const listeners = new Set<(event: unknown) => void>();
  const preparations: {
    json: { email?: string; turnstileToken: string };
    signal: AbortSignal;
    result: ReturnType<typeof deferred<PreparationPayload | undefined>>;
  }[] = [];
  const events: string[] = [];
  let cursor = 0;
  let dirty = false;
  let tree: Element;
  let open = true;
  let now = 1_000;
  let resets = 0;
  let sends = 0;
  let verifications = 0;
  let authenticated = 0;
  let socialRequests = 0;
  let verificationError: { code: string; message?: string } | undefined;
  let socialResult: ReturnType<typeof deferred<{ data: { url: string } }>>;
  let sendResult: ReturnType<typeof deferred<{ error?: { message: string } }>>;
  const changed = (slot: Slot | undefined, deps: unknown[]) =>
    !slot?.deps || deps.some((dep, i) => !Object.is(dep, slot.deps?.[i]));
  const hooks = {
    useId: () => "marketing-auth",
    useRef(current: unknown) {
      const index = cursor++;
      slots[index] ??= { current };
      return slots[index];
    },
    useState(initial: unknown) {
      const index = cursor++;
      slots[index] ??= { value: initial };
      return [
        slots[index].value,
        (value: any) => {
          const next = typeof value === "function" ? value(slots[index].value) : value;
          if (!Object.is(next, slots[index].value)) dirty = true;
          slots[index].value = next;
        },
      ];
    },
    useCallback(callback: unknown, deps: unknown[]) {
      const index = cursor++;
      if (changed(slots[index], deps)) slots[index] = { value: callback, deps };
      return slots[index].value;
    },
    useEffect(callback: () => undefined | (() => void), deps: unknown[]) {
      const index = cursor++;
      const previous = slots[index];
      if (!changed(previous, deps)) return;
      slots[index] = { deps };
      effects.push(() => {
        previous?.cleanup?.();
        slots[index].cleanup = callback();
      });
    },
  };
  const jsx = (type: string, props: Element["props"], key?: unknown) => {
    if (type === "TurnstileWidget") props.ref.current = { reset: () => resets++ };
    return { type, props, key };
  };
  const window = {
    location: { href: "https://berryon.ai/tools/test", origin: "https://berryon.ai" },
    screenX: 0,
    screenY: 0,
    outerWidth: 1200,
    outerHeight: 900,
    open(url: string) {
      events.push(`open:${url}`);
      return {
        closed: false,
        close() {
          this.closed = true;
        },
      };
    },
    setInterval(callback: () => void) {
      const id = intervals.size + 1;
      intervals.set(id, callback);
      return id;
    },
    clearInterval: (id: number) => intervals.delete(id),
    addEventListener: (_type: string, callback: (event: unknown) => void) =>
      listeners.add(callback),
    removeEventListener: (_type: string, callback: (event: unknown) => void) =>
      listeners.delete(callback),
  };
  class ApiError extends Error {
    code = "";
  }
  const dependencies: Record<string, unknown> = {
    react: hooks,
    "react/jsx-runtime": { jsx, jsxs: jsx },
    "@phosphor-icons/react": new Proxy({}, { get: (_target, name) => String(name) }),
    "@/components/ui/dialog": Object.fromEntries(
      ["Dialog", "DialogClose", "DialogContent", "DialogDescription", "DialogTitle"].map((name) => [
        name,
        name,
      ]),
    ),
    "@/components/auth/otp-code": otpCode,
    "@/components/auth/turnstile-widget": { TurnstileWidget: "TurnstileWidget" },
    "@/env": { env: { VITE_TURNSTILE_SITE_KEY: siteKey } },
    "@/lib/api": {
      ApiError,
      quietApi: {
        api: {
          "signup-rewards": {
            prepare: {
              $post: ({ json }: any, { init }: any) => {
                events.push("prepare");
                const result = deferred<PreparationPayload | undefined>();
                preparations.push({ json, signal: init.signal, result });
                return result.promise.then((payload) => ({
                  json: async () => payload ?? { success: true, data: { turnstileVerified: true } },
                }));
              },
            },
          },
        },
      },
    },
    "@/lib/auth-client": {
      authClient: {
        emailOtp: {
          sendVerificationOtp: () => {
            sends++;
            events.push("send");
            sendResult = deferred();
            return sendResult.promise;
          },
        },
        signIn: {
          social: () => {
            socialRequests++;
            events.push("social");
            socialResult = deferred();
            return socialResult.promise;
          },
          emailOtp: async () => {
            verifications++;
            return { error: verificationError };
          },
        },
      },
    },
  };
  function evaluate(source: string) {
    const module = { exports: {} as any };
    runInNewContext(source, {
      module,
      require: (name: string) => dependencies[name],
      window,
      navigator: { userAgent: "Desktop" },
      AbortController,
      DOMException,
      Error,
      Date: class extends Date {
        static now() {
          return now;
        }
      },
    });
    return module.exports;
  }
  dependencies["../../lib/marketing-popup-login"] = evaluate(popupSource);
  const { MarketingAuthModal } = evaluate(modalSource);
  function render() {
    let passes = 0;
    do {
      dirty = false;
      cursor = 0;
      tree = MarketingAuthModal({
        copy,
        open,
        onAuthenticated: () => {
          authenticated++;
        },
        onOpenChange: (value: boolean) => {
          open = value;
          dirty = true;
        },
      });
      for (const effect of effects.splice(0)) effect();
      assert.ok(++passes < 20, "modal effects must settle without a reset loop");
    } while (dirty);
    return tree;
  }
  function elements(node: any): Element[] {
    if (Array.isArray(node)) return node.flatMap(elements);
    if (!node || typeof node !== "object") return [];
    return node.props?.children === undefined ? [node] : [node, ...elements(node.props.children)];
  }
  function text(node: any): string {
    if (Array.isArray(node)) return node.map(text).join("");
    if (node == null || typeof node === "boolean") return "";
    if (typeof node !== "object") return String(node);
    return node.props?.children === undefined ? "" : text(node.props.children);
  }
  const button = (label: string) => {
    const found = elements(tree).find(
      (node) => node.type === "button" && text(node).startsWith(label),
    );
    assert.ok(found, `button ${label} must exist`);
    return found;
  };
  const widget = () => elements(tree).find((node) => node.type === "TurnstileWidget")!;
  const form = () => elements(tree).find((node) => node.type === "form")!;
  const field = (name: string) => elements(tree).find((node) => node.props.name === name)!;
  function input(name: string, value: string) {
    field(name).props.onChange({ currentTarget: { value } });
    render();
  }
  render();
  return {
    render,
    elements: () => elements(tree),
    button,
    field,
    widget,
    text: (node = tree) => text(node),
    preparations,
    events,
    inputEmail: () => input("email", "test@example.com"),
    inputCode: () => input("otp", "123456"),
    submit: () => form().props.onSubmit({ preventDefault() {} }),
    token(value = "verified-token") {
      widget().props.onToken(value);
      render();
    },
    expire() {
      widget().props.onExpire();
      render();
    },
    fail() {
      widget().props.onError();
      render();
    },
    close() {
      open = false;
      render();
    },
    reopen() {
      open = true;
      render();
    },
    advance() {
      now += 30_000;
      for (const callback of intervals.values()) callback();
      render();
    },
    unmount() {
      for (const slot of slots) slot.cleanup?.();
    },
    socialReady() {
      socialResult.resolve({ data: { url: "https://accounts.google.com/oauth" } });
    },
    emailSent() {
      sendResult.resolve({});
    },
    rejectCode(code: string, message?: string) {
      verificationError = { code, message };
    },
    counts: () => ({ resets, sends, verifications, authenticated, socialRequests }),
  };
}

test("all public locales include the complete auth status and action copy", () => {
  const keys = Object.keys(copy);
  for (const [locale, resources] of Object.entries(componentCopy)) {
    const auth = resources.marketingToolRunner.auth as Record<string, string>;
    for (const key of keys) assert.ok(auth[key]?.trim(), `${locale} auth.${key} must be localized`);
  }
});

test("managed check gates Google, email click and Enter, and missing configuration fails closed", async () => {
  for (const siteKey of ["test-site-key", ""]) {
    const flow = setup(siteKey);
    flow.inputEmail();
    const google = flow.button(copy.continueWithGoogle);
    assert.equal(google.props.disabled, true);
    assert.equal(flow.button(copy.sendCode).props.disabled, true);
    google.props.onClick();
    await flow.submit();
    assert.equal(flow.preparations.length, 0);
    assert.equal(flow.counts().socialRequests, 0);
    assert.equal(flow.counts().sends, 0);
    assert.equal(flow.text().includes("Cloudflare security check"), false);
    assert.equal(flow.text().includes("Security check complete"), false);
    if (siteKey) {
      assert.equal(flow.widget().props.execution, "render");
      assert.equal(flow.widget().props.appearance, "interaction-only");
      assert.equal(flow.widget().props.theme, "light");
      assert.equal(flow.widget().props.size, "flexible");
      flow.token("   ");
      assert.equal(flow.button(copy.sendCode).props.disabled, true);
      flow.token();
      assert.equal(flow.button(copy.sendCode).props.disabled, false);
      assert.equal(flow.button(copy.continueWithGoogle).props.disabled, false);
      assert.equal(flow.text().includes("Security check complete"), false);
    } else assert.ok(flow.text().includes(copy.verificationUnavailable));
    flow.unmount();
  }
});

test("expiry, error, retry and close clear readiness without reset loops", () => {
  const flow = setup();
  flow.inputEmail();
  flow.token();
  flow.expire();
  assert.ok(flow.text().includes(copy.verificationExpired));
  assert.equal(flow.button(copy.sendCode).props.disabled, true);
  const expiredWidgetKey = flow.widget().key;
  flow.button(copy.verificationRetry).props.onClick();
  flow.render();
  assert.notEqual(flow.widget().key, expiredWidgetKey, "retry must remount the managed check");
  assert.equal(flow.button(copy.sendCode).props.disabled, true);
  assert.equal(flow.text().includes("Security check complete"), false);
  flow.token();
  flow.fail();
  assert.ok(flow.text().includes(copy.verificationCheckFailed));
  assert.equal(flow.button(copy.continueWithGoogle).props.disabled, true);
  flow.button(copy.verificationRetry).props.onClick();
  flow.render();
  flow.token();
  flow.close();
  assert.equal(flow.widget(), undefined);
  flow.reopen();
  assert.equal(flow.button(copy.continueWithGoogle).props.disabled, true);
  assert.equal(flow.text().includes("Security check complete"), false);
  assert.ok(flow.counts().resets <= 2);
  flow.unmount();
});

test("Google consumes its token once and opens only after successful preparation and OAuth URL", async () => {
  const flow = setup();
  flow.token();
  const google = flow.button(copy.continueWithGoogle);
  google.props.onClick();
  flow.render();
  assert.equal(flow.button(copy.connectingGoogle).props.disabled, true);
  google.props.onClick();
  assert.equal(flow.preparations.length, 1);
  assert.equal(flow.preparations[0].json.turnstileToken, "verified-token");
  assert.deepEqual(flow.events, ["prepare"]);
  flow.preparations[0].result.resolve(undefined);
  await flush();
  assert.deepEqual(flow.events, ["prepare", "social"]);
  flow.socialReady();
  await flush();
  assert.deepEqual(flow.events, ["prepare", "social", "open:https://accounts.google.com/oauth"]);
  assert.equal(flow.counts().resets, 1);
  flow.close();
  flow.unmount();
});

test("failed preparation never calls Google or sends an email and needs a fresh token", async () => {
  for (const method of ["google", "email"]) {
    const flow = setup();
    flow.inputEmail();
    flow.token();
    let sending: Promise<void> | undefined;
    if (method === "google") flow.button(copy.continueWithGoogle).props.onClick();
    else sending = flow.submit();
    flow.preparations[0].result.reject(new Error("Preparation failed"));
    await sending;
    await flush();
    flow.render();
    assert.equal(flow.counts().socialRequests, 0);
    assert.equal(flow.counts().sends, 0);
    assert.equal(flow.button(copy.continueWithGoogle).props.disabled, true);
    assert.equal(flow.button(copy.sendCode).props.disabled, true);
    const alert = flow.elements().find((node) => node.props.role === "alert");
    assert.equal(flow.text(alert), "Preparation failed");
    assert.equal(flow.field("email").props["aria-invalid"], false);
    assert.equal(flow.field("email").props["aria-describedby"], undefined);
    flow.unmount();
  }
});

test("login fields link their labels and associate only validation errors with the invalid field", async () => {
  const flow = setup();
  const alert = () => flow.elements().find((node) => node.props.role === "alert")!;
  const label = (name: string) =>
    flow.elements().find((node) => node.props.htmlFor === flow.field(name).props.id);

  assert.equal(flow.text(flow.elements().find((node) => node.type === "DialogTitle")), copy.title);
  assert.equal(
    flow.text(flow.elements().find((node) => node.type === "DialogDescription")),
    copy.body,
  );
  assert.equal(flow.text(label("email")), copy.email);
  assert.equal(flow.field("email").props.autoComplete, "username");
  const alertId = alert().props.id;
  assert.equal(flow.text(alert()), "");
  let prevented = false;
  let focused = false;
  flow.field("email").props.onInvalid({
    preventDefault: () => {
      prevented = true;
    },
    currentTarget: {
      focus: () => {
        focused = true;
      },
    },
  });
  flow.render();
  assert.equal(prevented, true);
  assert.equal(focused, true);
  assert.equal(alert().props.id, alertId);
  assert.equal(flow.text(alert()), copy.invalidEmail);
  assert.equal(flow.field("email").props["aria-invalid"], true);
  assert.equal(flow.field("email").props["aria-describedby"], alertId);

  flow.inputEmail();
  assert.equal(flow.text(alert()), "");
  assert.equal(flow.field("email").props["aria-invalid"], false);
  flow.token();
  const sending = flow.submit();
  flow.preparations[0].result.resolve(undefined);
  await flush();
  flow.emailSent();
  await sending;
  flow.render();

  assert.equal(flow.text(label("otp")), copy.code);
  assert.equal(flow.field("otp").props.autoComplete, "one-time-code");
  flow.inputCode();
  for (const [code, message, invalid] of [
    ["INVALID_OTP", copy.invalidCode, true],
    ["OTP_EXPIRED", copy.requestNewCode, true],
    ["HTTP_FAILURE", "Connection failed", false],
  ] as const) {
    flow.rejectCode(code, message);
    await flow.submit();
    flow.render();
    assert.equal(flow.text(alert()), message);
    assert.equal(flow.field("otp").props["aria-invalid"], invalid);
    assert.equal(flow.field("otp").props["aria-describedby"].split(" ").includes(alertId), invalid);
    flow.inputCode();
    assert.equal(flow.text(alert()), invalid ? "" : message);
  }
  flow.unmount();
});

test("HTTP 200 preparation still blocks both methods unless the server confirms verification", async () => {
  const rejections: PreparationPayload[] = [
    { success: true, data: { turnstileVerified: false } },
    { success: true, data: {} },
    { success: true },
    { success: false, data: { turnstileVerified: true } },
  ];
  for (const payload of rejections) {
    for (const method of ["google", "email"]) {
      const flow = setup();
      flow.inputEmail();
      flow.token();
      let sending: Promise<void> | undefined;
      if (method === "google") flow.button(copy.continueWithGoogle).props.onClick();
      else sending = flow.submit();
      flow.preparations[0].result.resolve(payload);
      await sending;
      await flush();
      flow.render();
      assert.equal(flow.counts().socialRequests, 0);
      assert.equal(flow.counts().sends, 0);
      assert.deepEqual(flow.events, ["prepare"]);
      assert.equal(flow.button(copy.continueWithGoogle).props.disabled, true);
      assert.equal(flow.button(copy.sendCode).props.disabled, true);
      assert.ok(flow.text().includes(copy.verificationCheckFailed));
      assert.ok(flow.button(copy.verificationRetry));
      assert.equal(flow.counts().resets, 1);
      flow.button(copy.verificationRetry).props.onClick();
      flow.render();
      assert.equal(flow.button(copy.sendCode).props.disabled, true);
      flow.unmount();
    }
  }
});

test("email consumes its token, guards resend and cooldown, and OTP entry survives failed checks", async () => {
  const flow = setup();
  flow.inputEmail();
  flow.token();
  const sending = flow.submit();
  flow.render();
  assert.equal(flow.button(copy.sendingCode).props.disabled, true);
  await flow.submit();
  assert.equal(flow.preparations.length, 1);
  flow.preparations[0].result.resolve(undefined);
  await flush();
  flow.emailSent();
  await sending;
  flow.render();
  assert.equal(flow.counts().sends, 1);
  flow.button(copy.resendCode).props.onClick();
  assert.equal(flow.preparations.length, 1);
  flow.token("resend-token");
  flow.button(copy.resendCode).props.onClick();
  assert.equal(flow.preparations.length, 1, "ready check cannot bypass cooldown");
  flow.advance();
  flow.expire();
  flow.button(copy.resendCode).props.onClick();
  assert.equal(flow.preparations.length, 1, "expired check blocks resend even after cooldown");
  flow.fail();
  flow.inputCode();
  assert.equal(flow.button(copy.verifyCode).props.disabled, false);
  await flow.submit();
  flow.render();
  assert.equal(flow.counts().verifications, 1);
  assert.equal(flow.counts().authenticated, 1);
  assert.equal(flow.widget(), undefined);
  flow.unmount();
});

test("resend requires a fresh token and preserves the sent-code form if preparation fails", async () => {
  const flow = setup();
  flow.inputEmail();
  flow.token();
  const sending = flow.submit();
  flow.preparations[0].result.resolve(undefined);
  await flush();
  flow.emailSent();
  await sending;
  flow.render();
  flow.advance();
  flow.button(copy.resendCode).props.onClick();
  assert.equal(flow.preparations.length, 1);
  flow.token("fresh-token");
  assert.equal(flow.button(copy.resendCode).props.disabled, false);
  flow.button(copy.resendCode).props.onClick();
  flow.render();
  assert.equal(flow.button(copy.resendingCode).props.disabled, true);
  assert.equal(flow.preparations[1].json.turnstileToken, "fresh-token");
  flow.preparations[1].result.reject(new Error("Preparation failed"));
  await flush();
  flow.render();
  assert.ok(flow.text().includes(copy.sent));
  assert.equal(flow.counts().sends, 1);
  assert.equal(flow.button(copy.resendCode).props.disabled, true);
  flow.inputCode();
  await flow.submit();
  assert.equal(flow.counts().verifications, 1);
  flow.unmount();
});

test("closing during preparation cancels late email and Google results without clearing a reopened check", async () => {
  for (const method of ["google", "email"]) {
    const flow = setup();
    flow.inputEmail();
    flow.token();
    let sending: Promise<void> | undefined;
    if (method === "google") flow.button(copy.continueWithGoogle).props.onClick();
    else sending = flow.submit();
    flow.close();
    assert.equal(flow.preparations[0].signal.aborted, true);
    flow.reopen();
    flow.token("new-open-token");
    const resets = flow.counts().resets;
    flow.preparations[0].result.resolve(undefined);
    await sending;
    await flush();
    flow.render();
    assert.equal(flow.counts().sends, 0);
    assert.equal(flow.counts().socialRequests, 0);
    assert.equal(flow.button(copy.continueWithGoogle).props.disabled, false);
    assert.equal(flow.counts().resets, resets);
    flow.unmount();
  }
});
