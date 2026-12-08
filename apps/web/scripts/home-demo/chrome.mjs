// Minimal headless Chrome driver over a raw CDP WebSocket, so the homepage demo can be rendered
// without downloading Playwright or Puppeteer. Uses the system Chrome (override with CHROME_PATH).

import { spawn } from "node:child_process";
import { rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const CHROME =
  process.env.CHROME_PATH ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";

/**
 * @param {{ width: number, height: number, scale?: number }} viewport
 */
export async function launchChrome(viewport) {
  const port = 9300 + Math.floor(Math.random() * 500);
  const profile = join(tmpdir(), `home-demo-chrome-${port}`);
  const chrome = spawn(
    CHROME,
    [
      "--headless=new",
      `--remote-debugging-port=${port}`,
      `--user-data-dir=${profile}`,
      `--window-size=${viewport.width},${viewport.height}`,
      "--hide-scrollbars",
      "--force-color-profile=srgb",
      "--autoplay-policy=no-user-gesture-required",
      "--no-first-run",
      "about:blank",
    ],
    { stdio: "ignore" },
  );

  let target;
  for (let i = 0; i < 100 && !target; i++) {
    try {
      const targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
      target = targets.find((entry) => entry.type === "page");
    } catch {}
    if (!target) await new Promise((resolve) => setTimeout(resolve, 100));
  }
  if (!target) throw new Error("Chrome did not expose a page target");

  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve) => ws.addEventListener("open", resolve, { once: true }));
  let seq = 0;
  const pending = new Map();
  ws.addEventListener("message", (event) => {
    const msg = JSON.parse(event.data);
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) reject(new Error(`${msg.error.message} ${msg.error.data ?? ""}`));
      else resolve(msg.result);
    }
  });

  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      seq += 1;
      pending.set(seq, { resolve, reject });
      ws.send(JSON.stringify({ id: seq, method, params }));
    });

  const evaluate = async (expression) => {
    const { result, exceptionDetails } = await send("Runtime.evaluate", {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });
    if (exceptionDetails) {
      throw new Error(exceptionDetails.exception?.description ?? "evaluate failed");
    }
    return result.value;
  };

  await send("Page.enable");
  await send("Emulation.setDeviceMetricsOverride", {
    width: viewport.width,
    height: viewport.height,
    deviceScaleFactor: viewport.scale ?? 1,
    mobile: false,
  });

  return {
    send,
    evaluate,
    /** Resolve once the demo stage has mounted and every <img> has settled. */
    async waitForDemo(timeoutMs = 90_000) {
      const deadline = Date.now() + timeoutMs;
      while (!(await evaluate("window.__homeDemoReady === true").catch(() => false))) {
        if (Date.now() > deadline) throw new Error("demo never became ready");
        await new Promise((resolve) => setTimeout(resolve, 250));
      }
      await this.settleImages();
    },
    /** Wait for pending images, skipping lazy ones the browser may never fetch (off-screen). */
    settleImages(timeoutMs = 8000) {
      return evaluate(`Promise.race([
        Promise.all([...document.images]
          .filter((i) => !i.complete && i.loading !== "lazy")
          .map((i) => new Promise((r) => { i.addEventListener("load", r); i.addEventListener("error", r); }))),
        new Promise((r) => setTimeout(r, ${timeoutMs})),
      ])`);
    },
    async close() {
      ws.close();
      chrome.kill();
      await rm(profile, { recursive: true, force: true }).catch(() => undefined);
    },
  };
}
