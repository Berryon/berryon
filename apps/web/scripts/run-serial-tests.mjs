import { registerHooks } from "node:module";
import { resolve } from "node:path";
import { mock, test } from "node:test";
import { pathToFileURL } from "node:url";
import { resolve as resolveFresh } from "./fresh-modules-loader.mjs";

registerHooks({ resolve: resolveFresh });

const baseline = Object.getOwnPropertyDescriptors(globalThis);
const env = { ...process.env };

function restoreGlobals() {
  mock.timers.reset();
  mock.restoreAll();
  for (const key of Reflect.ownKeys(globalThis)) {
    if (!Object.hasOwn(baseline, key)) Reflect.deleteProperty(globalThis, key);
  }
  for (const key of Reflect.ownKeys(baseline)) {
    const current = Object.getOwnPropertyDescriptor(globalThis, key);
    const original = baseline[key];
    if (current?.value === original.value && current?.get === original.get) continue;
    Object.defineProperty(globalThis, key, original);
  }
  for (const key of Object.keys(process.env)) if (!(key in env)) delete process.env[key];
  Object.assign(process.env, env);
  if (typeof window === "undefined") return;
  window.localStorage.clear();
  window.sessionStorage.clear();
  document.head.replaceChildren();
  document.body.replaceChildren();
}

for (const [index, file] of process.argv.slice(2).entries()) {
  test(file, async () => {
    restoreGlobals();
    await import(`${pathToFileURL(resolve(file)).href}?run=${index}`);
  });
}
