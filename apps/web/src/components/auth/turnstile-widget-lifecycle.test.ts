import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";
import { transformSync } from "esbuild";
import type { TurnstileWidgetHandle } from "./turnstile-widget";

test("render failures notify the active widget but stay silent after unmount", async () => {
  for (const unmount of [false, true]) {
    const effects: (() => undefined | (() => void))[] = [];
    const cleanups: (() => void)[] = [];
    const notifications: string[] = [];
    const module = {
      exports: {} as { TurnstileWidget: (props: unknown, ref: unknown) => void },
    };
    const dependencies: Record<string, unknown> = {
      react: {
        forwardRef: (value: unknown) => value,
        useRef: (current: unknown) => ({ current }),
        useCallback: (value: unknown) => value,
        useEffect: (effect: (typeof effects)[number]) => effects.push(effect),
        useImperativeHandle: () => undefined,
      },
      "react/jsx-runtime": {
        jsx: (_type: unknown, props: { ref: { current: unknown } }) => {
          props.ref.current = {};
        },
      },
      "@/lib/utils": { cn: () => "" },
    };
    runInNewContext(
      transformSync(readFileSync(new URL("./turnstile-widget.tsx", import.meta.url), "utf8"), {
        loader: "tsx",
        format: "cjs",
        jsx: "automatic",
      }).code,
      {
        module,
        require: (name: string) => dependencies[name],
        window: {
          turnstile: {
            render() {
              throw new Error("Turnstile failed to render");
            },
          },
        },
      },
    );
    module.exports.TurnstileWidget(
      {
        siteKey: "test-site-key",
        onToken: () => undefined,
        onExpire: () => undefined,
        onError: () => notifications.push("error"),
      },
      {},
    );
    for (const effect of effects) {
      const cleanup = effect();
      if (cleanup) cleanups.push(cleanup);
    }
    if (unmount) for (const cleanup of cleanups) cleanup();
    await new Promise<void>((resolve) => setImmediate(resolve));
    assert.deepEqual(notifications, unmount ? [] : ["error"]);
    if (!unmount) for (const cleanup of cleanups) cleanup();
  }
});

test("callback updates preserve the widget and in-flight verification", async () => {
  // Use the existing VM hook-test pattern to run the real component without loading Cloudflare.
  type Slot = { current?: unknown; deps?: unknown[]; value?: unknown; cleanup?: () => void };
  const slots: Slot[] = [];
  let cursor = 0;
  const effects: (() => void)[] = [];
  const changed = (slot: Slot | undefined, deps: unknown[]) =>
    !slot?.deps || deps.some((dep, i) => !Object.is(dep, slot.deps?.[i]));
  const hooks = {
    forwardRef: (component: unknown) => component,
    useRef(value: unknown) {
      const index = cursor++;
      slots[index] ??= { current: value };
      return slots[index];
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
    useImperativeHandle(ref: { current: unknown }, create: () => unknown) {
      ref.current = create();
    },
  };
  type Options = {
    size?: string;
    callback: (token: string) => void;
    "expired-callback": () => void;
    "error-callback": () => void;
  };
  let expire: (() => void) | undefined;
  const container = {};
  const widgets = new Map<string, Options>();
  let renders = 0;
  let removals = 0;
  let executions = 0;
  const turnstile = {
    render(target: unknown, options: Options) {
      assert.equal(target, container);
      assert.equal(options.size, "compact");
      const id = `widget-${++renders}`;
      widgets.set(id, options);
      return id;
    },
    getResponse(id: string) {
      assert.ok(widgets.has(id), "verification must not reference a removed widget");
      return "";
    },
    isExpired: () => false,
    execute() {
      executions++;
    },
    reset() {},
    remove(id: string) {
      removals++;
      widgets.delete(id);
    },
  };
  const module = {
    exports: {} as { TurnstileWidget: (props: unknown, ref: unknown) => void },
  };
  const dependencies: Record<string, unknown> = {
    react: hooks,
    "react/jsx-runtime": {
      jsx: (_type: unknown, props: { ref: { current: unknown } }) => {
        props.ref.current = container;
      },
    },
    "@/lib/utils": { cn: () => "" },
  };
  runInNewContext(
    transformSync(readFileSync(new URL("./turnstile-widget.tsx", import.meta.url), "utf8"), {
      loader: "tsx",
      format: "cjs",
      jsx: "automatic",
    }).code,
    {
      module,
      require: (name: string) => dependencies[name],
      window: {
        turnstile,
        setTimeout(cb: () => void, ms: number) {
          assert.equal(ms, 30_000);
          expire = cb;
          return 1;
        },
        clearTimeout() {
          expire = undefined;
        },
      },
    },
  );
  const ref = { current: null as TurnstileWidgetHandle | null };
  const notifications: string[] = [];
  function render(version: string) {
    cursor = 0;
    module.exports.TurnstileWidget(
      {
        siteKey: "test-site-key",
        execution: "execute",
        size: "compact",
        onToken: (token: string) => notifications.push(`${version}:${token}`),
        onExpire: () => notifications.push(`${version}:expired`),
        onError: () => notifications.push(`${version}:error`),
      },
      ref,
    );
    for (const effect of effects.splice(0)) effect();
  }
  const flush = () => new Promise<void>((resolve) => setImmediate(resolve));
  render("initial");
  await flush();
  const verification = ref.current!.execute();
  // Login sets loading state before execute resumes from its ready promise.
  render("loading");
  await flush();
  assert.equal(renders, 1);
  assert.equal(removals, 0);
  assert.equal(executions, 1);
  render("latest");
  const options = widgets.get("widget-1")!;
  options.callback("verified-token");
  assert.equal(await verification, "verified-token");
  options["expired-callback"]();
  options["error-callback"]();
  assert.deepEqual(notifications, ["latest:verified-token", "latest:expired", "latest:error"]);

  const timedOut = assert.rejects(ref.current!.execute(), /timed out/);
  await flush();
  assert.ok(expire);
  expire();
  await timedOut;
  assert.equal(expire, undefined);

  const cancelled = ref.current!.execute();
  const rejection = assert.rejects(cancelled, /Turnstile verification cancelled/);
  await flush();
  for (const slot of slots) slot.cleanup?.();
  await rejection;
  assert.equal(removals, 1, "unmount must still remove the widget");
});
