import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";
import { transformSync } from "esbuild";
import * as otpCode from "../../../src/components/auth/otp-code";
import * as oauthError from "../../../src/lib/oauth-error";
import { componentCopy } from "../../data/locales/components";
import { marketingAuthCopy } from "../../data/locales/components.auth";

type Element = { type: string; props: Record<string, any>; key?: unknown };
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

function setup(siteKey = "test-site-key", mode: "desktop" | "mobile" | "blocked" = "desktop") {
  const slots: Slot[] = [];
  const effects: (() => void)[] = [];
  const intervals = new Map<number, () => void>();
  const listeners = new Set<(event: unknown) => void>();
  const executions: ReturnType<typeof deferred<string>>[] = [];
  const sentTokens: string[] = [];
  const callbacks: string[] = [];
  const providers: string[] = [];
  const analytics: { name: string; params: Record<string, unknown> }[] = [];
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
    if (type === "TurnstileWidget")
      props.ref.current = {
        execute() {
          const result = deferred<string>();
          executions.push(result);
          return result.promise;
        },
        reset: () => resets++,
      };
    return { type, props, key };
  };
  const window = {
    location: {
      href: "https://berryon.ai/tools/test",
      origin: "https://berryon.ai",
      assign: (url: string) => events.push(`assign:${url}`),
    },
    screenX: 0,
    screenY: 0,
    outerWidth: 1200,
    outerHeight: 900,
    open(url: string) {
      events.push(`open:${url}`);
      if (mode === "blocked") return null;
      return {
        location: { replace: (url: string) => events.push(`replace:${url}`) },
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
  const dependencies: Record<string, unknown> = {
    react: hooks,
    "react-dom": { preload() {} },
    "../../../marketing/lib/marketing-analytics": {
      trackAnalyticsEvent(name: string, params: Record<string, unknown>) {
        analytics.push({ name, params });
      },
    },
    "react/jsx-runtime": { jsx, jsxs: jsx },
    "@phosphor-icons/react": new Proxy({}, { get: (_target, name) => String(name) }),
    "@/components/common/berryon-loader": { BerryonLoader: "BerryonLoader" },
    "@/components/ui/dialog": Object.fromEntries(
      ["Dialog", "DialogClose", "DialogContent", "DialogDescription", "DialogTitle"].map((name) => [
        name,
        name,
      ]),
    ),
    "@/components/auth/login-providers": { LoginProviders: "LoginProviders" },
    "@/components/auth/otp-code": otpCode,
    "@/components/auth/turnstile-widget": { TurnstileWidget: "TurnstileWidget" },
    "@/env": { env: { VITE_TURNSTILE_SITE_KEY: siteKey } },
    "@/lib/oauth-error": oauthError,
    "@/lib/auth-client": {
      authClient: {
        emailOtp: {
          sendVerificationOtp: ({
            fetchOptions,
          }: {
            fetchOptions: { headers: Record<string, string> };
          }) => {
            sentTokens.push(fetchOptions.headers["CF-Turnstile-Response"]);
            sends++;
            events.push("send");
            sendResult = deferred();
            return sendResult.promise;
          },
        },
        signIn: {
          social: ({ callbackURL, provider }: { callbackURL: string; provider: string }) => {
            providers.push(provider);
            callbacks.push(callbackURL);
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
      performance,
      navigator: { userAgent: mode === "mobile" ? "iPhone" : "Desktop" },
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
  dependencies["@/components/auth/email-otp-send"] = evaluate(
    compile("../../../src/components/auth/email-otp-send.ts", "ts"),
  );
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
    executions,
    sentTokens,
    callbacks,
    providers,
    analytics,
    events,
    inputEmail: () => input("email", "test@example.com"),
    inputCode: () => input("otp", "123456"),
    submit: () => form().props.onSubmit({ preventDefault() {} }),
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
    socialReady(url = "https://accounts.google.com/oauth") {
      socialResult.resolve({ data: { url } });
    },
    socialFailed(message: string) {
      socialResult.reject(new Error(message));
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

test("Google starts immediately without a widget and chooses the callback on the first request", async () => {
  for (const mode of ["desktop", "mobile", "blocked"] as const) {
    const flow = setup("", mode);
    const google = flow.button(copy.continueWithGoogle);
    assert.equal(google.props.disabled, false);
    google.props.onClick();
    assert.deepEqual(flow.events, mode === "mobile" ? ["social"] : ["open:about:blank", "social"]);
    assert.deepEqual(flow.callbacks, [
      mode === "desktop" ? "https://berryon.ai/oauth-callback" : "https://berryon.ai/tools/test",
    ]);
    flow.socialReady();
    await flush();
    assert.equal(
      flow.events.at(-1),
      `${mode === "desktop" ? "replace" : "assign"}:https://accounts.google.com/oauth`,
    );
    flow.unmount();
  }
});

test("Discord starts once from the modal with the right return URL and timing fields", async () => {
  for (const mode of ["desktop", "mobile", "blocked"] as const) {
    const flow = setup("pending-widget", mode);
    const props = flow.elements().find((element) => element.type === "LoginProviders")!.props;
    assert.equal(props.discordLabel, copy.continueWithDiscord);
    props.onDiscord();
    props.onDiscord();
    flow.render();
    const loadingProps = flow
      .elements()
      .find((element) => element.type === "LoginProviders")!.props;
    assert.equal(loadingProps.discordLabel, copy.connectingDiscord);
    assert.equal(loadingProps.discordBusy, true);
    assert.deepEqual(flow.providers, ["discord"]);
    assert.equal(flow.executions.length, 0);
    assert.deepEqual(flow.callbacks, [
      mode === "desktop" ? "https://berryon.ai/oauth-callback" : "https://berryon.ai/tools/test",
    ]);
    flow.socialReady("https://discord.com/oauth2/authorize");
    await flush();
    assert.equal(
      flow.events.at(-1),
      `${mode === "desktop" ? "replace" : "assign"}:https://discord.com/oauth2/authorize`,
    );
    const event = flow.analytics.find((event) => event.name === "auth_discord_navigation")!;
    assert.deepEqual(Object.keys(event.params).sort(), ["duration_ms", "provider", "ui_source"]);
    assert.equal(event.params.provider, "discord");
    assert.equal(event.params.ui_source, "marketing_modal");
    flow.unmount();
  }
});

test("unknown social sign-in errors display localized generic copy", async () => {
  const flow = setup();
  flow.button(copy.continueWithGoogle).props.onClick();
  flow.socialFailed("unknown-provider-detail");
  await flush();
  flow.render();
  assert.ok(flow.text().includes(copy.verificationFailed));
  assert.ok(!flow.text().includes("unknown-provider-detail"));
  flow.unmount();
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
  const sending = flow.submit();
  flow.executions[0].resolve("initial");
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

test("only send executes the check, each resend needs a fresh token, and failure preserves OTP entry", async () => {
  const flow = setup();
  flow.inputEmail();
  assert.equal(flow.widget().props.execution, "execute");
  assert.equal(flow.widget().props.action, "email_otp_send");
  assert.equal(flow.widget().props.appearance, "interaction-only");
  assert.equal(flow.executions.length, 0);
  const first = flow.submit();
  flow.executions[0].resolve("first-token");
  await flush();
  flow.emailSent();
  await first;
  flow.render();
  flow.button(copy.resendCode).props.onClick();
  assert.equal(flow.executions.length, 1);
  flow.advance();
  flow.button(copy.resendCode).props.onClick();
  flow.executions[1].reject(new Error("verification failed"));
  await flush();
  flow.render();
  assert.ok(flow.text().includes(copy.verificationCheckFailed));
  assert.deepEqual(flow.sentTokens, ["first-token"]);
  flow.button(copy.resendCode).props.onClick();
  flow.executions[2].resolve("fresh-token");
  await flush();
  flow.emailSent();
  await flush();
  flow.render();
  assert.deepEqual(flow.sentTokens, ["first-token", "fresh-token"]);
  assert.equal(flow.counts().resets, 3);
  flow.inputCode();
  await flow.submit();
  assert.equal(flow.counts().authenticated, 1);
  flow.unmount();
});

test("closing the modal discards pending OAuth and challenge results", async () => {
  const flow = setup();
  flow.inputEmail();
  const send = flow.submit();
  flow.close();
  flow.reopen();
  flow.executions[0].resolve("late-token");
  await send;
  assert.equal(flow.counts().sends, 0);
  flow.button(copy.continueWithGoogle).props.onClick();
  flow.close();
  flow.socialReady();
  await flush();
  assert.deepEqual(flow.events, ["open:about:blank", "social"]);
  flow.unmount();
});
