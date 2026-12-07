// Test-only helper: it imports the happy-dom devDependency, so production modules must never
// import it. The app bundle only follows production imports and stays free of testing code.
import { Window } from "happy-dom";

/** Minimal DOM globals required by @testing-library/react inside node:test. */
const DOM_GLOBALS = [
  "HTMLElement",
  "HTMLFormElement",
  "HTMLInputElement",
  "HTMLTextAreaElement",
  "HTMLSelectElement",
  "HTMLButtonElement",
  "HTMLLabelElement",
  "HTMLDivElement",
  "HTMLSpanElement",
  "HTMLImageElement",
  "HTMLVideoElement",
  "HTMLAudioElement",
  "HTMLAnchorElement",
  "HTMLUListElement",
  "HTMLLIElement",
  "HTMLIFrameElement",
  "SVGElement",
  "Element",
  "Node",
  "Event",
  "CustomEvent",
  "MouseEvent",
  "PointerEvent",
  "KeyboardEvent",
  "MutationObserver",
  "ResizeObserver",
  "IntersectionObserver",
  "DOMRect",
  "Range",
  "Selection",
  "customElements",
] as const;

export interface DomTestEnvironment {
  window: Window;
  /** Removes the injected globals and closes the window. */
  restore: () => void;
}

let sharedEnv: DomTestEnvironment | null = null;
let sharedRefs = 0;

/**
 * Installs happy-dom globals for a DOM test file. Call `restore` from an `after` hook so a future
 * runner without per-file isolation cannot leak the fake DOM into other test files.
 */
export function installDomTestGlobals(): DomTestEnvironment {
  if (process.env.BERRYON_SHARED_DOM === "1" && sharedEnv) {
    sharedRefs += 1;
    return {
      window: sharedEnv.window,
      restore: () => {
        sharedEnv?.window.document.body?.replaceChildren();
        sharedRefs = Math.max(0, sharedRefs - 1);
      },
    };
  }
  const window = new Window({ url: "http://localhost" });
  // happy-dom does not implement matchMedia; components that read reduced-motion queries need a
  // stable "no preference" stub so their layout effects can run under node:test.
  if (typeof window.matchMedia !== "function") {
    const mediaQuery = {
      matches: false,
      media: "",
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    };
    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      writable: true,
      value: () => mediaQuery,
    });
  }
  const globals = globalThis as Record<string, unknown>;
  const previous = new Map<string, PropertyDescriptor | undefined>();
  const set = (key: string, value: unknown) => {
    // Record the first descriptor only: later overrides must still restore the pre-test state.
    if (!previous.has(key)) previous.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
    globals[key] = value;
  };

  set("window", window);
  set("document", window.document);
  previous.set("navigator", Object.getOwnPropertyDescriptor(globalThis, "navigator"));
  Object.defineProperty(globalThis, "navigator", { configurable: true, value: window.navigator });
  for (const key of DOM_GLOBALS) {
    const value = (window as unknown as Record<string, unknown>)[key];
    if (value !== undefined) set(key, value);
  }
  set("getComputedStyle", window.getComputedStyle.bind(window));
  set("matchMedia", window.matchMedia.bind(window));
  set("requestAnimationFrame", window.requestAnimationFrame.bind(window));
  set("cancelAnimationFrame", window.cancelAnimationFrame.bind(window));
  set("IS_REACT_ACT_ENVIRONMENT", true);
  // Radix and other browser libraries reach for constructors this minimal list does not name
  // (NodeFilter, DocumentFragment, custom-element hooks, ...). Run this after the explicitly
  // bound globals above so their bound functions win; keys already installed are skipped, and
  // restore() still restores the pre-test descriptors (Event/CustomEvent and navigator are
  // intentionally replaced during the test and restored afterwards).
  const EXCLUDED_GLOBALS = new Set(["window", "document", "globalThis", "self", "top", "parent"]);
  for (const key of Object.getOwnPropertyNames(window)) {
    if (key in globals || EXCLUDED_GLOBALS.has(key)) continue;
    const value = (window as unknown as Record<string, unknown>)[key];
    if (typeof value === "function" || (value !== null && typeof value === "object"))
      set(key, value);
  }

  const env: DomTestEnvironment = {
    window,
    restore: () => {
      if (process.env.BERRYON_SHARED_DOM === "1") {
        window.document.body?.replaceChildren();
        sharedRefs = Math.max(0, sharedRefs - 1);
        return;
      }
      for (const [key, descriptor] of previous) {
        if (descriptor) Object.defineProperty(globalThis, key, descriptor);
        else delete globals[key];
      }
      window.close();
    },
  };
  if (process.env.BERRYON_SHARED_DOM === "1") {
    sharedEnv = env;
    sharedRefs = 1;
  }
  return env;
}
