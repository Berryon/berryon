import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";
import { transformSync } from "esbuild";

// Exercise the actual effect, including a shader chunk that arrives after navigation.
test("metal autoplays, respects reduced motion and disposes safely", async () => {
  for (const { active, unmountBeforeLoad } of [
    { active: true, unmountBeforeLoad: false },
    { active: true, unmountBeforeLoad: true },
    { active: false, unmountBeforeLoad: false },
  ]) {
    const motion = Object.assign(new EventTarget(), { matches: true });
    let effect: () => () => void = () => () => {};
    let speed = -1;
    let mounted = 0;
    let disposed = 0;
    const dependencies: Record<string, unknown> = {
      react: {
        useRef: () => ({ current: { replaceChildren() {} } }),
        useEffect: (callback: typeof effect) => {
          effect = callback;
        },
      },
      "react/jsx-runtime": { jsx: () => null, jsxs: () => null },
      "@paper-design/shaders": {
        ShaderMount: class {
          constructor(
            _surface: unknown,
            _shader: unknown,
            _uniforms: unknown,
            _attributes: unknown,
            initialSpeed: number,
          ) {
            mounted++;
            speed = initialSpeed;
          }
          setSpeed(value: number) {
            speed = value;
          }
          dispose() {
            disposed++;
          }
        },
      },
    };
    const module = {
      exports: {} as { LiquidMetalSurface: (props: { active?: boolean }) => unknown },
    };
    runInNewContext(
      transformSync(readFileSync(new URL("./liquid-metal-surface.tsx", import.meta.url), "utf8"), {
        loader: "tsx",
        format: "cjs",
        jsx: "automatic",
        supported: { "dynamic-import": false },
      }).code,
      {
        module,
        require: (name: string) => dependencies[name],
        window: {
          matchMedia: (query: string) => {
            assert.equal(query, "(prefers-reduced-motion: no-preference)");
            return motion;
          },
        },
      },
    );
    module.exports.LiquidMetalSurface({ active });
    const cleanup = effect();
    if (!active) {
      await new Promise<void>((resolve) => setImmediate(resolve));
      assert.equal(mounted, 0, "disabled buttons do not allocate a shader");
      continue;
    }
    if (unmountBeforeLoad) cleanup();
    await new Promise<void>((resolve) => setImmediate(resolve));
    if (unmountBeforeLoad) {
      assert.equal(mounted, 0);
      continue;
    }
    assert.equal(speed, 0.6, "animation must start without hovering");
    motion.matches = false;
    motion.dispatchEvent(new Event("change"));
    assert.equal(speed, 0, "reduced motion must stop animation");
    motion.matches = true;
    motion.dispatchEvent(new Event("change"));
    assert.equal(speed, 0.6);
    cleanup();
    assert.equal(disposed, 1);
    motion.matches = false;
    motion.dispatchEvent(new Event("change"));
    assert.equal(speed, 0.6, "listeners must be removed on unmount");
  }
});
