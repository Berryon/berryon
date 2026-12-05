// Only committed screen loaders participate. A short gap bridges successive router fallbacks.
interface ScreenSession {
  firstShownAt: number;
  lastUnmountAt: number | null;
}

export function screenTiming(now: number, previous?: ScreenSession) {
  const continuing =
    previous && (previous.lastUnmountAt === null || now - previous.lastUnmountAt <= 1000);
  const firstShownAt = continuing ? previous.firstShownAt : now;
  const elapsed = now - firstShownAt;
  return { firstShownAt, elapsed, revealDelay: continuing ? 0 : 250, copyDelay: 2000 - elapsed };
}

let session: ScreenSession | undefined;
let active = 0;
let serverScreen: WeakRef<Element> | undefined;

// The router can replace its static HTML without ever mounting the fallback component.
export function rememberServerScreen() {
  const node = document.querySelector("[data-berryon-screen]");
  if (!node) return;
  serverScreen = new WeakRef(node);
  const now = performance.now();
  const animation = node.querySelector("svg circle")?.getAnimations()[0];
  const paint = performance.getEntriesByName("first-contentful-paint")[0];
  const age = animation?.currentTime;
  const firstShownAt = typeof age === "number" ? now - age : (paint?.startTime ?? now);
  session = { firstShownAt, lastUnmountAt: null };
  const observer = new MutationObserver(() => {
    if (node.isConnected) return;
    observer.disconnect();
    if (!active && session) session.lastUnmountAt = performance.now();
  });
  observer.observe(document, { childList: true, subtree: true });
}

export function attachScreen(node: HTMLElement) {
  const timing = screenTiming(performance.now(), session);
  session = { firstShownAt: timing.firstShownAt, lastUnmountAt: null };
  active++;
  // Hydrated nodes already have the correct CSS clock. StrictMode can reattach the same node.
  if (node !== serverScreen?.deref() && !node.style.getPropertyValue("--loader-phase")) {
    node.style.setProperty("--loader-phase", `${-timing.elapsed}ms`);
    node.style.setProperty("--loader-copy-delay", `${timing.copyDelay}ms`);
    if (timing.revealDelay === 0) node.dataset.continuing = "";
  }
  return () => {
    active--;
    if (active === 0 && session) session.lastUnmountAt = performance.now();
  };
}
